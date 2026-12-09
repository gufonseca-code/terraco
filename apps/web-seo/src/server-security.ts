import { PRODUCTION_HOSTNAMES } from './production-hostnames';

/**
 * Explicit hostnames owned by Terraço. Kept aligned with
 * `projects.web-seo.architect.build.options.security.allowedHosts` in `angular.json`.
 */
export const BASE_ALLOWED_HOSTS: readonly string[] = [
  ...PRODUCTION_HOSTNAMES,
  '*.meuterraco.com.br',
  'terraco-a5ff7.web.app',
  'terraco-a5ff7.firebaseapp.com',
];

export const DEV_ALLOWED_HOSTS: readonly string[] = ['localhost', '127.0.0.1'];

/**
 * Only trust forwarding headers overwritten by the Firebase App Hosting / Cloud Run reverse proxy.
 */
export const TRUSTED_PROXY_HEADERS: readonly string[] = ['x-forwarded-host', 'x-forwarded-proto'];

export function resolveAllowedHosts(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const hosts = new Set<string>(BASE_ALLOWED_HOSTS);

  if (env['NODE_ENV'] !== 'production') {
    for (const host of DEV_ALLOWED_HOSTS) {
      hosts.add(host);
    }
  }

  const extraHosts = env['ALLOWED_HOSTS'];
  if (extraHosts) {
    for (const entry of extraHosts.split(',')) {
      const normalized = entry.trim().toLowerCase();
      if (normalized) {
        hosts.add(normalized);
      }
    }
  }

  return [...hosts];
}

export const BASE_CSP_CONNECT_SRC: readonly string[] = [
  "'self'",
  'https://firestore.googleapis.com',
  'https://firebasestorage.googleapis.com',
  'https://firebaseinstallations.googleapis.com',
  'https://firebaseappcheck.googleapis.com',
  'https://www.google-analytics.com',
  'https://www.googletagmanager.com',
  'https://www.facebook.com',
  'https://www.google.com',
];

const LOOPBACK_HOST_PORT_PATTERN = /^(?:127\.0\.0\.1|localhost):(\d{1,5})$/;

export function resolveCspConnectSrc(
  env: Record<string, string | undefined> = process.env,
): string {
  const sources = [...BASE_CSP_CONNECT_SRC];

  if (env['NODE_ENV'] !== 'production') {
    const useEmulatorsRaw = env['NG_APP_FIREBASE_USE_EMULATORS'];
    const rawHost = (
      env['FIRESTORE_EMULATOR_HOST'] ??
      env['NG_APP_FIRESTORE_EMULATOR_HOST'] ??
      (useEmulatorsRaw === 'true' || useEmulatorsRaw === '1' ? '127.0.0.1:8080' : '')
    )
      .trim()
      .replace(/^https?:\/\//i, '');
    const match = LOOPBACK_HOST_PORT_PATTERN.exec(rawHost);
    const portCapture = match?.[1];
    if (portCapture) {
      const port = Number.parseInt(portCapture, 10);
      if (port >= 1 && port <= 65535) {
        sources.push(`http://${rawHost}`);
      }
    }
  }

  return `connect-src ${sources.join(' ')}`;
}
