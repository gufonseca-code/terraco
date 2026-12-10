import { buildCanonicalTipologiaHaystack, normalizeSearchText } from '../../core';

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

export interface LaunchSearchEntry {
  readonly slug: string;
  readonly name: string;
  readonly bairro: string;
  readonly quartos: string;
  readonly tipologias?: string;
}

export interface LaunchSuggestion extends HighlightSegments {
  readonly slug: string;
  readonly name: string;
  readonly bairro: string;
  readonly quartos: string;
  readonly quartosHighlight?: HighlightSegments;
}

export type SearchSuggestionItem =
  | ({ readonly kind: 'neighborhood' } & NeighborhoodSuggestion)
  | ({ readonly kind: 'launch' } & LaunchSuggestion);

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

interface NormalizedLaunchEntry {
  readonly normalizedName: string;
  readonly normalizedBairro: string;
  readonly normalizedTypology: string;
  highlightIndex?: HighlightIndex;
  quartosHighlightIndex?: HighlightIndex;
}

const normalizedNeighborhoodCache = new WeakMap<NeighborhoodCount, NormalizedNeighborhoodEntry>();
const normalizedLaunchCache = new WeakMap<LaunchSearchEntry, NormalizedLaunchEntry>();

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

function buildPhraseHighlightIndex(text: string): HighlightIndex {
  const chars = Array.from(text);
  let normalized = '';
  const indexMap: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char === undefined) continue;
    const stripped = char
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const ch of stripped) {
      normalized += ch;
      indexMap.push(i);
    }
  }

  return { chars, normalized, indexMap };
}

function normalizeLaunchTypology(quartos: string, tipologias?: string): string {
  return buildCanonicalTipologiaHaystack(`${quartos} ${tipologias ?? ''}`);
}

function getNormalizedLaunchEntry(entry: LaunchSearchEntry): NormalizedLaunchEntry {
  let cached = normalizedLaunchCache.get(entry);
  if (!cached) {
    cached = {
      normalizedName: normalizeSearchText(entry.name),
      normalizedBairro: normalizeSearchText(entry.bairro),
      normalizedTypology: normalizeLaunchTypology(entry.quartos, entry.tipologias),
    };
    normalizedLaunchCache.set(entry, cached);
  }
  return cached;
}

export function extractLaunchSearchEntries(
  launches: readonly {
    readonly slug?: string;
    readonly nome?: string;
    readonly bairro?: string;
    readonly quartos?: string;
    readonly tipologias?: string;
  }[],
): readonly LaunchSearchEntry[] {
  const entries: LaunchSearchEntry[] = [];
  for (const launch of launches) {
    const name = launch.nome?.trim() ?? '';
    if (!name) continue;
    const bairro = launch.bairro?.trim() ?? '';
    const quartos = launch.quartos?.trim() ?? '';
    const tipologias = launch.tipologias?.trim() ?? '';
    const slug = launch.slug?.trim() ?? '';
    const entry: LaunchSearchEntry = { slug, name, bairro, quartos, tipologias };
    normalizedLaunchCache.set(entry, {
      normalizedName: normalizeSearchText(name),
      normalizedBairro: normalizeSearchText(bairro),
      normalizedTypology: normalizeLaunchTypology(quartos, tipologias),
    });
    entries.push(entry);
  }
  return entries;
}

export function filterAndSortLaunches(
  entries: readonly LaunchSearchEntry[],
  rawQuery: string,
): readonly LaunchSuggestion[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) {
    return [];
  }

  const matched: {
    entry: LaunchSearchEntry;
    cached: NormalizedLaunchEntry;
    rank: number;
  }[] = [];

  for (const entry of entries) {
    const cached = getNormalizedLaunchEntry(entry);
    if (cached.normalizedName.startsWith(normalized)) {
      matched.push({ entry, cached, rank: 0 });
    } else if (cached.normalizedName.includes(normalized)) {
      matched.push({ entry, cached, rank: 1 });
    } else if (cached.normalizedBairro.includes(normalized)) {
      matched.push({ entry, cached, rank: 2 });
    } else if (cached.normalizedTypology.includes(normalized)) {
      matched.push({ entry, cached, rank: 3 });
    }
  }

  matched.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return PT_BR_COLLATOR.compare(a.entry.name, b.entry.name);
  });

  return matched.map(({ entry, cached, rank }) => {
    cached.highlightIndex ??= buildHighlightIndex(entry.name);
    const suggestion: LaunchSuggestion = {
      slug: entry.slug,
      name: entry.name,
      bairro: entry.bairro,
      quartos: entry.quartos,
      ...splitHighlightFromIndex(entry.name, cached.highlightIndex, normalized),
    };
    if (rank === 3 && entry.quartos) {
      cached.quartosHighlightIndex ??= buildPhraseHighlightIndex(entry.quartos);
      const quartosHighlight = splitHighlightFromIndex(
        entry.quartos,
        cached.quartosHighlightIndex,
        normalized,
      );
      if (quartosHighlight.match) {
        return { ...suggestion, quartosHighlight };
      }
    }
    return suggestion;
  });
}
