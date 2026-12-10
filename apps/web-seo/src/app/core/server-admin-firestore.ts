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
export const MAX_SLUG_CACHE_ENTRIES = 200;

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
  now?: () => number;
  getDb?: () => ReturnType<typeof getAdminFirestore>;
}

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

export interface ServerCollectionCacheStore<T> {
  listCache: CachedEntry<T[]> | null;
  listInFlight: Promise<T[]> | null;
  readonly slugCache: Map<string, CachedEntry<T | undefined>>;
  readonly slugInFlight: Map<string, Promise<T | undefined>>;
  generation: number;
  clear(): void;
}

/**
 * Creates an isolated per-collection cache store for process-level TTL caching,
 * single-flight coalescing, and generation-safe invalidation.
 */
export function createServerCollectionCacheStore<T>(): ServerCollectionCacheStore<T> {
  const store: ServerCollectionCacheStore<T> = {
    listCache: null,
    listInFlight: null,
    slugCache: new Map<string, CachedEntry<T | undefined>>(),
    slugInFlight: new Map<string, Promise<T | undefined>>(),
    generation: 0,
    clear(): void {
      store.generation += 1;
      store.listCache = null;
      store.listInFlight = null;
      store.slugCache.clear();
      store.slugInFlight.clear();
    },
  };
  return store;
}

export interface CachedServerCollectionReaderOptions<
  T extends CatalogItemBase,
> extends ServerCollectionReaderOptions<T> {
  ttlMs?: number;
  now?: () => number;
  maxSlugEntries?: number;
  cacheStore?: ServerCollectionCacheStore<T>;
}

function setSlugCacheEntry<T>(
  slugCache: Map<string, CachedEntry<T | undefined>>,
  slug: string,
  value: T | undefined,
  expiresAt: number,
  maxSlugEntries: number,
): void {
  if (slugCache.has(slug)) {
    slugCache.delete(slug);
  } else if (slugCache.size >= maxSlugEntries) {
    const oldestKey = slugCache.keys().next().value;
    if (oldestKey !== undefined) {
      slugCache.delete(oldestKey);
    }
  }
  slugCache.set(slug, { value, expiresAt });
}

/**
 * Wraps `createServerCollectionReader` with process-level TTL caching,
 * list-to-slug warm-up, bounded FIFO slug eviction, single-flight coalescing,
 * generation-safe invalidation, and non-caching of errors.
 */
export function createCachedServerCollectionReader<T extends CatalogItemBase>(
  options: CachedServerCollectionReaderOptions<T>,
): ServerCatalogReader<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const maxSlugEntries = options.maxSlugEntries ?? MAX_SLUG_CACHE_ENTRIES;
  const store = options.cacheStore ?? createServerCollectionCacheStore<T>();
  const baseReader = createServerCollectionReader<T>({
    collection: options.collection,
    normalize: options.normalize,
    fallbackToCollectionScan: options.fallbackToCollectionScan,
    maxListItems: options.maxListItems,
    getDb: options.getDb ?? getAdminFirestore,
  });

  return {
    async loadList(): Promise<T[]> {
      const currentTime = now();
      if (ttlMs > 0 && store.listCache && store.listCache.expiresAt > currentTime) {
        return [...store.listCache.value];
      }

      if (store.listInFlight) {
        return store.listInFlight.then((items) => [...items]);
      }

      const generation = store.generation;
      const request = baseReader
        .loadList()
        .then((items) => {
          if (ttlMs > 0 && store.generation === generation) {
            const expiresAt = now() + ttlMs;
            store.listCache = { value: [...items], expiresAt };
            for (const item of items) {
              setSlugCacheEntry(store.slugCache, item.slug, item, expiresAt, maxSlugEntries);
            }
          }
          return items;
        })
        .finally(() => {
          if (store.listInFlight === request) {
            store.listInFlight = null;
          }
        });

      store.listInFlight = request;
      return request.then((items) => [...items]);
    },

    async loadBySlug(slug: string): Promise<T | undefined> {
      const normalized = normalizeSlug(slug);
      if (!normalized) {
        return undefined;
      }

      const currentTime = now();
      if (ttlMs > 0 && store.listCache && store.listCache.expiresAt > currentTime) {
        const fromList = store.listCache.value.find((item) => item.slug === normalized);
        if (fromList) {
          return fromList;
        }
      }

      if (ttlMs > 0) {
        const cached = store.slugCache.get(normalized);
        if (cached) {
          if (cached.expiresAt > currentTime) {
            return cached.value;
          }
          store.slugCache.delete(normalized);
        }
      }

      const existingInFlight = store.slugInFlight.get(normalized);
      if (existingInFlight) {
        return existingInFlight;
      }

      const generation = store.generation;
      const request = baseReader
        .loadBySlug(normalized)
        .then((item) => {
          if (ttlMs > 0 && store.generation === generation) {
            setSlugCacheEntry(store.slugCache, normalized, item, now() + ttlMs, maxSlugEntries);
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
    },
  };
}
