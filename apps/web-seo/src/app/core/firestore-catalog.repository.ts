import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import { TransferState, makeStateKey, signal, type StateKey } from '@angular/core';
import { FirebaseService } from './firebase.service';
import {
  FIRESTORE_LIST_LIMIT,
  FIRESTORE_READ_TIMEOUT_MS,
  FirestoreTimeoutError,
  isMissingIndexError,
  isPublishedDocument,
  normalizeSlug,
  withTimeout,
} from './firestore.utils';

export interface ServerCatalogReader<TFull> {
  loadList(): Promise<TFull[]>;
  loadBySlug(slug: string): Promise<TFull | undefined>;
}

export interface CatalogItemBase {
  slug: string;
  published?: boolean;
  order?: number;
}

export type BrowserReadPolicy = 'static-first' | 'firestore-first';

export type CatalogLoadStatus = 'idle' | 'loading' | 'loaded' | 'not-found' | 'error';

export interface FirestoreCatalogRepositoryConfig<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
  TComparison extends { slug: string } = TFull,
> {
  collection: string;
  stateKeyPrefix?: string;
  platformId: object;
  transferState: TransferState;
  firebase: FirebaseService;
  serverReader: ServerCatalogReader<TFull> | null;
  normalize: (slug: string, raw: Record<string, unknown>) => TFull;
  toSummary: (item: TFull | TSummary) => TSummary;
  toComparison?: (item: TFull) => TComparison;
  loadStaticFallback: () => Promise<readonly TFull[]>;
  browserReadPolicy: BrowserReadPolicy;
  maxListItems?: number;
  projectTransferDetail?: (item: TFull) => TFull;
  mergeStaticFallback?: (remoteItem: TFull, staticItem: TFull) => TFull;
  mergeStaticDefaults?: (item: TFull, staticFallback: TFull) => TFull;
}

interface SlugCommitSink<TFull> {
  readonly commitResult: (slug: string, item: TFull | null) => void;
  readonly commitError: (slug: string) => void;
}

const FIRESTORE_IN_QUERY_MAX_ITEMS = 30;

/**
 * Reusable SSR-safe Firestore catalog repository encapsulating TransferState
 * hydration, in-memory detail caching, in-flight request deduplication, lazy
 * static fallback loading, signal upserts, and Firestore list/detail reads.
 */
export class FirestoreCatalogRepository<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
  TComparison extends { slug: string } = TFull,
> {
  readonly items = signal<TSummary[]>([]);
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);
  readonly listError = signal<boolean>(false);

  private readonly stateKeyPrefix: string;
  private readonly listStateKey: StateKey<TSummary[]>;
  private readonly listErrorStateKey: StateKey<boolean>;
  private readonly maxListItems: number;

  private listLoaded = false;
  private listInFlight: Promise<TSummary[]> | null = null;
  private staticFallbackPromise: Promise<readonly TFull[]> | null = null;
  private readonly detailCache = new Map<string, TFull | null>();
  private readonly detailStatusMap = new Map<string, CatalogLoadStatus>();
  private readonly detailVersion = signal<number>(0);
  private readonly detailInFlight = new Map<string, Promise<TFull | undefined>>();
  private readonly comparisonCache = new Map<string, TComparison | null>();
  private readonly comparisonInFlight = new Map<string, Promise<TComparison | undefined>>();
  private activeDetailLoads = 0;

  constructor(
    private readonly config: FirestoreCatalogRepositoryConfig<TFull, TSummary, TComparison>,
  ) {
    this.stateKeyPrefix = config.stateKeyPrefix ?? config.collection;
    this.listStateKey = makeStateKey<TSummary[]>(`terraco:firestore:${this.stateKeyPrefix}:list`);
    this.listErrorStateKey = makeStateKey<boolean>(
      `terraco:firestore:${this.stateKeyPrefix}:list-error`,
    );
    this.maxListItems = config.maxListItems ?? FIRESTORE_LIST_LIMIT;

    // Hydrate immediately from SSR TransferState on browser with 0 Firestore reads.
    // Summary items stay decoupled from detailCache so loadBySlug always resolves full details.
    this.hydrateListFromTransferState();
  }

  async loadList(): Promise<TSummary[]> {
    if (this.listLoaded || this.listError()) {
      return this.items();
    }

    if (this.hydrateListFromTransferState()) {
      return this.items();
    }

    return this.executeLoadList();
  }

  private executeLoadList(): Promise<TSummary[]> {
    if (this.listInFlight) {
      return this.listInFlight;
    }

    this.isLoadingList.set(true);
    const request = (
      this.config.browserReadPolicy === 'static-first' && isPlatformBrowser(this.config.platformId)
        ? this.loadStaticFallback()
            .then((staticItems) =>
              staticItems.length > 0
                ? this.commitListResult(staticItems)
                : this.fetchListFromFirestore('empty'),
            )
            .catch(() => this.fetchListFromFirestore('failed'))
        : this.fetchListFromFirestore('unloaded')
    )
      .catch(() => this.commitListError())
      .finally(() => {
        this.listInFlight = null;
        this.isLoadingList.set(false);
      });
    this.listInFlight = request;
    return request;
  }

  async loadBySlug(slug: string): Promise<TFull | undefined> {
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return undefined;
    }

    if (this.detailCache.has(resolved)) {
      return this.detailCache.get(resolved) ?? undefined;
    }

    if (this.hydrateDetailFromTransferState(resolved)) {
      return this.detailCache.get(resolved) ?? undefined;
    }

    const existingInFlight = this.detailInFlight.get(resolved);
    if (existingInFlight) {
      return existingInFlight;
    }

    this.beginDetailLoad();
    this.setDetailStatus(resolved, 'loading');
    const request = (
      this.config.browserReadPolicy === 'static-first' && isPlatformBrowser(this.config.platformId)
        ? this.loadStaticFallback()
            .then((staticItems) => {
              const staticMatch = staticItems.find((item) => item.slug === resolved);
              if (staticMatch) {
                return this.commitDetailResult(resolved, staticMatch);
              }
              return this.fetchBySlugFromFirestore(resolved, 'miss');
            })
            .catch(() => this.fetchBySlugFromFirestore(resolved, 'failed'))
        : this.fetchBySlugFromFirestore(resolved, 'unloaded')
    )
      .catch(() => this.commitDetailError(resolved))
      .finally(() => {
        this.detailInFlight.delete(resolved);
        this.endDetailLoad();
      });
    this.detailInFlight.set(resolved, request);
    return request;
  }

  async loadBySlugs(slugs: readonly string[]): Promise<TFull[]> {
    const uniqueSlugs: string[] = [];
    const seen = new Set<string>();
    for (const rawSlug of slugs) {
      const normalized = normalizeSlug(rawSlug);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueSlugs.push(normalized);
      }
    }

    if (uniqueSlugs.length === 0) {
      return [];
    }

    const inFlightPromises: Promise<TFull | undefined>[] = [];
    const uncachedSlugs: string[] = [];

    for (const slug of uniqueSlugs) {
      if (this.detailCache.has(slug)) {
        continue;
      }
      if (this.hydrateDetailFromTransferState(slug)) {
        continue;
      }
      const existing = this.detailInFlight.get(slug);
      if (existing) {
        inFlightPromises.push(existing);
        continue;
      }
      uncachedSlugs.push(slug);
    }

    if (uncachedSlugs.length > 0) {
      this.beginDetailLoad();
      for (const slug of uncachedSlugs) {
        this.setDetailStatus(slug, 'loading');
      }
      const batchRequest = this.resolveUncachedSlugs(uncachedSlugs).finally(() => {
        for (const slug of uncachedSlugs) {
          this.detailInFlight.delete(slug);
        }
        this.endDetailLoad();
      });

      for (const slug of uncachedSlugs) {
        this.detailInFlight.set(
          slug,
          batchRequest.then(() => this.detailCache.get(slug) ?? undefined),
        );
      }

      inFlightPromises.push(batchRequest.then(() => undefined));
    }

    if (inFlightPromises.length > 0) {
      await Promise.all(inFlightPromises);
    }

    const resolvedItems: TFull[] = [];
    for (const slug of uniqueSlugs) {
      const cached = this.detailCache.get(slug);
      if (cached) {
        resolvedItems.push(cached);
      }
    }
    return resolvedItems;
  }

  /**
   * Loads comparison projections for the requested slugs using an isolated
   * cache and `TransferState` key (`terraco:firestore:<prefix>:comparison:<slug>`)
   * so `detailCache` and `terraco:firestore:<prefix>:detail:<slug>` stay
   * unpolluted.
   */
  async loadComparisonBySlugs(slugs: readonly string[]): Promise<TComparison[]> {
    const uniqueSlugs: string[] = [];
    const seen = new Set<string>();
    for (const rawSlug of slugs) {
      const normalized = normalizeSlug(rawSlug);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueSlugs.push(normalized);
      }
    }

    if (uniqueSlugs.length === 0) {
      return [];
    }

    const inFlightPromises: Promise<TComparison | undefined>[] = [];
    const uncachedSlugs: string[] = [];

    for (const slug of uniqueSlugs) {
      if (this.comparisonCache.has(slug)) {
        continue;
      }
      if (this.detailCache.has(slug)) {
        this.commitComparisonResult(slug, this.detailCache.get(slug) ?? null);
        continue;
      }
      if (this.hydrateComparisonFromTransferState(slug)) {
        continue;
      }
      const existing = this.comparisonInFlight.get(slug);
      if (existing) {
        inFlightPromises.push(existing);
        continue;
      }
      uncachedSlugs.push(slug);
    }

    if (uncachedSlugs.length > 0) {
      const comparisonSink: SlugCommitSink<TFull> = {
        commitResult: (slug, item) => {
          this.commitComparisonResult(slug, item);
        },
        commitError: () => undefined,
      };
      const batchRequest = this.resolveUncachedSlugs(uncachedSlugs, comparisonSink).finally(() => {
        for (const slug of uncachedSlugs) {
          this.comparisonInFlight.delete(slug);
        }
      });

      for (const slug of uncachedSlugs) {
        this.comparisonInFlight.set(
          slug,
          batchRequest.then(() => this.comparisonCache.get(slug) ?? undefined),
        );
      }

      inFlightPromises.push(batchRequest.then(() => undefined));
    }

    if (inFlightPromises.length > 0) {
      await Promise.all(inFlightPromises);
    }

    const resolvedItems: TComparison[] = [];
    for (const slug of uniqueSlugs) {
      const cached = this.comparisonCache.get(slug);
      if (cached) {
        resolvedItems.push(cached);
      }
    }
    return resolvedItems;
  }

  getBySlug(slug: string): TFull | undefined {
    this.detailVersion();
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return undefined;
    }
    return this.detailCache.get(resolved) ?? undefined;
  }

  getDetailStatus(slug: string): CatalogLoadStatus {
    this.detailVersion();
    if (!slug.trim()) {
      return 'idle';
    }
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return 'not-found';
    }
    const status = this.detailStatusMap.get(resolved);
    if (status) {
      return status;
    }
    if (isPlatformBrowser(this.config.platformId)) {
      const statusKey = this.detailStatusStateKey(resolved);
      if (this.config.transferState.hasKey(statusKey)) {
        return this.config.transferState.get(statusKey, 'idle');
      }
    }
    return 'idle';
  }

  retryBySlug(slug: string): Promise<TFull | undefined> {
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return Promise.resolve(undefined);
    }

    const existingInFlight = this.detailInFlight.get(resolved);
    if (existingInFlight) {
      return existingInFlight;
    }

    this.detailCache.delete(resolved);
    this.detailStatusMap.delete(resolved);
    this.detailVersion.update((v) => v + 1);

    if (isPlatformBrowser(this.config.platformId)) {
      this.config.transferState.remove(this.detailStateKey(resolved));
      this.config.transferState.remove(this.detailStatusStateKey(resolved));
    }

    return this.loadBySlug(resolved);
  }

  retryList(): Promise<TSummary[]> {
    if (this.listInFlight) {
      return this.listInFlight;
    }

    this.listLoaded = false;

    if (isPlatformBrowser(this.config.platformId)) {
      this.config.transferState.remove(this.listStateKey);
      this.config.transferState.remove(this.listErrorStateKey);
    }

    return this.executeLoadList();
  }

  private beginDetailLoad(): void {
    this.activeDetailLoads += 1;
    if (this.activeDetailLoads === 1) {
      this.isLoadingDetail.set(true);
    }
  }

  private endDetailLoad(): void {
    this.activeDetailLoads = Math.max(0, this.activeDetailLoads - 1);
    if (this.activeDetailLoads === 0) {
      this.isLoadingDetail.set(false);
    }
  }

  private detailStateKey(slug: string): StateKey<TFull | null> {
    return makeStateKey<TFull | null>(`terraco:firestore:${this.stateKeyPrefix}:detail:${slug}`);
  }

  private detailStatusStateKey(slug: string): StateKey<CatalogLoadStatus> {
    return makeStateKey<CatalogLoadStatus>(
      `terraco:firestore:${this.stateKeyPrefix}:detail-status:${slug}`,
    );
  }

  private comparisonStateKey(slug: string): StateKey<TComparison | null> {
    return makeStateKey<TComparison | null>(
      `terraco:firestore:${this.stateKeyPrefix}:comparison:${slug}`,
    );
  }

  private projectComparison(item: TFull): TComparison {
    return this.config.toComparison
      ? this.config.toComparison(item)
      : (item as unknown as TComparison);
  }

  private hydrateComparisonFromTransferState(slug: string): boolean {
    if (!isPlatformBrowser(this.config.platformId)) {
      return false;
    }

    const stateKey = this.comparisonStateKey(slug);
    if (!this.config.transferState.hasKey(stateKey)) {
      return false;
    }

    const transferred = this.config.transferState.get(stateKey, null);
    this.config.transferState.remove(stateKey);
    this.comparisonCache.set(slug, transferred);
    return true;
  }

  private commitComparisonResult(slug: string, item: TFull | null): TComparison | undefined {
    const projected = item ? this.projectComparison(item) : null;
    this.comparisonCache.set(slug, projected);

    if (isPlatformServer(this.config.platformId)) {
      this.config.transferState.set(this.comparisonStateKey(slug), projected);
    }

    return projected ?? undefined;
  }

  private defaultDetailSink(): SlugCommitSink<TFull> {
    return {
      commitResult: (slug, item) => {
        this.commitDetailResult(slug, item);
      },
      commitError: (slug) => {
        this.commitDetailError(slug);
      },
    };
  }

  private setDetailStatus(slug: string, status: CatalogLoadStatus): void {
    this.detailStatusMap.set(slug, status);
    this.detailVersion.update((v) => v + 1);
  }

  private hydrateDetailFromTransferState(slug: string): boolean {
    if (!isPlatformBrowser(this.config.platformId)) {
      return false;
    }

    const stateKey = this.detailStateKey(slug);
    if (this.config.transferState.hasKey(stateKey)) {
      const transferred = this.config.transferState.get(stateKey, null);
      this.config.transferState.remove(stateKey);
      this.config.transferState.remove(this.detailStatusStateKey(slug));
      this.detailCache.set(slug, transferred);
      this.detailStatusMap.set(slug, transferred ? 'loaded' : 'not-found');
      this.detailVersion.update((v) => v + 1);
      if (transferred) {
        this.upsertIntoSignal(this.config.toSummary(transferred));
      }
      return true;
    }

    const statusKey = this.detailStatusStateKey(slug);
    if (this.config.transferState.hasKey(statusKey)) {
      const status = this.config.transferState.get(statusKey, 'idle');
      this.config.transferState.remove(statusKey);
      if (status === 'error') {
        this.setDetailStatus(slug, 'error');
        return true;
      }
    }

    return false;
  }

  private async tryLoadStaticFallback(): Promise<readonly TFull[] | null> {
    try {
      return await this.loadStaticFallback();
    } catch {
      return null;
    }
  }

  private async getStaticBySlugMap(): Promise<Map<string, TFull> | null> {
    const staticItems = await this.tryLoadStaticFallback();
    if (!staticItems) {
      return null;
    }
    return new Map(staticItems.map((item) => [item.slug, item]));
  }

  private async mergeItemWithStaticFallback(
    slug: string,
    remoteItem: TFull,
    preloadedStaticBySlug?: Map<string, TFull> | null,
    skipStaticLoad = false,
  ): Promise<TFull> {
    const merge = this.config.mergeStaticFallback;
    if (!merge) {
      return remoteItem;
    }

    let staticMatch: TFull | undefined;
    if (preloadedStaticBySlug) {
      staticMatch = preloadedStaticBySlug.get(slug);
    } else if (!skipStaticLoad) {
      const staticItems = await this.tryLoadStaticFallback();
      staticMatch = staticItems?.find((item) => item.slug === slug);
    }

    return staticMatch ? merge(remoteItem, staticMatch) : remoteItem;
  }

  private async mergeListWithStaticFallback(
    remoteItems: readonly TFull[],
    skipStaticLoad = false,
  ): Promise<TFull[]> {
    const merge = this.config.mergeStaticFallback;
    if (!merge || remoteItems.length === 0 || skipStaticLoad) {
      return [...remoteItems];
    }

    const staticBySlug = await this.getStaticBySlugMap();
    if (!staticBySlug) {
      return [...remoteItems];
    }

    return remoteItems.map((remoteItem) => {
      const staticMatch = staticBySlug.get(remoteItem.slug);
      return staticMatch ? merge(remoteItem, staticMatch) : remoteItem;
    });
  }

  private async mergeWithStaticDefaults(slug: string, item: TFull): Promise<TFull> {
    const merge = this.config.mergeStaticDefaults;
    if (!merge) {
      return item;
    }
    const staticFallback = await this.tryLoadStaticFallback();
    const staticMatch = staticFallback?.find((fallback) => fallback.slug === slug);
    return staticMatch ? merge(item, staticMatch) : item;
  }

  private async resolveUncachedSlugs(
    slugs: readonly string[],
    sink: SlugCommitSink<TFull> = this.defaultDetailSink(),
  ): Promise<void> {
    if (isPlatformServer(this.config.platformId)) {
      if (!this.config.serverReader) {
        const staticBySlug = await this.getStaticBySlugMap();
        if (!staticBySlug) {
          for (const slug of slugs) {
            sink.commitError(slug);
          }
          return;
        }
        for (const slug of slugs) {
          sink.commitResult(slug, staticBySlug.get(slug) ?? null);
        }
        return;
      }

      await Promise.all(slugs.map((slug) => this.fetchBySlugFromFirestore(slug, 'unloaded', sink)));
      return;
    }

    if (this.config.browserReadPolicy === 'static-first') {
      const staticBySlug = await this.getStaticBySlugMap();
      if (!staticBySlug) {
        await this.fetchBySlugsFromFirestore(slugs, null, true, sink);
        return;
      }
      const remainingSlugs: string[] = [];
      for (const slug of slugs) {
        const staticMatch = staticBySlug.get(slug);
        if (staticMatch) {
          sink.commitResult(slug, staticMatch);
        } else {
          remainingSlugs.push(slug);
        }
      }

      if (remainingSlugs.length > 0) {
        await this.fetchBySlugsFromFirestore(remainingSlugs, staticBySlug, false, sink);
      }
      return;
    }

    await this.fetchBySlugsFromFirestore(slugs, undefined, false, sink);
  }

  private async fetchBySlugsFromFirestore(
    slugs: readonly string[],
    preloadedStaticBySlug?: Map<string, TFull> | null,
    staticFailed = false,
    sink: SlugCommitSink<TFull> = this.defaultDetailSink(),
  ): Promise<void> {
    const db = await this.config.firebase.getFirestore().catch(() => null);
    if (!db) {
      if (staticFailed) {
        for (const slug of slugs) {
          sink.commitError(slug);
        }
        return;
      }
      const staticBySlug = preloadedStaticBySlug ?? (await this.getStaticBySlugMap());
      if (!staticBySlug) {
        for (const slug of slugs) {
          sink.commitError(slug);
        }
        return;
      }
      for (const slug of slugs) {
        sink.commitResult(slug, staticBySlug.get(slug) ?? null);
      }
      return;
    }

    const { collection, documentId, getDocs, query, where } = await import('firebase/firestore');
    const colRef = collection(db, this.config.collection);

    for (let i = 0; i < slugs.length; i += FIRESTORE_IN_QUERY_MAX_ITEMS) {
      const chunk = slugs.slice(i, i + FIRESTORE_IN_QUERY_MAX_ITEMS);
      try {
        const batchQuery = query(
          colRef,
          where(documentId(), 'in', chunk),
          where('published', '==', true),
        );
        const snap = await withTimeout(getDocs(batchQuery), FIRESTORE_READ_TIMEOUT_MS);
        const matchedSlugs = new Set<string>();
        const mergeStaticDefaults = this.config.mergeStaticDefaults;
        const mergeStaticBySlug =
          mergeStaticDefaults && !staticFailed && snap.docs.length > 0
            ? (preloadedStaticBySlug ?? (await this.getStaticBySlugMap()))
            : preloadedStaticBySlug;

        for (const docSnap of snap.docs) {
          const slug = normalizeSlug(docSnap.id);
          if (!slug) {
            continue;
          }
          matchedSlugs.add(slug);
          const raw = docSnap.data() as Record<string, unknown>;
          if (!isPublishedDocument(raw)) {
            sink.commitResult(slug, null);
          } else {
            const normalized = this.config.normalize(docSnap.id, raw);
            const merged = await this.mergeItemWithStaticFallback(
              slug,
              normalized,
              preloadedStaticBySlug,
              staticFailed,
            );
            const staticMatch = mergeStaticBySlug?.get(slug);
            const resolvedItem =
              mergeStaticDefaults && staticMatch
                ? mergeStaticDefaults(merged, staticMatch)
                : merged;
            sink.commitResult(slug, resolvedItem);
          }
        }

        const missingSlugs = chunk.filter((slug) => !matchedSlugs.has(slug));
        if (missingSlugs.length > 0) {
          const staticBySlug = staticFailed
            ? null
            : (mergeStaticBySlug ?? (await this.getStaticBySlugMap()));
          for (const slug of missingSlugs) {
            sink.commitResult(slug, staticBySlug?.get(slug) ?? null);
          }
        }
      } catch {
        const staticBySlug = staticFailed
          ? null
          : (preloadedStaticBySlug ?? (await this.getStaticBySlugMap()));
        for (const slug of chunk) {
          const fallback = staticBySlug?.get(slug);
          if (fallback) {
            sink.commitResult(slug, fallback);
          } else {
            sink.commitError(slug);
          }
        }
      }
    }
  }

  private hydrateListFromTransferState(): boolean {
    if (!isPlatformBrowser(this.config.platformId)) {
      return false;
    }

    if (this.config.transferState.hasKey(this.listStateKey)) {
      const transferred = this.config.transferState.get(this.listStateKey, []);
      this.config.transferState.remove(this.listStateKey);
      this.config.transferState.remove(this.listErrorStateKey);
      if (transferred.length > 0) {
        this.items.set(transferred);
        this.listError.set(false);
        this.listLoaded = true;
        return true;
      }
    }

    if (this.config.transferState.hasKey(this.listErrorStateKey)) {
      const hasError = this.config.transferState.get(this.listErrorStateKey, false);
      this.config.transferState.remove(this.listErrorStateKey);
      if (hasError) {
        this.listError.set(true);
        return true;
      }
    }

    return false;
  }

  private loadStaticFallback(): Promise<readonly TFull[]> {
    if (!this.staticFallbackPromise) {
      let pending: Promise<readonly TFull[]>;
      try {
        pending = this.config.loadStaticFallback();
      } catch (error) {
        return Promise.reject(error);
      }
      const tracked = pending.catch((error) => {
        if (this.staticFallbackPromise === tracked) {
          this.staticFallbackPromise = null;
        }
        throw error;
      });
      this.staticFallbackPromise = tracked;
    }
    return this.staticFallbackPromise;
  }

  private sortByOrder<T extends { order?: number }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }

  private async fetchListFromFirestore(
    staticState: 'unloaded' | 'empty' | 'failed' = 'unloaded',
  ): Promise<TSummary[]> {
    if (isPlatformServer(this.config.platformId)) {
      if (!this.config.serverReader) {
        const fallback = await this.tryLoadStaticFallback();
        return fallback ? this.commitListResult(fallback) : this.commitListError();
      }
      try {
        const items = await withTimeout(
          this.config.serverReader.loadList(),
          FIRESTORE_READ_TIMEOUT_MS,
        );
        if (items.length > 0) {
          const mergedItems = await this.mergeListWithStaticFallback(items);
          return this.commitListResult(this.sortByOrder(mergedItems));
        }
        const fallback = await this.tryLoadStaticFallback();
        return fallback ? this.commitListResult(fallback) : this.commitListError();
      } catch {
        const fallback = await this.tryLoadStaticFallback();
        return fallback && fallback.length > 0
          ? this.commitListResult(fallback)
          : this.commitListError();
      }
    }

    try {
      const db = await this.config.firebase.getFirestore();
      if (!db) {
        if (staticState === 'failed') {
          return this.commitListError();
        }
        if (staticState === 'empty') {
          return this.commitListResult([]);
        }
        const fallback = await this.tryLoadStaticFallback();
        return fallback ? this.commitListResult(fallback) : this.commitListError();
      }

      const { collection, getDocs, limit, orderBy, query, where } =
        await import('firebase/firestore');
      const colRef = collection(db, this.config.collection);
      let items: TFull[];
      const startedAt = Date.now();

      try {
        const orderedQuery = query(
          colRef,
          where('published', '==', true),
          orderBy('order', 'asc'),
          limit(this.maxListItems),
        );
        const snap = await withTimeout(getDocs(orderedQuery), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs.map((docSnap) =>
          this.config.normalize(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch (error) {
        if (!isMissingIndexError(error)) {
          throw error;
        }
        const remainingMs = FIRESTORE_READ_TIMEOUT_MS - (Date.now() - startedAt);
        if (remainingMs <= 0) {
          throw new FirestoreTimeoutError(FIRESTORE_READ_TIMEOUT_MS);
        }
        // Fallback when composite index is still building: bounded published-only read + in-memory sort.
        const fallbackQuery = query(
          colRef,
          where('published', '==', true),
          limit(this.maxListItems),
        );
        const snap = await withTimeout(getDocs(fallbackQuery), remainingMs);
        items = snap.docs
          .flatMap((docSnap) => {
            const raw = docSnap.data() as Record<string, unknown>;
            return isPublishedDocument(raw) ? [this.config.normalize(docSnap.id, raw)] : [];
          })
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }

      if (items.length > 0) {
        const mergedItems = await this.mergeListWithStaticFallback(
          items,
          staticState !== 'unloaded',
        );
        return this.commitListResult(this.sortByOrder(mergedItems));
      }
      if (staticState === 'failed') {
        return this.commitListError();
      }
      if (staticState === 'empty') {
        return this.commitListResult([]);
      }
      const fallback = await this.tryLoadStaticFallback();
      return fallback ? this.commitListResult(fallback) : this.commitListError();
    } catch {
      if (staticState !== 'unloaded') {
        return this.commitListError();
      }
      const fallback = await this.tryLoadStaticFallback();
      return fallback && fallback.length > 0
        ? this.commitListResult(fallback)
        : this.commitListError();
    }
  }

  private async fetchBySlugFromFirestore(
    slug: string,
    staticState: 'unloaded' | 'miss' | 'failed' = 'unloaded',
    sink?: SlugCommitSink<TFull>,
  ): Promise<TFull | undefined> {
    const commitResult = (item: TFull | null): TFull | undefined => {
      if (sink) {
        sink.commitResult(slug, item);
        return item ?? undefined;
      }
      return this.commitDetailResult(slug, item);
    };
    const commitError = (): undefined => {
      if (sink) {
        sink.commitError(slug);
        return undefined;
      }
      return this.commitDetailError(slug);
    };

    if (isPlatformServer(this.config.platformId)) {
      if (!this.config.serverReader) {
        const staticFallback = await this.tryLoadStaticFallback();
        if (!staticFallback) {
          return commitError();
        }
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return commitResult(fallback);
      }
      try {
        const item = await withTimeout(
          this.config.serverReader.loadBySlug(slug),
          FIRESTORE_READ_TIMEOUT_MS,
        );
        if (item) {
          const mergedFallback = await this.mergeItemWithStaticFallback(slug, item);
          const merged = await this.mergeWithStaticDefaults(slug, mergedFallback);
          return commitResult(merged);
        }
        const staticFallback = await this.tryLoadStaticFallback();
        if (!staticFallback) {
          return commitError();
        }
        const resolved = staticFallback.find((fallback) => fallback.slug === slug) ?? null;
        return commitResult(resolved);
      } catch {
        const staticFallback = await this.tryLoadStaticFallback();
        const fallback = staticFallback?.find((item) => item.slug === slug) ?? null;
        return fallback ? commitResult(fallback) : commitError();
      }
    }

    try {
      const db = await this.config.firebase.getFirestore();
      if (!db) {
        if (staticState === 'failed') {
          return commitError();
        }
        if (staticState === 'miss') {
          return commitResult(null);
        }
        const staticFallback = await this.tryLoadStaticFallback();
        if (!staticFallback) {
          return commitError();
        }
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return commitResult(fallback);
      }

      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, this.config.collection, slug);
      const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

      if (!snap.exists()) {
        if (snap.metadata?.fromCache && staticState === 'failed') {
          return commitError();
        }
        if (staticState !== 'unloaded') {
          return commitResult(null);
        }
        const staticFallback = await this.tryLoadStaticFallback();
        if (!staticFallback) {
          return commitError();
        }
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return commitResult(fallback);
      }

      const raw = snap.data() as Record<string, unknown>;
      if (!isPublishedDocument(raw)) {
        return commitResult(null);
      }

      const normalized = this.config.normalize(snap.id, raw);
      const merged = await this.mergeItemWithStaticFallback(
        slug,
        normalized,
        undefined,
        staticState !== 'unloaded',
      );
      const resolvedItem =
        staticState === 'unloaded' ? await this.mergeWithStaticDefaults(slug, merged) : merged;
      return commitResult(resolvedItem);
    } catch {
      if (staticState !== 'unloaded') {
        return commitError();
      }
      const staticFallback = await this.tryLoadStaticFallback();
      const fallback = staticFallback?.find((item) => item.slug === slug) ?? null;
      return fallback ? commitResult(fallback) : commitError();
    }
  }

  private commitListResult(items: readonly (TFull | TSummary)[]): TSummary[] {
    const summaries = items.map(this.config.toSummary);
    this.items.set(summaries);
    this.listError.set(false);

    if (isPlatformServer(this.config.platformId)) {
      this.config.transferState.remove(this.listErrorStateKey);
    }

    if (summaries.length > 0) {
      this.listLoaded = true;
      if (isPlatformServer(this.config.platformId)) {
        const dedupedSummaries = summaries.filter(
          (summary) => !this.config.transferState.hasKey(this.detailStateKey(summary.slug)),
        );
        if (dedupedSummaries.length > 0) {
          this.config.transferState.set(this.listStateKey, dedupedSummaries);
        } else {
          this.config.transferState.remove(this.listStateKey);
        }
      }
    }

    return summaries;
  }

  private commitListError(): TSummary[] {
    this.listError.set(true);
    if (isPlatformServer(this.config.platformId)) {
      this.config.transferState.set(this.listErrorStateKey, true);
    }
    return [];
  }

  private commitDetailResult(slug: string, item: TFull | null): TFull | undefined {
    this.detailCache.set(slug, item);
    this.detailStatusMap.set(slug, item ? 'loaded' : 'not-found');
    this.detailVersion.update((v) => v + 1);
    if (item) {
      this.upsertIntoSignal(this.config.toSummary(item));
    }

    if (isPlatformServer(this.config.platformId)) {
      const transferItem =
        item && this.config.projectTransferDetail ? this.config.projectTransferDetail(item) : item;
      this.config.transferState.set(this.detailStateKey(slug), transferItem);
      this.config.transferState.remove(this.detailStatusStateKey(slug));
      if (item) {
        this.pruneDuplicateListSummaryFromTransferState(slug);
      }
    }

    return item ?? undefined;
  }

  private pruneDuplicateListSummaryFromTransferState(slug: string): void {
    if (!this.config.transferState.hasKey(this.listStateKey)) {
      return;
    }
    const existing = this.config.transferState.get(this.listStateKey, []);
    const filtered = existing.filter((summary) => normalizeSlug(summary.slug) !== slug);
    if (filtered.length === existing.length) {
      return;
    }
    if (filtered.length > 0) {
      this.config.transferState.set(this.listStateKey, filtered);
    } else {
      this.config.transferState.remove(this.listStateKey);
    }
  }

  private commitDetailError(slug: string): undefined {
    this.detailStatusMap.set(slug, 'error');
    this.detailVersion.update((v) => v + 1);

    if (isPlatformServer(this.config.platformId)) {
      this.config.transferState.set(this.detailStatusStateKey(slug), 'error');
    }

    return undefined;
  }

  private upsertIntoSignal(item: TSummary): void {
    this.items.update((current) => {
      const idx = current.findIndex((existing) => existing.slug === item.slug);
      if (idx === -1) {
        return [...current, item];
      }
      const next = [...current];
      next[idx] = item;
      return next;
    });
  }
}
