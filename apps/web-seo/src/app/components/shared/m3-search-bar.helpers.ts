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

const PT_BR_COLLATOR = new Intl.Collator('pt-BR');

interface HighlightIndex {
  readonly chars: readonly string[];
  readonly normalized: string;
  readonly indexMap: readonly number[];
}

interface NormalizedNeighborhoodEntry {
  readonly normalizedName: string;
  highlightIndex?: HighlightIndex;
}

const normalizedNeighborhoodCache = new WeakMap<NeighborhoodCount, NormalizedNeighborhoodEntry>();

function buildHighlightIndex(text: string): HighlightIndex {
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

  return { chars, normalized, indexMap };
}

function splitHighlightFromIndex(
  text: string,
  index: HighlightIndex,
  normalizedQuery: string,
): HighlightSegments {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  const matchStart = index.normalized.indexOf(normalizedQuery);
  if (matchStart === -1) {
    return { prefix: text, match: '', suffix: '' };
  }

  const origStart = index.indexMap[matchStart];
  const origEndIndex = index.indexMap[matchStart + normalizedQuery.length - 1];
  if (origStart === undefined || origEndIndex === undefined) {
    return { prefix: text, match: '', suffix: '' };
  }
  const origEnd = origEndIndex + 1;

  return {
    prefix: index.chars.slice(0, origStart).join(''),
    match: index.chars.slice(origStart, origEnd).join(''),
    suffix: index.chars.slice(origEnd).join(''),
  };
}

function getNormalizedNeighborhoodEntry(entry: NeighborhoodCount): NormalizedNeighborhoodEntry {
  let cached = normalizedNeighborhoodCache.get(entry);
  if (!cached) {
    cached = { normalizedName: normalizeSearchText(entry.name) };
    normalizedNeighborhoodCache.set(entry, cached);
  }
  return cached;
}

export function splitHighlight(text: string, normalizedQuery: string): HighlightSegments {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  return splitHighlightFromIndex(text, buildHighlightIndex(text), normalizedQuery);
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
      const entry = { name, count: 1 };
      counts.set(key, entry);
      normalizedNeighborhoodCache.set(entry, { normalizedName: key });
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

  const matched: {
    entry: NeighborhoodCount;
    cached: NormalizedNeighborhoodEntry;
    starts: number;
  }[] = [];

  for (const entry of neighborhoods) {
    const cached = getNormalizedNeighborhoodEntry(entry);
    if (cached.normalizedName.includes(normalized)) {
      matched.push({
        entry,
        cached,
        starts: cached.normalizedName.startsWith(normalized) ? 0 : 1,
      });
    }
  }

  matched.sort((a, b) => {
    if (a.starts !== b.starts) return a.starts - b.starts;
    return PT_BR_COLLATOR.compare(a.entry.name, b.entry.name);
  });

  return matched.map(({ entry, cached }) => {
    cached.highlightIndex ??= buildHighlightIndex(entry.name);
    return {
      name: entry.name,
      count: entry.count,
      ...splitHighlightFromIndex(entry.name, cached.highlightIndex, normalized),
    };
  });
}
