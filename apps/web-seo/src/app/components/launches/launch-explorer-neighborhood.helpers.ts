import { type BairroSummary } from '../../core/bairros.types';
import { normalizeSearchText } from '../../core/format.utils';
import { type LancamentoSummary, expandRegiaoKeywords } from '../../core/lancamentos.helpers';

export interface NeighborhoodQueryParams {
  readonly q: string;
  readonly bairro: string;
}

export function collectKnownNeighborhoodNames(
  quickNeighborhoods: readonly string[],
  launches: readonly Pick<LancamentoSummary, 'bairro'>[] = [],
  bairros: readonly Pick<BairroSummary, 'nome' | 'matchBairros'>[] = [],
  fallbackNeighborhoods: readonly string[] = [],
): readonly string[] {
  const seen = new Set<string>();
  const names: string[] = [];

  const add = (candidate: string): void => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    const normalized = normalizeSearchText(trimmed);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    names.push(trimmed);
  };

  for (const name of quickNeighborhoods) add(name);
  for (const launch of launches) add(launch.bairro);
  for (const bairro of bairros) {
    add(bairro.nome);
    for (const match of bairro.matchBairros) add(match);
  }
  for (const name of fallbackNeighborhoods) add(name);

  return names;
}

export function resolveKnownNeighborhoodName(
  term: string,
  knownNeighborhoods: readonly string[],
): string | null {
  const normalizedTerm = normalizeSearchText(term);
  if (!normalizedTerm) {
    return null;
  }

  for (const candidate of knownNeighborhoods) {
    const trimmed = candidate.trim();
    if (trimmed && normalizeSearchText(trimmed) === normalizedTerm) {
      return trimmed;
    }
  }

  return null;
}

export function promoteNeighborhoodQueryParam<T extends NeighborhoodQueryParams>(
  parsed: T,
  knownNeighborhoods: readonly string[],
): { readonly params: T; readonly promoted: boolean } {
  if (parsed.bairro || !parsed.q) {
    return { params: parsed, promoted: false };
  }

  const matched = resolveKnownNeighborhoodName(parsed.q, knownNeighborhoods);
  if (!matched) {
    return { params: parsed, promoted: false };
  }

  return {
    params: { ...parsed, q: '', bairro: matched },
    promoted: true,
  };
}

export function doesLaunchConflictWithBairro(activeBairro: string, launchBairro: string): boolean {
  const active = normalizeSearchText(activeBairro);
  const target = normalizeSearchText(launchBairro);
  return active.length > 0 && target.length > 0 && active !== target;
}

export function doesQueryConflictWithBairro(
  query: string,
  targetBairro: string,
  knownNeighborhoods: readonly string[],
  launches: readonly Pick<LancamentoSummary, 'nome' | 'slug' | 'bairro'>[],
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedTarget = normalizeSearchText(targetBairro);
  if (!normalizedQuery || !normalizedTarget) {
    return false;
  }

  const matchedNeighborhood = resolveKnownNeighborhoodName(query, knownNeighborhoods);
  if (matchedNeighborhood) {
    return doesLaunchConflictWithBairro(targetBairro, matchedNeighborhood);
  }

  const expandedRegionTokens = expandRegiaoKeywords(query);
  if (expandedRegionTokens.length > 1) {
    const matchedRegionNeighborhoods = expandedRegionTokens
      .map((token) => resolveKnownNeighborhoodName(token, knownNeighborhoods))
      .filter((name): name is string => name !== null);
    if (matchedRegionNeighborhoods.length === expandedRegionTokens.length) {
      return matchedRegionNeighborhoods.every((name) =>
        doesLaunchConflictWithBairro(targetBairro, name),
      );
    }
  }

  const matchedLaunches = launches.filter((launch) => {
    const normalizedName = normalizeSearchText(launch.nome);
    const normalizedSlug = normalizeSearchText(launch.slug);
    return (
      (normalizedName.length > 0 && normalizedName.includes(normalizedQuery)) ||
      (normalizedSlug.length > 0 && normalizedSlug === normalizedQuery)
    );
  });
  if (matchedLaunches.length > 0) {
    return matchedLaunches.every((launch) =>
      doesLaunchConflictWithBairro(targetBairro, launch.bairro),
    );
  }

  return false;
}
