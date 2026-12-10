export const DEFAULT_SITE_URL = 'https://meuterraco.com.br';

/**
 * Resolves the canonical site URL from server environment variables when available,
 * falling back to the official production domain. Safe for browser bundles.
 */
export function resolveSiteUrl(fallback: string = DEFAULT_SITE_URL): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const raw = env?.['NEXT_PUBLIC_SITE_URL'] ?? env?.['SITE_URL'] ?? fallback;
  return raw.replace(/\/+$/, '');
}

export const SITE_URL = resolveSiteUrl();

function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

/**
 * Resolves a relative path or absolute HTTP(S) URL against `baseUrl`.
 * Returns an empty string when `pathOrUrl` is blank.
 */
export function toAbsoluteUrl(pathOrUrl: string, baseUrl: string = SITE_URL): string {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedBase = stripTrailingSlashes(baseUrl);
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${normalizedBase}${normalizedPath}`;
}

/**
 * Builds a canonical URL for a route path against `baseUrl`.
 * The root path `'/'` resolves to `baseUrl` without a trailing slash.
 */
export function buildCanonicalUrl(path: string, baseUrl: string = SITE_URL): string {
  const normalizedBase = stripTrailingSlashes(baseUrl);
  const trimmed = path.trim();
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return normalizedPath === '/' ? normalizedBase : `${normalizedBase}${normalizedPath}`;
}

/**
 * Resolves the active browser origin when running on the client, falling back
 * to canonical SITE_URL during SSR or opaque origins.
 */
export function resolveShareOrigin(isBrowser: boolean, fallback: string = SITE_URL): string {
  if (
    isBrowser &&
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
  ) {
    return stripTrailingSlashes(window.location.origin);
  }
  return stripTrailingSlashes(fallback);
}

/**
 * Builds the shareable URL for a launch detail page.
 */
export function buildLaunchShareUrl(slug: string, isBrowser: boolean): string {
  const origin = resolveShareOrigin(isBrowser);
  return `${origin}/lancamentos/${encodeURIComponent(slug.trim())}`;
}
