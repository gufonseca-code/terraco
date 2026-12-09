import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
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
