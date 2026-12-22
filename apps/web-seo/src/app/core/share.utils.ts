import { SITE_URL } from './site.config';

export const MAX_COMPARISON_SLUGS = 4;

export const SHARE_UTM_SOURCE = 'shared';
export const SHARE_UTM_MEDIUM = 'copy_share';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface SharePayload {
  readonly title: string;
  readonly url: string;
  readonly text?: string;
}

function resolveBaseOrigin(origin?: string): string {
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, '');
  }
  return SITE_URL.replace(/\/+$/, '');
}

/**
 * Parses a comma-separated `imoveis` query parameter into unique, valid catalog
 * slugs while preserving order and capping the result count.
 */
export function parseComparisonSlugs(
  rawParam: string | null | undefined,
  validSlugs: ReadonlySet<string>,
  maxCount: number = MAX_COMPARISON_SLUGS,
): string[] {
  if (!rawParam) {
    return [];
  }

  const result: string[] = [];
  const seen = new Set<string>();

  for (const part of rawParam.split(',')) {
    const normalized = part.trim().toLowerCase();
    if (!normalized || seen.has(normalized) || !validSlugs.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= maxCount) {
      break;
    }
  }

  return result;
}

/**
 * Builds a shareable URL for a single launch with copy-share UTM attribution.
 */
export function buildLaunchShareUrl(slug: string, origin?: string): string {
  const base = resolveBaseOrigin(origin);
  const url = new URL(`/lancamentos/${encodeURIComponent(slug.trim())}`, `${base}/`);
  url.searchParams.set('utm_source', SHARE_UTM_SOURCE);
  url.searchParams.set('utm_medium', SHARE_UTM_MEDIUM);
  return url.toString();
}

/**
 * Builds a stateless shareable URL for the `/comparar` route with selected slugs.
 */
export function buildComparisonShareUrl(slugs: readonly string[], origin?: string): string {
  const base = resolveBaseOrigin(origin);
  const url = new URL('/comparar', `${base}/`);

  const uniqueSlugs: string[] = [];
  const seen = new Set<string>();
  for (const slug of slugs) {
    const normalized = slug.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    uniqueSlugs.push(normalized);
    if (uniqueSlugs.length >= MAX_COMPARISON_SLUGS) {
      break;
    }
  }

  if (uniqueSlugs.length > 0) {
    url.searchParams.set('imoveis', uniqueSlugs.join(','));
  }
  url.searchParams.set('utm_source', SHARE_UTM_SOURCE);
  url.searchParams.set('utm_medium', SHARE_UTM_MEDIUM);
  return url.toString();
}

function copyViaTextareaFallback(text: string, doc: Document): boolean {
  const body = doc.body;
  if (!body || typeof doc.execCommand !== 'function') {
    return false;
  }

  const textarea = doc.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  textarea.style.left = '-9999px';
  body.appendChild(textarea);

  try {
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

/**
 * Shares a URL using the Web Share API when available, falling back to the
 * Clipboard API (or a textarea copy fallback) on desktop browsers.
 */
export async function shareOrCopyUrl(
  payload: SharePayload,
  env?: { readonly navigator?: Navigator; readonly document?: Document },
): Promise<ShareOutcome> {
  const nav = env?.navigator ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const doc = env?.document ?? (typeof document !== 'undefined' ? document : undefined);

  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({
        title: payload.title,
        text: payload.text || undefined,
        url: payload.url,
      });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
      if (
        error &&
        typeof error === 'object' &&
        'name' in error &&
        (error as { name?: unknown }).name === 'AbortError'
      ) {
        return 'cancelled';
      }
      // Fall through to clipboard copy if native share failed unexpectedly
    }
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(payload.url);
      return 'copied';
    } catch {
      // Fall through to textarea fallback
    }
  }

  if (doc && copyViaTextareaFallback(payload.url, doc)) {
    return 'copied';
  }

  return 'failed';
}
