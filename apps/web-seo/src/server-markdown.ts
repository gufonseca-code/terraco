export type MarkdownRouteKind = 'launch' | 'bairro';

export interface ParsedMarkdownRoute {
  readonly kind: MarkdownRouteKind;
  readonly slug: string;
  readonly explicitMd: boolean;
}

function parseQualityValue(params: readonly string[]): number {
  for (const param of params) {
    const [rawKey, rawVal] = param.split('=', 2);
    if (rawKey?.trim().toLowerCase() !== 'q') {
      continue;
    }
    if (rawVal === undefined) {
      return 0;
    }
    const parsed = Number.parseFloat(rawVal.trim());
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
      return 0;
    }
    return parsed;
  }
  return 1;
}

/**
 * Returns `true` when the HTTP `Accept` header explicitly requests
 * `text/markdown` with a positive quality weight strictly higher than
 * `text/html` (defaulting absent `text/html` to `0`).
 */
export function prefersMarkdownAccept(acceptHeader: string | string[] | undefined): boolean {
  if (!acceptHeader) {
    return false;
  }
  const raw = Array.isArray(acceptHeader) ? acceptHeader.join(',') : acceptHeader;
  if (!raw.trim()) {
    return false;
  }

  let markdownQ = -1;
  let htmlQ = 0;

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const [rawType, ...params] = trimmed.split(';');
    const mediaType = rawType?.trim().toLowerCase();
    if (!mediaType) {
      continue;
    }

    const q = parseQualityValue(params);
    if (mediaType === 'text/markdown') {
      if (q > markdownQ) {
        markdownQ = q;
      }
    } else if (mediaType === 'text/html') {
      if (q > htmlQ) {
        htmlQ = q;
      }
    }
  }

  return markdownQ > 0 && markdownQ > htmlQ;
}

/**
 * Parses `/lancamentos/:slug`, `/lancamentos/:slug.md`, `/bairros/:slug`, and
 * `/bairros/:slug.md` into a normalized route descriptor.
 */
export function parseMarkdownNegotiableRoute(pathname: string): ParsedMarkdownRoute | null {
  const match = /^\/(lancamentos|bairros)\/([^/]+?)(?:\/)?$/.exec(pathname);
  if (!match) {
    return null;
  }

  const section = match[1];
  const rawSegment = match[2];
  if (!section || !rawSegment) {
    return null;
  }

  const hasTrailingSlash = pathname.endsWith('/');
  const explicitMd = !hasTrailingSlash && rawSegment.toLowerCase().endsWith('.md');
  const rawSlug = explicitMd ? rawSegment.slice(0, -3) : rawSegment;

  let decodedSlug: string;
  try {
    decodedSlug = decodeURIComponent(rawSlug).trim().toLowerCase();
  } catch {
    return null;
  }

  if (!decodedSlug) {
    return null;
  }

  return {
    kind: section === 'lancamentos' ? 'launch' : 'bairro',
    slug: decodedSlug,
    explicitMd,
  };
}

/**
 * Returns `true` for routes that support `Accept: text/markdown` negotiation
 * and therefore must carry `Vary: Accept` on SSR HTML responses.
 */
export function isMarkdownNegotiablePath(pathname: string): boolean {
  const parsed = parseMarkdownNegotiableRoute(pathname);
  return parsed !== null && !parsed.explicitMd;
}

/**
 * Appends a token to a Fetch `Headers` `Vary` header without duplicating
 * existing tokens (case-insensitive) or clobbering `Accept-Encoding`.
 */
export function appendVaryHeader(headers: Headers, token: string): void {
  const existing = headers.get('vary');
  if (!existing) {
    headers.set('Vary', token);
    return;
  }
  const tokens = existing
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const normalizedToken = token.toLowerCase();
  if (tokens.some((entry) => entry.toLowerCase() === normalizedToken)) {
    return;
  }
  headers.set('Vary', [...tokens, token].join(', '));
}
