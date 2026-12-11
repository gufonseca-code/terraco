import type { RequestHandler } from 'express';

export const CATALOG_ROUTE_PATH = '/lancamentos';
export const ALLOWED_CATALOG_QUERY_KEYS = [
  'q',
  'bairro',
  'tipologia',
  'objetivo',
  'precoMax',
  'metragemMin',
  'vagas',
  'entrega',
  'ordenar',
  'visao',
] as const;
export const MAX_CATALOG_QUERY_VALUE_LENGTH = 80;
export const MAX_CATALOG_RAW_QUERY_LENGTH = 512;

export const SSR_CATALOG_SEARCH_CACHE_CONTROL =
  'public, max-age=0, s-maxage=60, stale-while-revalidate=30';
export const SSR_CATALOG_NO_STORE_CACHE_CONTROL = 'private, no-store';

export interface CatalogQueryNormalizationResult {
  readonly isCatalogRoute: boolean;
  readonly normalizedUrl: string;
  readonly hasAllowedFilters: boolean;
  readonly hasFreeTextQuery: boolean;
  readonly isOversized: boolean;
}

function sanitizeQueryValue(raw: string): string {
  let stripped = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      stripped += ' ';
    } else {
      stripped += raw[i];
    }
  }
  return stripped.trim().replace(/\s+/g, ' ');
}

/**
 * Normalizes `/lancamentos` request URLs ahead of Angular SSR so only allowed
 * catalog filter parameters (`q`, `bairro`, `tipologia`, `objetivo`, `precoMax`,
 * `metragemMin`, `vagas`, `entrega`, `ordenar`, `visao`) affect server-rendered
 * output. Unknown/tracking parameters are stripped for SSR, whitespace is
 * trimmed/collapsed, and overly long values are capped.
 */
export function normalizeCatalogRequestUrl(rawUrl: string): CatalogQueryNormalizationResult {
  const safeUrl = rawUrl || '/';
  const queryIndex = safeUrl.indexOf('?');
  const path = (queryIndex === -1 ? safeUrl : safeUrl.slice(0, queryIndex)) || '/';

  if (path !== CATALOG_ROUTE_PATH) {
    return {
      isCatalogRoute: false,
      normalizedUrl: safeUrl,
      hasAllowedFilters: false,
      hasFreeTextQuery: false,
      isOversized: false,
    };
  }

  const rawQuery = queryIndex === -1 ? '' : safeUrl.slice(queryIndex + 1);
  if (!rawQuery) {
    return {
      isCatalogRoute: true,
      normalizedUrl: CATALOG_ROUTE_PATH,
      hasAllowedFilters: false,
      hasFreeTextQuery: false,
      isOversized: false,
    };
  }

  let isOversized = rawQuery.length > MAX_CATALOG_RAW_QUERY_LENGTH;
  const parsed = new URLSearchParams(rawQuery);
  const normalized = new URLSearchParams();

  for (const key of ALLOWED_CATALOG_QUERY_KEYS) {
    const values = parsed.getAll(key);
    let chosen = '';

    for (const rawValue of values) {
      const cleaned = sanitizeQueryValue(rawValue);
      if (cleaned.length > 0) {
        chosen = cleaned;
        break;
      }
    }

    if (!chosen) {
      continue;
    }

    if (chosen.length > MAX_CATALOG_QUERY_VALUE_LENGTH) {
      isOversized = true;
      chosen = chosen.slice(0, MAX_CATALOG_QUERY_VALUE_LENGTH).trim();
    }

    if (chosen.length > 0) {
      normalized.set(key, chosen);
    }
  }

  const normalizedQuery = normalized.toString();
  const normalizedUrl = normalizedQuery
    ? `${CATALOG_ROUTE_PATH}?${normalizedQuery}`
    : CATALOG_ROUTE_PATH;

  return {
    isCatalogRoute: true,
    normalizedUrl,
    hasAllowedFilters: normalized.size > 0,
    hasFreeTextQuery: normalized.has('q'),
    isOversized,
  };
}

/**
 * Resolves the Cache-Control header for a 2xx `/lancamentos` SSR response.
 * - Oversized queries receive `private, no-store` to protect Cloud CDN / Cloud Run.
 * - Bounded free-text `q` queries receive a shorter CDN TTL (`s-maxage=60`).
 * - Unfiltered and structured-filter queries (`bairro`, `tipologia`, `objetivo`,
 *   `precoMax`, `metragemMin`, `vagas`, `entrega`, `ordenar`, `visao`) reuse
 *   `defaultCacheControl` (`s-maxage=300, stale-while-revalidate=60`).
 */
export function resolveCatalogCacheControl(
  result: CatalogQueryNormalizationResult,
  defaultCacheControl: string,
): string {
  if (!result.isCatalogRoute) {
    return defaultCacheControl;
  }
  if (result.isOversized) {
    return SSR_CATALOG_NO_STORE_CACHE_CONTROL;
  }
  if (result.hasFreeTextQuery) {
    return SSR_CATALOG_SEARCH_CACHE_CONTROL;
  }
  return defaultCacheControl;
}

/**
 * Express middleware that normalizes `/lancamentos` query strings before
 * `AngularNodeAppEngine.handle(req)` and records the resolved Cache-Control
 * header on `res.locals['catalogCacheControl']`.
 */
export function createCatalogQueryNormalizationMiddleware(
  defaultCacheControl: string,
): RequestHandler {
  return (req, res, next) => {
    const method = (req.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      next();
      return;
    }

    const rawUrl = req.originalUrl || req.url || '/';
    const result = normalizeCatalogRequestUrl(rawUrl);

    if (result.isCatalogRoute) {
      req.url = result.normalizedUrl;
      req.originalUrl = result.normalizedUrl;
      res.locals['catalogCacheControl'] = resolveCatalogCacheControl(result, defaultCacheControl);
    }

    next();
  };
}
