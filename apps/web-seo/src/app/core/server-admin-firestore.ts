import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { ServerCatalogReader } from './catalog-store';
import { isValidSlug } from './firestore.utils';
import { resolveFirebaseEnvConfig } from './site.config';

const ADMIN_APP_NAME = 'terraco-ssr-admin';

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
  normalizeSlug?: (slug: string) => string;
  /**
   * When true (default), falls back to a full-collection scan + in-memory
   * filter/sort if the composite-indexed query rejects (e.g. while an index is
   * still building). When false, indexed query errors propagate to the caller.
   */
  fallbackToCollectionScan?: boolean;
}

/**
 * Factory for server-only Admin Firestore collection readers with consistent
 * slug validation, `published === true` enforcement, and optional index-fallback
 * collection scans.
 */
export function createServerCollectionReader<T extends { published?: boolean; order?: number }>(
  options: ServerCollectionReaderOptions<T>,
): ServerCatalogReader<T> {
  const getDb = options.getDb ?? getAdminFirestore;
  const fallbackToCollectionScan = options.fallbackToCollectionScan ?? true;

  return {
    async loadList(): Promise<T[]> {
      const db = getDb();
      const colRef = db.collection(options.collection);

      try {
        const snap = await colRef.where('published', '==', true).orderBy('order', 'asc').get();
        return snap.docs.map((docSnap) =>
          options.normalize(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch (error) {
        if (!fallbackToCollectionScan) {
          throw error;
        }
        const snap = await colRef.get();
        return snap.docs
          .map((docSnap) =>
            options.normalize(docSnap.id, docSnap.data() as Record<string, unknown>),
          )
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }
    },

    async loadBySlug(slug: string): Promise<T | undefined> {
      if (typeof slug !== 'string') {
        return undefined;
      }
      const normalized = options.normalizeSlug ? options.normalizeSlug(slug) : slug;
      if (!isValidSlug(normalized)) {
        return undefined;
      }

      const db = getDb();
      const snap = await db.collection(options.collection).doc(normalized).get();
      if (!snap.exists) {
        return undefined;
      }

      const raw = snap.data() as Record<string, unknown>;
      if (raw['published'] !== true) {
        return undefined;
      }

      return options.normalize(snap.id, raw);
    },
  };
}
