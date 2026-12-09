import { type BairroGuide } from './bairros.types';
import { type ServerBairrosReader, normalizeBairro } from './bairros.service';
import { createServerCollectionReader, getAdminFirestore } from './server-admin-firestore';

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
  return createServerCollectionReader<BairroGuide>({
    collection: BAIRROS_COLLECTION,
    normalize: normalizeBairro,
    normalizeSlug: (slug) => slug.toLowerCase(),
    fallbackToCollectionScan: false,
    getDb,
  });
}
