import { type BairroGuide } from './bairros.types';
import { type ServerBairrosReader, normalizeBairro } from './bairros.service';
import { isValidSlug } from './firestore.utils';
import { getAdminFirestore } from './server-admin-firestore';

const BAIRROS_COLLECTION = 'bairros';

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR, prerendering,
 * and sitemap generation, allowing `firestore.googleapis.com` to remain
 * `ENFORCED` for browser clients.
 */
export function createServerBairrosReader(
  getDb: () => ReturnType<typeof getAdminFirestore> = getAdminFirestore,
): ServerBairrosReader {
  return {
    async loadList(): Promise<BairroGuide[]> {
      const db = getDb();
      const snap = await db
        .collection(BAIRROS_COLLECTION)
        .where('published', '==', true)
        .orderBy('order', 'asc')
        .get();

      return snap.docs.map((docSnap) =>
        normalizeBairro(docSnap.id, docSnap.data() as Record<string, unknown>),
      );
    },

    async loadBySlug(slug: string): Promise<BairroGuide | undefined> {
      if (typeof slug !== 'string') {
        return undefined;
      }
      const normalized = slug.toLowerCase();
      if (!isValidSlug(normalized)) {
        return undefined;
      }

      const db = getDb();
      const snap = await db.collection(BAIRROS_COLLECTION).doc(normalized).get();
      if (!snap.exists) {
        return undefined;
      }

      const raw = snap.data() as Record<string, unknown>;
      if (raw['published'] !== true) {
        return undefined;
      }

      return normalizeBairro(snap.id, raw);
    },
  };
}
