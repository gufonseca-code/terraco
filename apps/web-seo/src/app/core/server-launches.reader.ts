import { isValidSlug } from './firestore.utils';
import { type Lancamento } from './lancamentos.helpers';
import { ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { getAdminFirestore } from './server-admin-firestore';

const LAUNCHES_COLLECTION = 'launches';

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR & prerendering,
 * allowing `firestore.googleapis.com` to remain `ENFORCED` for browser clients.
 */
export function createServerLaunchesReader(): ServerLaunchesReader {
  return {
    async loadList(): Promise<Lancamento[]> {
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
          .map((docSnap) =>
            normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>),
          )
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }
    },

    async loadBySlug(slug: string): Promise<Lancamento | undefined> {
      if (!isValidSlug(slug)) {
        return undefined;
      }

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
    },
  };
}
