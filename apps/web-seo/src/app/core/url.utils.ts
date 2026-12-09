import { SITE_URL } from './site.config';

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
