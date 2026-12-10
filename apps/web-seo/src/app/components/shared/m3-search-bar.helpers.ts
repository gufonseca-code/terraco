import { normalizeSearchText } from '../../core';

export interface NeighborhoodCount {
  readonly name: string;
  readonly count: number;
}

export interface HighlightSegments {
  readonly prefix: string;
  readonly match: string;
  readonly suffix: string;
}

export interface NeighborhoodSuggestion extends HighlightSegments {
  readonly name: string;
  readonly count: number;
}

export function splitHighlight(text: string, normalizedQuery: string): HighlightSegments {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  const chars = Array.from(text);
  let normalized = '';
  const indexMap: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char === undefined) continue;
    const stripped = normalizeSearchText(char);
    for (const ch of stripped) {
      normalized += ch;
      indexMap.push(i);
    }
  }

  const matchStart = normalized.indexOf(normalizedQuery);
  if (matchStart === -1) {
    return { prefix: text, match: '', suffix: '' };
  }

  const origStart = indexMap[matchStart];
  const origEndIndex = indexMap[matchStart + normalizedQuery.length - 1];
  if (origStart === undefined || origEndIndex === undefined) {
    return { prefix: text, match: '', suffix: '' };
  }
  const origEnd = origEndIndex + 1;

  return {
    prefix: chars.slice(0, origStart).join(''),
    match: chars.slice(origStart, origEnd).join(''),
    suffix: chars.slice(origEnd).join(''),
  };
}

export function aggregateNeighborhoods(
  launches: readonly { readonly bairro: string }[],
): readonly NeighborhoodCount[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const launch of launches) {
    const name = launch.bairro.trim();
    if (!name) continue;
    const key = normalizeSearchText(name);
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { name, count: 1 });
    }
  }
  return Array.from(counts.values());
}

export function filterAndSortNeighborhoods(
  neighborhoods: readonly NeighborhoodCount[],
  rawQuery: string,
): readonly NeighborhoodSuggestion[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) {
    return [];
  }

  return neighborhoods
    .filter((entry) => normalizeSearchText(entry.name).includes(normalized))
    .sort((a, b) => {
      const aStarts = normalizeSearchText(a.name).startsWith(normalized) ? 0 : 1;
      const bStarts = normalizeSearchText(b.name).startsWith(normalized) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name, 'pt-BR');
    })
    .map((entry) => ({
      name: entry.name,
      count: entry.count,
      ...splitHighlight(entry.name, normalized),
    }));
}
