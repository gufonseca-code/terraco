/**
 * Explicit hostnames owned by Terraço. Kept aligned with
 * `projects.web-seo.architect.build.options.security.allowedHosts` in `angular.json`.
 */
export const BASE_ALLOWED_HOSTS: readonly string[] = [
  'meuterraco.com.br',
  'www.meuterraco.com.br',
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
