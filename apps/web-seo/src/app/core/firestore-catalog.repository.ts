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

export interface FirestoreCatalogRepositoryConfig<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
> {
  collection: string;
  stateKeyPrefix?: string;
  platformId: object;
  transferState: TransferState;
  firebase: FirebaseService;
  serverReader: ServerCatalogReader<TFull> | null;
  normalize: (slug: string, raw: Record<string, unknown>) => TFull;
  toSummary: (item: TFull | TSummary) => TSummary;
  loadStaticFallback: () => Promise<readonly TFull[]>;
  browserReadPolicy: BrowserReadPolicy;
  maxListItems?: number;
}

/**
 * Reusable SSR-safe Firestore catalog repository encapsulating TransferState
 * hydration, in-memory detail caching, in-flight request deduplication, lazy
 * static fallback loading, signal upserts, and Firestore list/detail reads.
 */
export class FirestoreCatalogRepository<
  TFull extends CatalogItemBase,
  TSummary extends { slug: string },
> {
  readonly items = signal<TSummary[]>([]);
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);

  private readonly stateKeyPrefix: string;
  private readonly listStateKey: StateKey<TSummary[]>;
  private readonly maxListItems: number;

  private listLoaded = false;
  private listInFlight: Promise<TSummary[]> | null = null;
  private staticFallbackPromise: Promise<readonly TFull[]> | null = null;
  private readonly detailCache = new Map<string, TFull | null>();
  private readonly detailVersion = signal<number>(0);
  private readonly detailInFlight = new Map<string, Promise<TFull | undefined>>();

  constructor(private readonly config: FirestoreCatalogRepositoryConfig<TFull, TSummary>) {
    this.stateKeyPrefix = config.stateKeyPrefix ?? config.collection;
    this.listStateKey = makeStateKey<TSummary[]>(`terraco:firestore:${this.stateKeyPrefix}:list`);
    this.maxListItems = config.maxListItems ?? FIRESTORE_LIST_LIMIT;

    // Hydrate immediately from SSR TransferState on browser with 0 Firestore reads.
    // Summary items stay decoupled from detailCache so loadBySlug always resolves full details.
    this.hydrateListFromTransferState();
  }

  async loadList(): Promise<TSummary[]> {
    if (this.listLoaded) {
      return this.items();
    }

    if (this.hydrateListFromTransferState()) {
      return this.items();
    }

    if (this.listInFlight) {
      return this.listInFlight;
    }

    const request = (
      this.config.browserReadPolicy === 'static-first' && isPlatformBrowser(this.config.platformId)
        ? this.loadStaticFallback().then((staticItems) =>
            staticItems.length > 0
              ? this.commitListResult(staticItems)
              : this.fetchListFromFirestore(),
          )
        : this.fetchListFromFirestore()
    ).finally(() => {
      this.listInFlight = null;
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

    const stateKey = this.detailStateKey(resolved);
    if (isPlatformBrowser(this.config.platformId) && this.config.transferState.hasKey(stateKey)) {
      const transferred = this.config.transferState.get(stateKey, null);
      this.config.transferState.remove(stateKey);
      this.detailCache.set(resolved, transferred);
      this.detailVersion.update((v) => v + 1);
      if (transferred) {
        this.upsertIntoSignal(this.config.toSummary(transferred));
      }
      return transferred ?? undefined;
    }

    const existingInFlight = this.detailInFlight.get(resolved);
    if (existingInFlight) {
      return existingInFlight;
    }

    const request = (
      this.config.browserReadPolicy === 'static-first' && isPlatformBrowser(this.config.platformId)
        ? this.loadStaticFallback().then((staticItems) => {
            const staticMatch = staticItems.find((item) => item.slug === resolved);
            if (staticMatch) {
              return this.commitDetailResult(resolved, staticMatch);
            }
            return this.fetchBySlugFromFirestore(resolved);
          })
        : this.fetchBySlugFromFirestore(resolved)
    ).finally(() => {
      this.detailInFlight.delete(resolved);
    });
    this.detailInFlight.set(resolved, request);
    return request;
  }

  getBySlug(slug: string): TFull | undefined {
    this.detailVersion();
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return undefined;
    }
    return this.detailCache.get(resolved) ?? undefined;
  }

  private detailStateKey(slug: string): StateKey<TFull | null> {
    return makeStateKey<TFull | null>(`terraco:firestore:${this.stateKeyPrefix}:detail:${slug}`);
  }

  private hydrateListFromTransferState(): boolean {
    if (
      isPlatformBrowser(this.config.platformId) &&
      this.config.transferState.hasKey(this.listStateKey)
    ) {
      const transferred = this.config.transferState.get(this.listStateKey, []);
      this.config.transferState.remove(this.listStateKey);
      if (transferred.length > 0) {
        this.items.set(transferred);
        this.listLoaded = true;
        return true;
      }
    }
    return false;
  }

  private loadStaticFallback(): Promise<readonly TFull[]> {
    if (!this.staticFallbackPromise) {
      this.staticFallbackPromise = this.config.loadStaticFallback();
    }
    return this.staticFallbackPromise;
  }

  private sortByOrder<T extends { order?: number }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }

  private async fetchListFromFirestore(): Promise<TSummary[]> {
    if (isPlatformServer(this.config.platformId)) {
      if (!this.config.serverReader) {
        return this.commitListResult(await this.loadStaticFallback());
      }
      this.isLoadingList.set(true);
      try {
        const items = await withTimeout(
          this.config.serverReader.loadList(),
          FIRESTORE_READ_TIMEOUT_MS,
        );
        if (items.length > 0) {
          return this.commitListResult(this.sortByOrder(items));
        }
        return this.commitListResult(await this.loadStaticFallback());
      } catch {
        return this.commitListResult(await this.loadStaticFallback());
      } finally {
        this.isLoadingList.set(false);
      }
    }

    const db = await this.config.firebase.getFirestore();
    if (!db) {
      return this.commitListResult(await this.loadStaticFallback());
    }

    this.isLoadingList.set(true);
    try {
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
        return this.commitListResult(this.sortByOrder(items));
      }
      return this.commitListResult(await this.loadStaticFallback());
    } catch {
      return this.commitListResult(await this.loadStaticFallback());
    } finally {
      this.isLoadingList.set(false);
    }
  }

  private async fetchBySlugFromFirestore(slug: string): Promise<TFull | undefined> {
    if (isPlatformServer(this.config.platformId)) {
      if (!this.config.serverReader) {
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }
      this.isLoadingDetail.set(true);
      try {
        const item = await withTimeout(
          this.config.serverReader.loadBySlug(slug),
          FIRESTORE_READ_TIMEOUT_MS,
        );
        if (item) {
          return this.commitDetailResult(slug, item);
        }
        const staticFallback = await this.loadStaticFallback();
        const resolved = staticFallback.find((fallback) => fallback.slug === slug) ?? null;
        return this.commitDetailResult(slug, resolved);
      } catch {
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return fallback ? this.commitDetailResult(slug, fallback) : undefined;
      } finally {
        this.isLoadingDetail.set(false);
      }
    }

    const db = await this.config.firebase.getFirestore();
    if (!db) {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return this.commitDetailResult(slug, fallback);
    }

    this.isLoadingDetail.set(true);
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, this.config.collection, slug);
      const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

      if (!snap.exists()) {
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }

      const raw = snap.data() as Record<string, unknown>;
      if (!isPublishedDocument(raw)) {
        return this.commitDetailResult(slug, null);
      }

      const normalized = this.config.normalize(snap.id, raw);
      return this.commitDetailResult(slug, normalized);
    } catch {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return fallback ? this.commitDetailResult(slug, fallback) : undefined;
    } finally {
      this.isLoadingDetail.set(false);
    }
  }

  private commitListResult(items: readonly (TFull | TSummary)[]): TSummary[] {
    const summaries = items.map(this.config.toSummary);
    this.items.set(summaries);

    if (summaries.length > 0) {
      this.listLoaded = true;
      if (isPlatformServer(this.config.platformId)) {
        this.config.transferState.set(this.listStateKey, summaries);
      }
    }

    return summaries;
  }

  private commitDetailResult(slug: string, item: TFull | null): TFull | undefined {
    this.detailCache.set(slug, item);
    this.detailVersion.update((v) => v + 1);
    if (item) {
      this.upsertIntoSignal(this.config.toSummary(item));
    }

    if (isPlatformServer(this.config.platformId)) {
      this.config.transferState.set(this.detailStateKey(slug), item);
    }

    return item ?? undefined;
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
