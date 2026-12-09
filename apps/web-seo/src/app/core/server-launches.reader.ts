import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { isValidSlug } from './firestore.utils';
import { type Lancamento } from './lancamentos.helpers';
import { ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { resolveFirebaseEnvConfig } from './site.config';

const LAUNCHES_COLLECTION = 'launches';
const ADMIN_APP_NAME = 'terraco-ssr-admin';

export const DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS = 300_000;
export const MAX_SLUG_CACHE_ENTRIES = 200;

export interface ServerLaunchesReaderOptions {
  ttlMs?: number;
  now?: () => number;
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

function getAdminFirestore() {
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

async function fetchListFromFirestore(): Promise<Lancamento[]> {
  const db = getAdminFirestore();
  const colRef = db.collection(LAUNCHES_COLLECTION);

  try {
    const snap = await colRef.where('published', '==', true).orderBy('order', 'asc').get();
    return snap.docs.map((docSnap) =>
      normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>),
    );
  } catch {
    const snap = await colRef.get();
    return snap.docs
      .map((docSnap) => normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>))
      .filter((item) => item.published !== false)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }
}

async function fetchBySlugFromFirestore(slug: string): Promise<Lancamento | undefined> {
  const db = getAdminFirestore();
  const snap = await db.collection(LAUNCHES_COLLECTION).doc(slug).get();
  if (!snap.exists) {
    return undefined;
  }

  const raw = snap.data() as Record<string, unknown>;
  if (raw['published'] !== true) {
    return undefined;
  }

  return normalizeLancamento(snap.id, raw);
}

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR & prerendering,
 * allowing `firestore.googleapis.com` to remain `ENFORCED` for browser clients.
 */
export function createServerLaunchesReader(
  options?: ServerLaunchesReaderOptions,
): ServerLaunchesReader {
  const ttlMs = options?.ttlMs ?? DEFAULT_SERVER_LAUNCHES_CACHE_TTL_MS;
  const now = options?.now ?? Date.now;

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
      const request = fetchListFromFirestore()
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
      if (!isValidSlug(slug)) {
        return undefined;
      }

      const currentTime = now();
      if (ttlMs > 0 && listCache && listCache.expiresAt > currentTime) {
        const fromList = listCache.value.find((item) => item.slug === slug);
        if (fromList) {
          return fromList;
        }
      }

      if (ttlMs > 0) {
        const cached = slugCache.get(slug);
        if (cached) {
          if (cached.expiresAt > currentTime) {
            return cached.value;
          }
          slugCache.delete(slug);
        }
      }

      const existingInFlight = slugInFlight.get(slug);
      if (existingInFlight) {
        return existingInFlight;
      }

      const generation = cacheGeneration;
      const request = fetchBySlugFromFirestore(slug)
        .then((item) => {
          if (ttlMs > 0 && cacheGeneration === generation) {
            setSlugCacheEntry(slug, item, now() + ttlMs);
          }
          return item;
        })
        .finally(() => {
          if (slugInFlight.get(slug) === request) {
            slugInFlight.delete(slug);
          }
        });

      slugInFlight.set(slug, request);
      return request;
    },
  };
}
