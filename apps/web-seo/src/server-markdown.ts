export type MarkdownRouteKind =
  'home' | 'lancamentos' | 'bairros' | 'comparar' | 'privacidade' | 'termos' | 'launch' | 'bairro';

export interface ParsedMarkdownRoute {
  readonly kind: MarkdownRouteKind;
  readonly slug?: string;
  readonly explicitMd: boolean;
}

const STATIC_ROUTE_KINDS: Readonly<Record<string, MarkdownRouteKind>> = {
  lancamentos: 'lancamentos',
  bairros: 'bairros',
  comparar: 'comparar',
  privacidade: 'privacidade',
  termos: 'termos',
};

export const MAX_MARKDOWN_COMPARISON_SLUGS = 6;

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
 * `text/markdown` with a positive quality weight greater than or equal to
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

  return markdownQ > 0 && markdownQ >= htmlQ;
}

/**
 * Parses all public HTML routes (`/`, `/lancamentos`, `/bairros`, `/comparar`,
 * `/privacidade`, `/termos`, `/lancamentos/:slug`, `/bairros/:slug`) and their
 * explicit `.md` counterparts (`/index.md` and `<path>.md`) into a normalized
 * route descriptor.
 */
export function parseMarkdownNegotiableRoute(pathname: string): ParsedMarkdownRoute | null {
  if (pathname === '/') {
    return { kind: 'home', explicitMd: false };
  }

  const normalizedLower = pathname.toLowerCase();
  if (normalizedLower === '/index.md') {
    return { kind: 'home', explicitMd: true };
  }

  const singleSegmentMatch = /^\/([^/]+?)(?:\/)?$/.exec(pathname);
  if (singleSegmentMatch?.[1]) {
    const rawSegment = singleSegmentMatch[1];
    const hasTrailingSlash = pathname.endsWith('/');
    const lowerSegment = rawSegment.toLowerCase();
    const explicitMd = !hasTrailingSlash && lowerSegment.endsWith('.md');
    const key = explicitMd ? lowerSegment.slice(0, -3) : lowerSegment;
    const staticKind = STATIC_ROUTE_KINDS[key];
    if (staticKind) {
      return {
        kind: staticKind,
        explicitMd,
      };
    }
    return null;
  }

  const match = /^\/(lancamentos|bairros)\/([^/]+?)(?:\/)?$/i.exec(pathname);
  if (!match) {
    return null;
  }

  const section = match[1]?.toLowerCase();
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
 * Builds the explicit `.md` path for a parsed markdown route.
 */
export function buildMarkdownPath(route: ParsedMarkdownRoute): string {
  switch (route.kind) {
    case 'home':
      return '/index.md';
    case 'lancamentos':
      return '/lancamentos.md';
    case 'bairros':
      return '/bairros.md';
    case 'comparar':
      return '/comparar.md';
    case 'privacidade':
      return '/privacidade.md';
    case 'termos':
      return '/termos.md';
    case 'launch':
      return `/lancamentos/${encodeURIComponent(route.slug ?? '')}.md`;
    case 'bairro':
      return `/bairros/${encodeURIComponent(route.slug ?? '')}.md`;
  }
}

/**
 * Builds the canonical HTML path for a parsed markdown route.
 */
export function buildCanonicalPath(route: ParsedMarkdownRoute): string {
  switch (route.kind) {
    case 'home':
      return '/';
    case 'lancamentos':
      return '/lancamentos';
    case 'bairros':
      return '/bairros';
    case 'comparar':
      return '/comparar';
    case 'privacidade':
      return '/privacidade';
    case 'termos':
      return '/termos';
    case 'launch':
      return `/lancamentos/${encodeURIComponent(route.slug ?? '')}`;
    case 'bairro':
      return `/bairros/${encodeURIComponent(route.slug ?? '')}`;
  }
}

/**
 * Resolves the explicit `.md` alternate path for a canonical HTML pathname,
 * or `null` if the pathname is not a public markdown-supported HTML route.
 */
export function resolveMarkdownAlternatePath(pathname: string): string | null {
  const parsed = parseMarkdownNegotiableRoute(pathname);
  if (!parsed || parsed.explicitMd) {
    return null;
  }
  return buildMarkdownPath(parsed);
}

/**
 * Parses a comma-separated `comparar` query parameter into deduplicated,
 * lowercased launch slugs capped at `maxItems`.
 */
export function parseComparisonSlugs(
  raw: unknown,
  maxItems: number = MAX_MARKDOWN_COMPARISON_SLUGS,
): string[] {
  const rawValue = Array.isArray(raw)
    ? raw.filter((entry): entry is string => typeof entry === 'string').join(',')
    : typeof raw === 'string'
      ? raw
      : '';
  if (!rawValue.trim()) {
    return [];
  }

  const limit = Math.max(0, maxItems);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of rawValue.split(',')) {
    const slug = part.trim().toLowerCase();
    if (!slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    result.push(slug);
    if (result.length >= limit) {
      break;
    }
  }

  return result;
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
