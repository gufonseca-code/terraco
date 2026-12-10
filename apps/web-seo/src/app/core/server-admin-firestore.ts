import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CatalogItemBase, ServerCatalogReader } from './firestore-catalog.repository';
import {
  FIRESTORE_LIST_LIMIT,
  isMissingIndexError,
  isPublishedDocument,
  normalizeSlug,
} from './firestore.utils';
import { resolveFirebaseEnvConfig } from './site.config';

const ADMIN_APP_NAME = 'terraco-ssr-admin';
export const DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS = 300_000;
export const DEFAULT_SERVER_COLLECTION_STALE_WHILE_REVALIDATE_MS = 300_000;
export const DEFAULT_NEGATIVE_SLUG_CACHE_TTL_MS = 60_000;
export const MAX_SLUG_CACHE_ENTRIES = 200;
export const MAX_NEGATIVE_SLUG_CACHE_ENTRIES = 200;

/**
 * Returns the shared `firebase-admin` Firestore instance for SSR, prerendering,
 * and sitemap generation, reusing the `terraco-ssr-admin` app across readers.
 */
export function getAdminFirestore() {
  const config = resolveFirebaseEnvConfig();
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);

  const app =
    existing ??
    initializeApp(
      {
        projectId: config.projectId,
        ...(config.useEmulators ? {} : { credential: applicationDefault() }),
      },
      ADMIN_APP_NAME,
    );

  const databaseId = config.firestoreDatabaseId;
  return databaseId && databaseId !== '(default)'
    ? getFirestore(app, databaseId)
    : getFirestore(app);
}

export interface ServerCollectionReaderOptions<T extends { published?: boolean; order?: number }> {
  collection: string;
  normalize: (slug: string, raw: Record<string, unknown>) => T;
  getDb?: () => ReturnType<typeof getAdminFirestore>;
  /**
   * When true (default), falls back to a bounded published-only query + in-memory
   * filter/sort if the composite-indexed query rejects with a missing-index
   * (`FAILED_PRECONDITION`) error (e.g. while an index is still building).
   * When false, indexed query errors propagate to the caller.
   */
  fallbackToCollectionScan?: boolean;
  maxListItems?: number;
}

/**
 * Factory for server-only Admin Firestore collection readers with consistent
 * slug validation, `isPublishedDocument` enforcement, and optional
 * index-fallback bounded reads.
 */
export function createServerCollectionReader<T extends { published?: boolean; order?: number }>(
  options: ServerCollectionReaderOptions<T>,
): ServerCatalogReader<T> {
  const getDb = options.getDb ?? getAdminFirestore;
  const fallbackToCollectionScan = options.fallbackToCollectionScan ?? true;
  const maxListItems = options.maxListItems ?? FIRESTORE_LIST_LIMIT;

  return {
    async loadList(): Promise<T[]> {
      const db = getDb();
      const colRef = db.collection(options.collection);

      try {
        const snap = await colRef
          .where('published', '==', true)
          .orderBy('order', 'asc')
          .limit(maxListItems)
          .get();
        return snap.docs.map((docSnap) =>
          options.normalize(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch (error) {
        if (!fallbackToCollectionScan || !isMissingIndexError(error)) {
          throw error;
        }
        const snap = await colRef.where('published', '==', true).limit(maxListItems).get();
        return snap.docs
          .flatMap((docSnap) => {
            const raw = docSnap.data() as Record<string, unknown>;
            return isPublishedDocument(raw) ? [options.normalize(docSnap.id, raw)] : [];
          })
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }
    },

    async loadBySlug(slug: string): Promise<T | undefined> {
      const normalized = normalizeSlug(slug);
      if (!normalized) {
        return undefined;
      }

      const db = getDb();
      const snap = await db.collection(options.collection).doc(normalized).get();
      if (!snap.exists) {
        return undefined;
      }

      const raw = snap.data() as Record<string, unknown>;
      if (!isPublishedDocument(raw)) {
        return undefined;
      }

      return options.normalize(snap.id, raw);
    },
  };
}

export interface ServerCollectionCacheOptions {
  ttlMs?: number;
  staleWhileRevalidateMs?: number;
  negativeTtlMs?: number;
  maxSlugEntries?: number;
  maxNegativeSlugEntries?: number;
  now?: () => number;
  getDb?: () => ReturnType<typeof getAdminFirestore>;
}

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

interface CachedListEntry<T> {
  value: T[];
  bySlug: Map<string, T>;
  isComplete: boolean;
  expiresAt: number;
  staleUntil: number;
}

interface NegativeCachedEntry {
  expiresAt: number;
}

export interface ServerCollectionCacheStore<T> {
  listCache: CachedListEntry<T> | null;
  listInFlight: Promise<T[]> | null;
  readonly slugCache: Map<string, CachedEntry<T>>;
  readonly negativeSlugCache: Map<string, NegativeCachedEntry>;
  readonly slugInFlight: Map<string, Promise<T | undefined>>;
  generation: number;
  clear(): void;
}

/**
 * Creates an isolated per-collection cache store for process-level TTL/SWR caching,
 * single-flight coalescing, negative-entry isolation, and generation-safe invalidation.
 */
export function createServerCollectionCacheStore<T>(): ServerCollectionCacheStore<T> {
  const store: ServerCollectionCacheStore<T> = {
    listCache: null,
    listInFlight: null,
    slugCache: new Map<string, CachedEntry<T>>(),
    negativeSlugCache: new Map<string, NegativeCachedEntry>(),
    slugInFlight: new Map<string, Promise<T | undefined>>(),
    generation: 0,
    clear(): void {
      store.generation += 1;
      store.listCache = null;
      store.listInFlight = null;
      store.slugCache.clear();
      store.negativeSlugCache.clear();
      store.slugInFlight.clear();
    },
  };
  return store;
}

export interface CachedServerCollectionReaderOptions<
  T extends CatalogItemBase,
> extends ServerCollectionReaderOptions<T> {
  ttlMs?: number;
  staleWhileRevalidateMs?: number;
  negativeTtlMs?: number;
  now?: () => number;
  maxSlugEntries?: number;
  maxNegativeSlugEntries?: number;
  cacheStore?: ServerCollectionCacheStore<T>;
}

function setBoundedCacheEntry<V>(
  cache: Map<string, V>,
  key: string,
  entry: V,
  maxEntries: number,
): void {
  if (maxEntries <= 0) {
    return;
  }
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, entry);
}

/**
 * Wraps `createServerCollectionReader` with process-level TTL/SWR caching,
 * indexed list-to-slug warm-up, authoritative non-truncated list miss resolution,
 * isolated bounded FIFO positive/negative slug caches, single-flight coalescing
 * (including `loadBySlug` onto `listInFlight`), generation-safe invalidation,
 * and non-caching of errors.
 */
export function createCachedServerCollectionReader<T extends CatalogItemBase>(
  options: CachedServerCollectionReaderOptions<T>,
): ServerCatalogReader<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS;
  const effectiveSwrMs =
    ttlMs > 0
      ? Math.max(
          0,
          options.staleWhileRevalidateMs ?? DEFAULT_SERVER_COLLECTION_STALE_WHILE_REVALIDATE_MS,
        )
      : 0;
  const negativeTtlMs = Math.max(
    0,
    options.negativeTtlMs ?? Math.min(Math.max(0, ttlMs), DEFAULT_NEGATIVE_SLUG_CACHE_TTL_MS),
  );
  const now = options.now ?? Date.now;
  const maxListItems = options.maxListItems ?? FIRESTORE_LIST_LIMIT;
  const maxSlugEntries = options.maxSlugEntries ?? MAX_SLUG_CACHE_ENTRIES;
  const maxNegativeSlugEntries = options.maxNegativeSlugEntries ?? MAX_NEGATIVE_SLUG_CACHE_ENTRIES;
  const store = options.cacheStore ?? createServerCollectionCacheStore<T>();
  const baseReader = createServerCollectionReader<T>({
    collection: options.collection,
    normalize: options.normalize,
    fallbackToCollectionScan: options.fallbackToCollectionScan,
    maxListItems,
    getDb: options.getDb ?? getAdminFirestore,
  });

  function startListRefresh(): Promise<T[]> {
    if (store.listInFlight) {
      return store.listInFlight;
    }

    const generation = store.generation;
    const request = baseReader
      .loadList()
      .then((items) => {
        if (ttlMs > 0 && store.generation === generation) {
          const writtenAt = now();
          const expiresAt = writtenAt + ttlMs;
          const staleUntil = expiresAt + effectiveSwrMs;
          const bySlug = new Map<string, T>();
          for (const item of items) {
            const itemKey = normalizeSlug(item.slug) ?? item.slug;
            bySlug.set(itemKey, item);
            store.negativeSlugCache.delete(itemKey);
            setBoundedCacheEntry(
              store.slugCache,
              itemKey,
              { value: item, expiresAt, staleUntil },
              maxSlugEntries,
            );
          }
          store.listCache = {
            value: [...items],
            bySlug,
            isComplete: items.length < maxListItems,
            expiresAt,
            staleUntil,
          };
        }
        return items;
      })
      .finally(() => {
        if (store.listInFlight === request) {
          store.listInFlight = null;
        }
      });

    store.listInFlight = request;
    return request;
  }

  function triggerBackgroundListRefresh(): void {
    if (!store.listInFlight) {
      void startListRefresh().catch(() => undefined);
    }
  }

  function startSlugRefresh(normalized: string): Promise<T | undefined> {
    const existing = store.slugInFlight.get(normalized);
    if (existing) {
      return existing;
    }

    const generation = store.generation;
    const request = baseReader
      .loadBySlug(normalized)
      .then((item) => {
        if (store.generation === generation) {
          const writtenAt = now();
          if (item !== undefined) {
            if (ttlMs > 0) {
              const expiresAt = writtenAt + ttlMs;
              const staleUntil = expiresAt + effectiveSwrMs;
              store.negativeSlugCache.delete(normalized);
              setBoundedCacheEntry(
                store.slugCache,
                normalized,
                { value: item, expiresAt, staleUntil },
                maxSlugEntries,
              );
            }
          } else if (negativeTtlMs > 0) {
            store.slugCache.delete(normalized);
            setBoundedCacheEntry(
              store.negativeSlugCache,
              normalized,
              { expiresAt: writtenAt + negativeTtlMs },
              maxNegativeSlugEntries,
            );
          }
        }
        return item;
      })
      .finally(() => {
        if (store.slugInFlight.get(normalized) === request) {
          store.slugInFlight.delete(normalized);
        }
      });

    store.slugInFlight.set(normalized, request);
    return request;
  }

  function triggerBackgroundSlugRefresh(normalized: string): void {
    if (!store.slugInFlight.has(normalized)) {
      void startSlugRefresh(normalized).catch(() => undefined);
    }
  }

  return {
    async loadList(): Promise<T[]> {
      const currentTime = now();
      if (ttlMs > 0 && store.listCache) {
        if (store.listCache.expiresAt > currentTime) {
          return [...store.listCache.value];
        }
        if (store.listCache.staleUntil > currentTime) {
          triggerBackgroundListRefresh();
          return [...store.listCache.value];
        }
        store.listCache = null;
      }

      if (store.listInFlight) {
        return store.listInFlight.then((items) => [...items]);
      }

      return startListRefresh().then((items) => [...items]);
    },

    async loadBySlug(slug: string): Promise<T | undefined> {
      const normalized = normalizeSlug(slug);
      if (!normalized) {
        return undefined;
      }

      const currentTime = now();
      if (ttlMs > 0 && store.listCache) {
        if (store.listCache.expiresAt > currentTime) {
          const fromList = store.listCache.bySlug.get(normalized);
          if (fromList !== undefined) {
            return fromList;
          }
          if (store.listCache.isComplete) {
            return undefined;
          }
        } else if (store.listCache.staleUntil > currentTime) {
          const fromList = store.listCache.bySlug.get(normalized);
          if (fromList !== undefined) {
            triggerBackgroundListRefresh();
            return fromList;
          }
          if (store.listCache.isComplete) {
            triggerBackgroundListRefresh();
            return undefined;
          }
        } else {
          store.listCache = null;
        }
      }

      if (ttlMs > 0) {
        const cached = store.slugCache.get(normalized);
        if (cached) {
          if (cached.expiresAt > currentTime) {
            return cached.value;
          }
          if (cached.staleUntil > currentTime) {
            triggerBackgroundSlugRefresh(normalized);
            return cached.value;
          }
          store.slugCache.delete(normalized);
        }
      }

      if (store.listInFlight) {
        const items = await store.listInFlight;
        const match = items.find((item) => (normalizeSlug(item.slug) ?? item.slug) === normalized);
        if (match !== undefined) {
          return match;
        }
        if (items.length < maxListItems) {
          return undefined;
        }
      }

      if (negativeTtlMs > 0) {
        const negativeEntry = store.negativeSlugCache.get(normalized);
        if (negativeEntry) {
          if (negativeEntry.expiresAt > now()) {
            return undefined;
          }
          store.negativeSlugCache.delete(normalized);
        }
      }

      const existingInFlight = store.slugInFlight.get(normalized);
      if (existingInFlight) {
        return existingInFlight;
      }

      return startSlugRefresh(normalized);
    },
  };
}
