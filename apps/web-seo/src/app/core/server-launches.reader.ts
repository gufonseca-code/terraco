import { type Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import {
  DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS,
  DEFAULT_SERVER_COLLECTION_STALE_WHILE_REVALIDATE_MS,
  MAX_NEGATIVE_SLUG_CACHE_ENTRIES,
  MAX_SLUG_CACHE_ENTRIES,
  type ServerCollectionCacheOptions,
  createCachedServerCollectionReader,
  createServerCollectionCacheStore,
  getAdminFirestore,
} from './server-admin-firestore';

const LAUNCHES_COLLECTION = 'launches';
export const DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS = DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS;
export const DEFAULT_SERVER_LAUNCHES_STALE_WHILE_REVALIDATE_MS =
  DEFAULT_SERVER_COLLECTION_STALE_WHILE_REVALIDATE_MS;
export { MAX_NEGATIVE_SLUG_CACHE_ENTRIES, MAX_SLUG_CACHE_ENTRIES };

export type ServerLaunchesReaderOptions = ServerCollectionCacheOptions;

const launchesCacheStore = createServerCollectionCacheStore<Lancamento>();

export function clearServerLaunchesCache(): void {
  launchesCacheStore.clear();
}

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR & prerendering,
 * allowing `firestore.googleapis.com` to remain `ENFORCED` for browser clients.
 */
export function createServerLaunchesReader(
  optionsOrGetDb?: ServerLaunchesReaderOptions | (() => ReturnType<typeof getAdminFirestore>),
): ServerLaunchesReader {
  const options: ServerLaunchesReaderOptions =
    typeof optionsOrGetDb === 'function' ? { getDb: optionsOrGetDb } : (optionsOrGetDb ?? {});

  return createCachedServerCollectionReader<Lancamento>({
    collection: LAUNCHES_COLLECTION,
    normalize: normalizeLancamento,
    fallbackToCollectionScan: true,
    cacheStore: launchesCacheStore,
    ttlMs: options.ttlMs ?? DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS,
    staleWhileRevalidateMs:
      options.staleWhileRevalidateMs ?? DEFAULT_SERVER_LAUNCHES_STALE_WHILE_REVALIDATE_MS,
    negativeTtlMs: options.negativeTtlMs,
    maxSlugEntries: options.maxSlugEntries,
    maxNegativeSlugEntries: options.maxNegativeSlugEntries,
    now: options.now,
    getDb: options.getDb,
  });
}
