import { normalizeSlug } from './firestore.utils';
import { type Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { createServerCollectionReader, getAdminFirestore } from './server-admin-firestore';

const LAUNCHES_COLLECTION = 'launches';
export const DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS = 300_000;
export const MAX_SLUG_CACHE_ENTRIES = 200;

export interface ServerLaunchesReaderOptions {
  ttlMs?: number;
  now?: () => number;
  getDb?: () => ReturnType<typeof getAdminFirestore>;
}

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

let listCache: CachedEntry<Lancamento[]> | null = null;
let listInFlight: Promise<Lancamento[]> | null = null;
const slugCache = new Map<string, CachedEntry<Lancamento | undefined>>();
const slugInFlight = new Map<string, Promise<Lancamento | undefined>>();
let cacheGeneration = 0;

function setSlugCacheEntry(slug: string, value: Lancamento | undefined, expiresAt: number): void {
  if (slugCache.has(slug)) {
    slugCache.delete(slug);
  } else if (slugCache.size >= MAX_SLUG_CACHE_ENTRIES) {
    const oldestKey = slugCache.keys().next().value;
    if (oldestKey !== undefined) {
      slugCache.delete(oldestKey);
    }
  }
  slugCache.set(slug, { value, expiresAt });
}

export function clearServerLaunchesCache(): void {
  cacheGeneration += 1;
  listCache = null;
  listInFlight = null;
  slugCache.clear();
  slugInFlight.clear();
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
  const ttlMs = options.ttlMs ?? DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const baseReader = createServerCollectionReader<Lancamento>({
    collection: LAUNCHES_COLLECTION,
    normalize: normalizeLancamento,
    fallbackToCollectionScan: true,
    getDb: options.getDb ?? getAdminFirestore,
  });

  return {
    async loadList(): Promise<Lancamento[]> {
      const currentTime = now();
      if (ttlMs > 0 && listCache && listCache.expiresAt > currentTime) {
        return [...listCache.value];
      }

      if (listInFlight) {
        return listInFlight.then((items) => [...items]);
      }

      const generation = cacheGeneration;
      const request = baseReader
        .loadList()
        .then((items) => {
          if (ttlMs > 0 && cacheGeneration === generation) {
            const expiresAt = now() + ttlMs;
            listCache = { value: [...items], expiresAt };
            for (const item of items) {
              setSlugCacheEntry(item.slug, item, expiresAt);
            }
          }
          return items;
        })
        .finally(() => {
          if (listInFlight === request) {
            listInFlight = null;
          }
        });

      listInFlight = request;
      return request.then((items) => [...items]);
    },

    async loadBySlug(slug: string): Promise<Lancamento | undefined> {
      const normalized = normalizeSlug(slug);
      if (!normalized) {
        return undefined;
      }

      const currentTime = now();
      if (ttlMs > 0 && listCache && listCache.expiresAt > currentTime) {
        const fromList = listCache.value.find((item) => item.slug === normalized);
        if (fromList) {
          return fromList;
        }
      }

      if (ttlMs > 0) {
        const cached = slugCache.get(normalized);
        if (cached) {
          if (cached.expiresAt > currentTime) {
            return cached.value;
          }
          slugCache.delete(normalized);
        }
      }

      const existingInFlight = slugInFlight.get(normalized);
      if (existingInFlight) {
        return existingInFlight;
      }

      const generation = cacheGeneration;
      const request = baseReader
        .loadBySlug(normalized)
        .then((item) => {
          if (ttlMs > 0 && cacheGeneration === generation) {
            setSlugCacheEntry(normalized, item, now() + ttlMs);
          }
          return item;
        })
        .finally(() => {
          if (slugInFlight.get(normalized) === request) {
            slugInFlight.delete(normalized);
          }
        });

      slugInFlight.set(normalized, request);
      return request;
    },
  };
}
