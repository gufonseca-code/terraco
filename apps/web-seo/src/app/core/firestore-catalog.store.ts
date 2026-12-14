import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  type StateKey,
  type TransferState,
  type WritableSignal,
  makeStateKey,
  signal,
} from '@angular/core';
import { type FirebaseService } from './firebase.service';
import {
  type CatalogRecord,
  FIRESTORE_READ_TIMEOUT_MS,
  filterAndSortPublished,
  isFirestorePermissionDenied,
  mergeCatalogBySlug,
  withTimeout,
} from './firestore.utils';

export type { CatalogRecord } from './firestore.utils';

export interface CatalogServerReader<T> {
  loadList(): Promise<T[]>;
  loadBySlug(slug: string): Promise<T | undefined>;
}

export type CatalogFirebaseClient = Pick<FirebaseService, 'getFirestore'> &
  Partial<Pick<FirebaseService, 'canDistinguishPermissionDenied'>>;

export interface FirestoreCatalogStoreOptions<
  T extends CatalogRecord,
  TSummary extends Pick<CatalogRecord, 'slug'> = T,
> {
  platformId: object | string;
  transferState: TransferState;
  firebase: CatalogFirebaseClient;
  collectionName: string;
  listStateKey: StateKey<TSummary[]>;
  detailStateKeyPrefix: string;
  initialData: readonly T[];
  normalizeDoc: (slug: string, raw: Record<string, unknown>) => T;
  toSummary?: (item: T) => TSummary;
  normalizeSlug?: (slug: string) => string;
  serverReader?: CatalogServerReader<T> | null;
  browserStaleWhileRevalidate?: boolean;
  isLoadingList?: WritableSignal<boolean>;
  isLoadingDetail?: WritableSignal<boolean>;
  timeoutMs?: number;
}

/**
 * Reusable non-DI catalog store composed by Angular services (`LancamentosService`,
 * `BairrosService`) to manage SSR TransferState summary projection & hydration,
 * reactive decoupled detail caching, in-flight request coalescing, Firestore ordered
 * queries with composite-index fallbacks, static catalog merges, and signal commits.
 */
export class FirestoreCatalogStore<
  T extends CatalogRecord,
  TSummary extends Pick<CatalogRecord, 'slug'> = T,
> {
  readonly items: WritableSignal<TSummary[]> = signal<TSummary[]>([]);

  private readonly platformId: object;
  private readonly transferState: TransferState;
  private readonly firebase: CatalogFirebaseClient;
  private readonly collectionName: string;
  private readonly listStateKey: StateKey<TSummary[]>;
  private readonly detailStateKeyPrefix: string;
  private readonly initialData: T[];
  private readonly normalizeDoc: (slug: string, raw: Record<string, unknown>) => T;
  private readonly toSummaryFn: (item: T) => TSummary;
  private readonly normalizeSlugFn: (slug: string) => string;
  private readonly serverReader: CatalogServerReader<T> | null;
  private readonly browserStaleWhileRevalidate: boolean;
  private readonly isLoadingList?: WritableSignal<boolean>;
  private readonly isLoadingDetail?: WritableSignal<boolean>;
  private readonly timeoutMs: number;

  private listLoaded = false;
  private listInFlight: Promise<TSummary[]> | null = null;
  private activeDetailLoads = 0;
  private readonly detailCache = signal<ReadonlyMap<string, T | null>>(new Map());
  private readonly detailInFlight = new Map<string, Promise<T | undefined>>();

  constructor(options: FirestoreCatalogStoreOptions<T, TSummary>) {
    this.platformId = options.platformId as object;
    this.transferState = options.transferState;
    this.firebase = options.firebase;
    this.collectionName = options.collectionName;
    this.listStateKey = options.listStateKey;
    this.detailStateKeyPrefix = options.detailStateKeyPrefix;
    this.initialData = options.initialData.filter((item) => item.published !== false);
    this.normalizeDoc = options.normalizeDoc;
    this.toSummaryFn = options.toSummary ?? ((item) => item as unknown as TSummary);
    this.normalizeSlugFn = options.normalizeSlug ?? ((slug) => slug);
    this.serverReader = options.serverReader ?? null;
    this.browserStaleWhileRevalidate = options.browserStaleWhileRevalidate ?? false;
    this.isLoadingList = options.isLoadingList;
    this.isLoadingDetail = options.isLoadingDetail;
    this.timeoutMs = options.timeoutMs ?? FIRESTORE_READ_TIMEOUT_MS;

    // Hydrate immediately from SSR TransferState on browser with 0 Firestore reads.
    this.hydrateListFromTransferState();
  }

  /**
   * Loads published catalog summaries: checks in-memory cache and SSR TransferState
   * first, serves bundled static catalog data on browser navigation (optionally
   * refreshing in the background when `browserStaleWhileRevalidate` is enabled),
   * and reads live Cloud Firestore on SSR while populating projected TransferState.
   */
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

    if (isPlatformBrowser(this.platformId) && this.initialData.length > 0) {
      const committed = this.commitListResult([...this.initialData]);
      if (this.browserStaleWhileRevalidate) {
        const refresh = this.fetchListFromFirestore(true)
          .catch(() => committed)
          .finally(() => {
            this.listInFlight = null;
          });
        this.listInFlight = refresh;
        void refresh;
      }
      return committed;
    }

    const request = this.fetchListFromFirestore(false).finally(() => {
      this.listInFlight = null;
    });
    this.listInFlight = request;
    return request;
  }

  /**
   * Loads full published catalog records (including metadata such as `updatedAt`
   * and `published`) for server-side sitemap generation without mutating list
   * signals or `TransferState`.
   */
  async loadFullList(): Promise<T[]> {
    return this.resolveFullList(false);
  }

  /**
   * Loads a single full catalog record by slug, checking reactive in-memory
   * detail cache, SSR TransferState, and bundled static catalog data in the
   * browser before falling back to Cloud Firestore (`getDoc`, 1 read max) for
   * unknown/unbundled slugs.
   */
  async loadBySlug(rawSlug: string): Promise<T | undefined> {
    const slug = this.normalizeSlugFn(rawSlug);
    if (!slug) {
      return undefined;
    }

    const cached = this.detailCache();
    if (cached.has(slug)) {
      return cached.get(slug) ?? undefined;
    }

    const stateKey = this.detailStateKey(slug);
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(stateKey)) {
      const transferred = this.transferState.get(stateKey, null);
      this.transferState.remove(stateKey);
      this.setDetailCacheEntry(slug, transferred);
      if (transferred) {
        this.upsertIntoSignal(transferred);
      }
      return transferred ?? undefined;
    }

    if (isPlatformBrowser(this.platformId)) {
      const staticMatch = this.findStaticBySlug(slug);
      if (staticMatch) {
        const committed = this.commitDetailResult(slug, staticMatch);
        if (this.browserStaleWhileRevalidate && !this.detailInFlight.has(slug)) {
          const refresh = this.fetchBySlugFromFirestore(slug, true)
            .catch(() => committed)
            .finally(() => {
              this.detailInFlight.delete(slug);
            });
          this.detailInFlight.set(slug, refresh);
          void refresh;
        }
        return committed;
      }
    }

    const existingInFlight = this.detailInFlight.get(slug);
    if (existingInFlight) {
      return existingInFlight;
    }

    const request = this.fetchBySlugFromFirestore(slug, false).finally(() => {
      this.detailInFlight.delete(slug);
    });
    this.detailInFlight.set(slug, request);
    return request;
  }

  getBySlug(rawSlug: string): T | undefined {
    const slug = this.normalizeSlugFn(rawSlug);
    if (!slug) {
      return undefined;
    }
    return this.detailCache().get(slug) ?? undefined;
  }

  hasCachedDetail(rawSlug: string): boolean {
    const slug = this.normalizeSlugFn(rawSlug);
    if (!slug) {
      return false;
    }
    return this.detailCache().has(slug);
  }

  private hydrateListFromTransferState(): boolean {
    if (!isPlatformBrowser(this.platformId) || !this.transferState.hasKey(this.listStateKey)) {
      return false;
    }

    const transferred = this.transferState.get(this.listStateKey, []);
    this.transferState.remove(this.listStateKey);
    if (transferred.length > 0) {
      this.items.set(transferred);
      this.listLoaded = true;
      return true;
    }

    return false;
  }

  private detailStateKey(slug: string): StateKey<T | null> {
    return makeStateKey<T | null>(`${this.detailStateKeyPrefix}${slug}`);
  }

  private findStaticBySlug(slug: string): T | undefined {
    return this.initialData.find((item) => this.normalizeSlugFn(item.slug) === slug);
  }

  private async resolveFullList(background: boolean): Promise<T[]> {
    if (isPlatformServer(this.platformId) && this.serverReader) {
      if (!background) {
        this.isLoadingList?.set(true);
      }
      try {
        const items = await withTimeout(this.serverReader.loadList(), this.timeoutMs);
        return mergeCatalogBySlug(this.initialData, items);
      } catch {
        // Fall through to Web SDK / initialData fallback if Admin ADC is unavailable locally.
      } finally {
        if (!background) {
          this.isLoadingList?.set(false);
        }
      }
    }

    let db: Awaited<ReturnType<CatalogFirebaseClient['getFirestore']>>;
    try {
      db = await this.firebase.getFirestore();
    } catch {
      return [...this.initialData];
    }
    if (!db) {
      return [...this.initialData];
    }

    if (!background) {
      this.isLoadingList?.set(true);
    }
    try {
      const { collection, getDocs, orderBy, query, where } = await import('firebase/firestore');
      const colRef = collection(db, this.collectionName);
      let items: T[];

      try {
        const orderedQuery = query(colRef, where('published', '==', true), orderBy('order', 'asc'));
        const snap = await withTimeout(getDocs(orderedQuery), this.timeoutMs);
        items = snap.docs.map((docSnap) =>
          this.normalizeDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch {
        // Fallback when composite index is still building: filter by published == true and sort in memory.
        const publishedQuery = query(colRef, where('published', '==', true));
        const snap = await withTimeout(getDocs(publishedQuery), this.timeoutMs);
        items = filterAndSortPublished(
          snap.docs.map((docSnap) =>
            this.normalizeDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
          ),
        );
      }

      return mergeCatalogBySlug(this.initialData, items);
    } catch {
      return [...this.initialData];
    } finally {
      if (!background) {
        this.isLoadingList?.set(false);
      }
    }
  }

  private async fetchListFromFirestore(background: boolean): Promise<TSummary[]> {
    const items = await this.resolveFullList(background);
    return this.commitListResult(items);
  }

  private async fetchBySlugFromFirestore(
    slug: string,
    background: boolean,
  ): Promise<T | undefined> {
    if (!background) {
      this.activeDetailLoads++;
      this.isLoadingDetail?.set(true);
    }
    try {
      if (isPlatformServer(this.platformId) && this.serverReader) {
        try {
          const item = await withTimeout(this.serverReader.loadBySlug(slug), this.timeoutMs);
          const resolved = item ?? this.findStaticBySlug(slug) ?? null;
          return this.commitDetailResult(slug, resolved);
        } catch {
          // Fall through to Web SDK / initialData fallback if Admin ADC is unavailable locally.
        }
      }

      try {
        const db = await this.firebase.getFirestore();
        if (!db) {
          const fallback = this.findStaticBySlug(slug) ?? null;
          return this.commitDetailResult(slug, fallback);
        }

        const { doc, getDoc } = await import('firebase/firestore');
        const docRef = doc(db, this.collectionName, slug);
        const snap = await withTimeout(getDoc(docRef), this.timeoutMs);

        if (!snap.exists()) {
          // Check static fallback only if the catalog has not been seeded yet for a known static slug.
          const staticFallback = this.findStaticBySlug(slug) ?? null;
          return this.commitDetailResult(slug, staticFallback);
        }

        const raw = snap.data() as Record<string, unknown>;
        if (raw['published'] === false) {
          return this.commitDetailResult(slug, null);
        }

        const normalized = this.normalizeDoc(snap.id, raw);
        return this.commitDetailResult(slug, normalized);
      } catch (error) {
        if (
          isFirestorePermissionDenied(error) &&
          this.firebase.canDistinguishPermissionDenied !== false
        ) {
          return this.commitDetailResult(slug, null);
        }
        const fallback = this.findStaticBySlug(slug) ?? null;
        return fallback ? this.commitDetailResult(slug, fallback) : undefined;
      }
    } finally {
      if (!background) {
        this.activeDetailLoads = Math.max(0, this.activeDetailLoads - 1);
        this.isLoadingDetail?.set(this.activeDetailLoads > 0);
      }
    }
  }

  private commitListResult(items: T[]): TSummary[] {
    const summaries = items.map((item) => this.toSummaryFn(item));
    this.items.set(summaries);

    if (summaries.length > 0) {
      this.listLoaded = true;
      if (isPlatformServer(this.platformId)) {
        this.transferState.set(this.listStateKey, summaries);
      }
    }

    return summaries;
  }

  private commitDetailResult(slug: string, item: T | null): T | undefined {
    this.setDetailCacheEntry(slug, item);
    if (item) {
      this.upsertIntoSignal(item);
    }

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(this.detailStateKey(slug), item);
    }

    return item ?? undefined;
  }

  private setDetailCacheEntry(slug: string, item: T | null): void {
    this.detailCache.update((current) => {
      const next = new Map(current);
      next.set(slug, item);
      return next;
    });
  }

  private upsertIntoSignal(item: T): void {
    const summary = this.toSummaryFn(item);
    const normalizedItemSlug = this.normalizeSlugFn(summary.slug);
    this.items.update((current) => {
      const idx = current.findIndex(
        (existing) => this.normalizeSlugFn(existing.slug) === normalizedItemSlug,
      );
      if (idx === -1) {
        return [...current, summary];
      }
      const next = [...current];
      next[idx] = summary;
      return next;
    });
  }
}
