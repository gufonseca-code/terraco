import {
  type BairroSummary,
  buildCanonicalTipologiaHaystack,
  normalizeSearchText,
} from '../../core';
import {
  type HighlightIndex,
  type HighlightSegments,
  buildHighlightIndex,
  buildPhraseHighlightIndex,
  splitHighlight,
  splitHighlightFromIndex,
} from './m3-search-bar-highlight.helpers';

export { type HighlightSegments, splitHighlight };

export interface NeighborhoodCount {
  readonly name: string;
  readonly count: number;
  readonly nearbyBairros?: readonly string[];
  readonly nearbyCount?: number;
}

export interface NeighborhoodSuggestion extends HighlightSegments {
  readonly name: string;
  readonly count: number;
  readonly nearbyBairros?: readonly string[];
  readonly nearbyCount?: number;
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

interface NormalizedNeighborhoodEntry {
  readonly normalizedName: string;
  normalizedNearbyBairros?: readonly string[];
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

function getNormalizedNeighborhoodEntry(entry: NeighborhoodCount): NormalizedNeighborhoodEntry {
  let cached = normalizedNeighborhoodCache.get(entry);
  if (!cached) {
    cached = { normalizedName: normalizeSearchText(entry.name) };
    normalizedNeighborhoodCache.set(entry, cached);
  }
  return cached;
}

function getNormalizedNearbyBairros(
  entry: NeighborhoodCount,
  cached: NormalizedNeighborhoodEntry,
): readonly string[] {
  if (!entry.nearbyBairros || entry.nearbyBairros.length === 0) {
    return [];
  }
  cached.normalizedNearbyBairros ??= entry.nearbyBairros
    .map((name) => normalizeSearchText(name))
    .filter((key) => key.length > 0);
  return cached.normalizedNearbyBairros;
}

function toNeighborhoodSuggestion(
  entry: NeighborhoodCount,
  highlight: HighlightSegments,
): NeighborhoodSuggestion {
  return {
    name: entry.name,
    count: entry.count,
    ...(entry.nearbyBairros && entry.nearbyBairros.length > 0
      ? { nearbyBairros: entry.nearbyBairros }
      : {}),
    ...(entry.nearbyCount !== undefined ? { nearbyCount: entry.nearbyCount } : {}),
    ...highlight,
  };
}

export type NeighborhoodGuideEntry = Pick<
  BairroSummary,
  'nome' | 'matchBairros' | 'nearbyBairros' | 'published'
>;

export function aggregateNeighborhoods(
  launches: readonly { readonly bairro: string }[],
  bairros: readonly NeighborhoodGuideEntry[] = [],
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

  const results: NeighborhoodCount[] = Array.from(counts.values());
  if (bairros.length === 0) {
    return results;
  }

  const seenKeys = new Set<string>(counts.keys());
  for (const bairro of bairros) {
    if (bairro.published === false) continue;
    const name = bairro.nome.trim();
    if (!name) continue;
    const key = normalizeSearchText(name);
    if (!key || seenKeys.has(key)) continue;

    const hasDirectMatch = bairro.matchBairros.some((match) =>
      counts.has(normalizeSearchText(match)),
    );
    if (hasDirectMatch) {
      seenKeys.add(key);
      continue;
    }

    const nearbyNames: string[] = [];
    const normalizedNearby: string[] = [];
    const seenNearby = new Set<string>();
    let nearbyCount = 0;

    for (const rawNearby of bairro.nearbyBairros ?? []) {
      const nearbyKey = normalizeSearchText(rawNearby);
      if (!nearbyKey || seenNearby.has(nearbyKey)) continue;
      seenNearby.add(nearbyKey);
      const nearbyEntry = counts.get(nearbyKey);
      if (nearbyEntry && nearbyEntry.count > 0) {
        nearbyNames.push(nearbyEntry.name);
        normalizedNearby.push(nearbyKey);
        nearbyCount += nearbyEntry.count;
      }
    }

    const entry: NeighborhoodCount =
      nearbyCount > 0
        ? {
            name,
            count: 0,
            nearbyBairros: nearbyNames,
            nearbyCount,
          }
        : {
            name,
            count: 0,
          };
    seenKeys.add(key);
    normalizedNeighborhoodCache.set(
      entry,
      nearbyCount > 0
        ? {
            normalizedName: key,
            normalizedNearbyBairros: normalizedNearby,
          }
        : {
            normalizedName: key,
          },
    );
    results.push(entry);
  }

  return results;
}

export function filterAndSortNeighborhoods(
  neighborhoods: readonly NeighborhoodCount[],
  rawQuery: string,
): readonly NeighborhoodSuggestion[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) {
    const active: NeighborhoodCount[] = [];
    const nearby: NeighborhoodCount[] = [];
    for (const entry of neighborhoods) {
      if (entry.count > 0) {
        active.push(entry);
      } else if ((entry.nearbyCount ?? 0) > 0) {
        nearby.push(entry);
      }
    }
    active.sort((a, b) => PT_BR_COLLATOR.compare(a.name, b.name));
    nearby.sort((a, b) => PT_BR_COLLATOR.compare(a.name, b.name));

    return [...active, ...nearby].map((entry) =>
      toNeighborhoodSuggestion(entry, { prefix: entry.name, match: '', suffix: '' }),
    );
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
    const aActive = a.entry.count > 0 ? 0 : 1;
    const bActive = b.entry.count > 0 ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return PT_BR_COLLATOR.compare(a.entry.name, b.entry.name);
  });

  return matched.map(({ entry, cached }) => {
    cached.highlightIndex ??= buildHighlightIndex(entry.name);
    return toNeighborhoodSuggestion(
      entry,
      splitHighlightFromIndex(entry.name, cached.highlightIndex, normalized),
    );
  });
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
  neighborhoods: readonly NeighborhoodCount[] = [],
): readonly LaunchSuggestion[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) {
    return [];
  }

  const nearbyBairroKeys = new Set<string>();
  for (const neighborhood of neighborhoods) {
    if (neighborhood.count > 0 || !neighborhood.nearbyBairros?.length) {
      continue;
    }
    const cachedNeighborhood = getNormalizedNeighborhoodEntry(neighborhood);
    if (cachedNeighborhood.normalizedName.includes(normalized)) {
      for (const nearbyKey of getNormalizedNearbyBairros(neighborhood, cachedNeighborhood)) {
        nearbyBairroKeys.add(nearbyKey);
      }
    }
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
    } else if (nearbyBairroKeys.size > 0 && nearbyBairroKeys.has(cached.normalizedBairro)) {
      matched.push({ entry, cached, rank: 4 });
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
