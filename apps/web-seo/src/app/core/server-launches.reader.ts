import { type Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { createServerCollectionReader, getAdminFirestore } from './server-admin-firestore';

const LAUNCHES_COLLECTION = 'launches';

/**
 * Server-only Firestore reader powered by `firebase-admin`.
 * Trusted server credentials bypass App Check safely during SSR & prerendering,
 * allowing `firestore.googleapis.com` to remain `ENFORCED` for browser clients.
 */
export function createServerLaunchesReader(
  getDb: () => ReturnType<typeof getAdminFirestore> = getAdminFirestore,
): ServerLaunchesReader {
  return createServerCollectionReader<Lancamento>({
    collection: LAUNCHES_COLLECTION,
    normalize: normalizeLancamento,
    fallbackToCollectionScan: true,
    getDb,
  });
}
