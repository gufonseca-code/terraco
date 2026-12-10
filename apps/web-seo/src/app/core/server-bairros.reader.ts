import { type BairroGuide } from './bairros.types';
import { type ServerBairrosReader, normalizeBairro } from './bairros.service';
import {
  DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS,
  MAX_SLUG_CACHE_ENTRIES,
  type ServerCollectionCacheOptions,
  createCachedServerCollectionReader,
  createServerCollectionCacheStore,
  getAdminFirestore,
} from './server-admin-firestore';

const BAIRROS_COLLECTION = 'bairros';
export const DEFAULT_SERVER_BAIRROS_CACHE_TTL_MS = DEFAULT_SERVER_COLLECTION_CACHE_TTL_MS;
export { MAX_SLUG_CACHE_ENTRIES };

export type ServerBairrosReaderOptions = ServerCollectionCacheOptions;

const bairrosCacheStore = createServerCollectionCacheStore<BairroGuide>();

export function clearServerBairrosCache(): void {
  bairrosCacheStore.clear();
}

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR, prerendering,
 * and sitemap generation, allowing `firestore.googleapis.com` to remain
 * `ENFORCED` for browser clients.
 */
export function createServerBairrosReader(
  optionsOrGetDb?: ServerBairrosReaderOptions | (() => ReturnType<typeof getAdminFirestore>),
): ServerBairrosReader {
  const options: ServerBairrosReaderOptions =
    typeof optionsOrGetDb === 'function' ? { getDb: optionsOrGetDb } : (optionsOrGetDb ?? {});

  return createCachedServerCollectionReader<BairroGuide>({
    collection: BAIRROS_COLLECTION,
    normalize: normalizeBairro,
    fallbackToCollectionScan: true,
    cacheStore: bairrosCacheStore,
    ttlMs: options.ttlMs ?? DEFAULT_SERVER_BAIRROS_CACHE_TTL_MS,
    now: options.now,
    getDb: options.getDb,
  });
}
