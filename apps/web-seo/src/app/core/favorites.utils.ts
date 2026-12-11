export const STORAGE_KEY = 'terraco:favoritos';
export const FAVORITES_EVENT = 'terraco-favorites-change';
export const COMPARISON_QUERY_PARAM = 'comparar';
export const MAX_COMPARISON_SLUGS = 6;

export function parseComparisonParam(
  raw: string | null | undefined,
  maxItems: number = MAX_COMPARISON_SLUGS,
): string[] {
  if (!raw) {
    return [];
  }

  const limit = Math.max(0, maxItems);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const slug = part.trim();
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
