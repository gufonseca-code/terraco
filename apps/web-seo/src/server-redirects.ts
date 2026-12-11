import type { RequestHandler } from 'express';
import type { IncomingHttpHeaders } from 'node:http';

export const DEFAULT_CANONICAL_ORIGIN = 'https://meuterraco.com.br';
export const DEFAULT_REDIRECT_CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

/**
 * Firebase Hosting default mirror hostnames that must permanently redirect
 * to the canonical domain in a single hop.
 */
export const MIRROR_REDIRECT_HOSTS: readonly string[] = [
  'terraco-a5ff7.web.app',
  'terraco-a5ff7.firebaseapp.com',
];

export const LOOPBACK_HOSTS: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  '::1',
]);

export interface CanonicalRedirectOptions {
  /**
   * Canonical origin without trailing slash (e.g. `https://meuterraco.com.br`).
   */
  canonicalOrigin?: string;
  /**
   * Additional hostnames (beyond `www.<canonicalHost>`) that should permanently
   * redirect to `canonicalOrigin`. Defaults to `MIRROR_REDIRECT_HOSTS`.
   */
  redirectHosts?: readonly string[];
  /**
   * `Cache-Control` header applied to HTTP 301 redirect responses so Cloud CDN
   * caches canonical redirects without hitting Cloud Run on every request.
   */
  cacheControl?: string;
}

export interface CanonicalRedirectRequest {
  method?: string;
  headers: IncomingHttpHeaders;
  originalUrl?: string;
  url?: string;
}

function parseHostname(rawHeader: string | readonly string[] | undefined): string {
  const rawValues = Array.isArray(rawHeader)
    ? rawHeader
    : typeof rawHeader === 'string'
      ? [rawHeader]
      : [];

  let rightmostEntry = '';
  for (let i = rawValues.length - 1; i >= 0; i--) {
    const value = rawValues[i];
    if (typeof value !== 'string') {
      continue;
    }
    const parts = value.split(',');
    for (let j = parts.length - 1; j >= 0; j--) {
      const candidate = parts[j]?.trim().toLowerCase() ?? '';
      if (candidate) {
        rightmostEntry = candidate;
        break;
      }
    }
    if (rightmostEntry) {
      break;
    }
  }

  if (!rightmostEntry) {
    return '';
  }

  if (rightmostEntry.startsWith('[')) {
    const closingBracket = rightmostEntry.indexOf(']');
    return closingBracket !== -1 ? rightmostEntry.slice(0, closingBracket + 1) : rightmostEntry;
  }

  const colonIndex = rightmostEntry.indexOf(':');
  return colonIndex !== -1 ? rightmostEntry.slice(0, colonIndex) : rightmostEntry;
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function isValidOriginFormPath(rawPath: string): boolean {
  return rawPath.startsWith('/') && !rawPath.includes('\\') && !hasControlCharacter(rawPath);
}

const STATIC_ASSET_PREFIXES = ['/images/', '/.well-known/'] as const;
const FILE_EXTENSION_PATTERN = /^[A-Za-z0-9]+$/;

function isStaticAssetPath(path: string): boolean {
  if (STATIC_ASSET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return true;
  }

  const lastSlashIndex = path.lastIndexOf('/');
  const lastSegment = lastSlashIndex === -1 ? path : path.slice(lastSlashIndex + 1);
  const dotIndex = lastSegment.lastIndexOf('.');
  return dotIndex > 0 && FILE_EXTENSION_PATTERN.test(lastSegment.slice(dotIndex + 1));
}

function lowercasePathPreservingPercentEncoding(path: string): string {
  return path.replace(/%[0-9A-Fa-f]{2}|[A-Z]+/g, (match) =>
    match.startsWith('%') ? match : match.toLowerCase(),
  );
}

/**
 * Extracts the effective client-facing hostname from `x-forwarded-host` (when set by
 * the Firebase App Hosting / Cloud Run reverse proxy) or falls back to `host`.
 */
export function extractEffectiveHostname(headers: IncomingHttpHeaders): string {
  return parseHostname(headers['x-forwarded-host']) || parseHostname(headers['host']);
}

/**
 * Returns `true` when `effectiveHost` is a non-empty hostname that is neither
 * the canonical production hostname nor a local loopback dev host.
 */
export function isNonCanonicalHost(effectiveHost: string, canonicalHost: string): boolean {
  const normalizedHost = effectiveHost.trim().toLowerCase();
  const normalizedCanonical = canonicalHost.trim().toLowerCase();
  if (!normalizedHost) {
    return false;
  }
  return normalizedHost !== normalizedCanonical && !LOOPBACK_HOSTS.has(normalizedHost);
}

/**
 * Resolves the canonical 301 redirect target for a request, or `null` when the
 * request is already canonical.
 *
 * Rules:
 * 1. `www.<canonicalHost>` and Firebase Hosting mirrors (`terraco-a5ff7.web.app`,
 *    `terraco-a5ff7.firebaseapp.com`) -> `<canonicalOrigin><normalizedPath><query>` (single-hop 301)
 * 2. Non-root paths ending with `/` -> `<normalizedPath><query>` (relative 301 so
 *    local development on `localhost`/`127.0.0.1` stays on the local origin)
 * 3. Non-asset page paths containing uppercase ASCII letters outside `%XX`
 *    percent-encoded sequences -> lowercased `<normalizedPath><query>` (single-hop 301)
 * 4. Root `/` is never redirected for trailing slashes, and static asset paths
 *    (file extensions, `/images/`, `/.well-known/`) preserve their original casing.
 */
export function resolveCanonicalRedirect(
  req: CanonicalRedirectRequest,
  options: CanonicalRedirectOptions = {},
): string | null {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return null;
  }

  const canonicalOrigin = (options.canonicalOrigin ?? DEFAULT_CANONICAL_ORIGIN).replace(/\/+$/, '');
  const canonicalUrl = new URL(canonicalOrigin);
  const canonicalHost = canonicalUrl.hostname.toLowerCase();
  const wwwHost = canonicalHost.startsWith('www.') ? canonicalHost : `www.${canonicalHost}`;
  const redirectHosts = options.redirectHosts ?? MIRROR_REDIRECT_HOSTS;

  const effectiveHost = extractEffectiveHostname(req.headers);
  const isRedirectHost =
    effectiveHost === wwwHost || redirectHosts.some((host) => host.toLowerCase() === effectiveHost);
  const needsHostRedirect = isRedirectHost && effectiveHost !== canonicalHost;

  const rawUrl = req.originalUrl || req.url || '/';
  const queryIndex = rawUrl.indexOf('?');
  const rawPath = (queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)) || '/';
  const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex);

  if (!isValidOriginFormPath(rawPath) || hasControlCharacter(query)) {
    return null;
  }

  const needsTrailingSlashRedirect = rawPath.length > 1 && rawPath.endsWith('/');
  const strippedPath = needsTrailingSlashRedirect ? rawPath.replace(/\/+$/, '') || '/' : rawPath;
  // Collapse leading slashes so relative redirect targets can never become protocol-relative URLs.
  const safePath = strippedPath.replace(/^\/+/, '/');
  const normalizedPath = isStaticAssetPath(safePath)
    ? safePath
    : lowercasePathPreservingPercentEncoding(safePath);
  const needsLowercaseRedirect = normalizedPath !== safePath;

  if (!needsHostRedirect && !needsTrailingSlashRedirect && !needsLowercaseRedirect) {
    return null;
  }

  const candidate = needsHostRedirect
    ? `${canonicalOrigin}${normalizedPath}${query}`
    : `${normalizedPath}${query}`;

  if (
    !needsHostRedirect &&
    (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\'))
  ) {
    return null;
  }

  try {
    const parsed = new URL(candidate, canonicalOrigin);
    if (parsed.origin !== canonicalUrl.origin) {
      return null;
    }
  } catch {
    return null;
  }

  return candidate;
}

/**
 * Express middleware that permanently redirects (HTTP 301) non-canonical `www.` hostnames
 * and non-root trailing-slash paths in a single hop.
 */
export function createCanonicalRedirectMiddleware(
  options: CanonicalRedirectOptions = {},
): RequestHandler {
  const cacheControl = options.cacheControl ?? DEFAULT_REDIRECT_CACHE_CONTROL;
  return (req, res, next) => {
    const redirectTarget = resolveCanonicalRedirect(req, options);
    if (redirectTarget) {
      if (cacheControl) {
        res.setHeader('Cache-Control', cacheControl);
      }
      res
        .status(301)
        .setHeader('Location', redirectTarget)
        .type('text/plain; charset=utf-8')
        .send(`Moved Permanently. Redirecting to ${redirectTarget}\n`);
      return;
    }
    next();
  };
}

const LEGACY_COMPARISON_PARAM = 'comparar';
const MAX_LEGACY_COMPARISON_SLUGS = 6;

/**
 * Resolves the HTTP 302 redirect target for legacy `/lancamentos?comparar=<slugs>`
 * comparison links, or `null` when the request is not a legacy comparison URL.
 */
export function resolveLegacyComparisonRedirect(req: CanonicalRedirectRequest): string | null {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return null;
  }

  const rawUrl = req.originalUrl || req.url || '/';
  const queryIndex = rawUrl.indexOf('?');
  if (queryIndex === -1) {
    return null;
  }

  const rawPath = rawUrl.slice(0, queryIndex) || '/';
  const rawQuery = rawUrl.slice(queryIndex + 1);
  if (!isValidOriginFormPath(rawPath) || hasControlCharacter(rawQuery)) {
    return null;
  }

  const normalizedPath = rawPath.replace(/^\/+/, '/').replace(/\/+$/, '') || '/';
  if (normalizedPath !== '/lancamentos') {
    return null;
  }

  const params = new URLSearchParams(rawQuery);
  const rawComparar = params.get(LEGACY_COMPARISON_PARAM);
  if (!rawComparar) {
    return null;
  }

  const seen = new Set<string>();
  const slugs: string[] = [];
  for (const part of rawComparar.split(',')) {
    const slug = part.trim();
    if (!slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    slugs.push(slug);
    if (slugs.length >= MAX_LEGACY_COMPARISON_SLUGS) {
      break;
    }
  }

  if (slugs.length === 0) {
    return null;
  }

  const encodedSlugs = slugs.map((slug) => encodeURIComponent(slug)).join(',');
  const extraParams = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (key !== LEGACY_COMPARISON_PARAM) {
      extraParams.append(key, value);
    }
  }
  const extraQuery = extraParams.toString();
  return extraQuery
    ? `/comparar?${LEGACY_COMPARISON_PARAM}=${encodedSlugs}&${extraQuery}`
    : `/comparar?${LEGACY_COMPARISON_PARAM}=${encodedSlugs}`;
}

/**
 * Express middleware that redirects legacy `GET`/`HEAD` `/lancamentos?comparar=<slugs>`
 * requests to the dedicated SSR `/comparar?comparar=<slugs>` route with HTTP 302.
 */
export function createLegacyComparisonRedirectMiddleware(): RequestHandler {
  return (req, res, next) => {
    const redirectTarget = resolveLegacyComparisonRedirect(req);
    if (redirectTarget) {
      res.redirect(302, redirectTarget);
      return;
    }
    next();
  };
}
