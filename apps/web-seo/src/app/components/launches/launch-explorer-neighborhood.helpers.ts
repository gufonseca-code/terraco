import { type BairroSummary } from '../../core/bairros.types';
import { normalizeNeighborhoodKey, normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoSummary,
  expandRegiaoKeywords,
  tokenizeSearchQuery,
} from '../../core/lancamentos.helpers';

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
    const normalized = normalizeNeighborhoodKey(trimmed);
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
  const normalizedTerm = normalizeNeighborhoodKey(term);
  if (!normalizedTerm) {
    return null;
  }

  for (const candidate of knownNeighborhoods) {
    const trimmed = candidate.trim();
    if (trimmed && normalizeNeighborhoodKey(trimmed) === normalizedTerm) {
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
  const active = normalizeNeighborhoodKey(activeBairro);
  const target = normalizeNeighborhoodKey(launchBairro);
  return active.length > 0 && target.length > 0 && active !== target;
}

export function doesQueryConflictWithBairro(
  query: string,
  targetBairro: string,
  knownNeighborhoods: readonly string[],
  launches: readonly Pick<LancamentoSummary, 'nome' | 'slug' | 'bairro'>[],
): boolean {
  const normalizedQuery = normalizeNeighborhoodKey(query);
  const normalizedTarget = normalizeNeighborhoodKey(targetBairro);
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

  const queryTokens = tokenizeSearchQuery(query);
  const spacedQuery = queryTokens.length > 0 ? ` ${queryTokens.join(' ')} ` : '';

  if (spacedQuery) {
    const mentionedNeighborhoods = knownNeighborhoods.filter((candidate) => {
      const normalizedCandidate = normalizeNeighborhoodKey(candidate);
      return normalizedCandidate.length > 0 && spacedQuery.includes(` ${normalizedCandidate} `);
    });
    if (mentionedNeighborhoods.length > 0) {
      return mentionedNeighborhoods.every((name) =>
        doesLaunchConflictWithBairro(targetBairro, name),
      );
    }
  }

  const normalizedRawQuery = normalizeSearchText(query);
  const matchedLaunches = launches.filter((launch) => {
    const normalizedName = normalizeNeighborhoodKey(launch.nome);
    const normalizedSlug = normalizeNeighborhoodKey(launch.slug);
    return (
      (normalizedName.length > 0 &&
        (normalizedName.includes(normalizedQuery) ||
          (spacedQuery.length > 0 && spacedQuery.includes(` ${normalizedName} `)))) ||
      (normalizedSlug.length > 0 &&
        (normalizedSlug === normalizedQuery ||
          normalizeSearchText(launch.slug) === normalizedRawQuery ||
          (spacedQuery.length > 0 && spacedQuery.includes(` ${normalizedSlug} `))))
    );
  });
  if (matchedLaunches.length > 0) {
    return matchedLaunches.every((launch) =>
      doesLaunchConflictWithBairro(targetBairro, launch.bairro),
    );
  }

  return false;
}

export interface ExplorerSearchServiceTarget {
  setActiveFilter(value: string): void;
  setSearchQuery(value: string): void;
  setBairroFilter(value: string): void;
}

export interface ExplorerSearchActionContext {
  readonly activeBairro: string;
  readonly activeQuery: string;
  readonly knownNeighborhoods: readonly string[];
  readonly launches: readonly Pick<LancamentoSummary, 'nome' | 'slug' | 'bairro'>[];
  readonly service: ExplorerSearchServiceTarget;
  readonly setSearchInput: (value: string) => void;
}

export function applyExplorerSearchSubmission(
  term: string,
  ctx: ExplorerSearchActionContext,
): { readonly q: string; readonly bairro?: string } {
  const trimmed = term.trim();
  const shouldClearBairro =
    ctx.activeBairro.trim().length > 0 &&
    doesQueryConflictWithBairro(
      trimmed,
      ctx.activeBairro.trim(),
      ctx.knownNeighborhoods,
      ctx.launches,
    );
  ctx.setSearchInput(trimmed);
  ctx.service.setActiveFilter('Todos');
  ctx.service.setSearchQuery(trimmed);
  if (shouldClearBairro) {
    ctx.service.setBairroFilter('');
    return { q: trimmed, bairro: '' };
  }
  return { q: trimmed };
}

export function applyExplorerSelectNeighborhood(
  bairro: string,
  ctx: ExplorerSearchActionContext,
): { readonly bairro: string; readonly q?: string } {
  const trimmed = bairro.trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    ctx.activeQuery,
    trimmed,
    ctx.knownNeighborhoods,
    ctx.launches,
  );
  ctx.service.setActiveFilter('Todos');
  ctx.service.setBairroFilter(trimmed);
  if (shouldClearQuery) {
    ctx.setSearchInput('');
    ctx.service.setSearchQuery('');
    return { bairro: trimmed, q: '' };
  }
  return { bairro: trimmed };
}

export function applyExplorerLaunchSelection(
  launch: { readonly name: string; readonly bairro: string },
  ctx: ExplorerSearchActionContext,
): { readonly q: string; readonly bairro?: string } {
  const trimmedName = launch.name.trim();
  ctx.setSearchInput(trimmedName);
  ctx.service.setActiveFilter('Todos');
  ctx.service.setSearchQuery(trimmedName);
  const clearBairro = doesLaunchConflictWithBairro(ctx.activeBairro, launch.bairro);
  if (clearBairro) {
    ctx.service.setBairroFilter('');
    return { q: trimmedName, bairro: '' };
  }
  return { q: trimmedName };
}

export function applyExplorerAutocompleteNeighborhood(
  bairro: string,
  ctx: ExplorerSearchActionContext,
): { readonly q: string; readonly bairro: string } {
  const trimmed = bairro.trim();
  ctx.setSearchInput('');
  ctx.service.setActiveFilter('Todos');
  ctx.service.setSearchQuery('');
  ctx.service.setBairroFilter(trimmed);
  return { q: '', bairro: trimmed };
}

export interface ExplorerDropdownLabels {
  readonly neighborhood: string;
  readonly tipologia: string;
  readonly price: string;
  readonly area: string;
  readonly parking: string;
  readonly delivery: string;
  readonly sort: string;
}

export function resolveExplorerDropdownLabels(
  selected: { readonly neighborhood: string; readonly tipologia: string },
  presets: {
    readonly price: string | null;
    readonly area: { readonly shortLabel: string } | null;
    readonly parking: { readonly shortLabel: string } | null;
    readonly delivery: string | null;
  },
  sortLabel: string,
): ExplorerDropdownLabels {
  return {
    neighborhood: `Bairro: ${selected.neighborhood}`,
    tipologia: `Tipologia: ${selected.tipologia}`,
    price: `Preço: ${presets.price ?? 'Todos'}`,
    area: `Metragem: ${presets.area?.shortLabel ?? 'Todas'}`,
    parking: `Vagas: ${presets.parking?.shortLabel ?? 'Todas'}`,
    delivery: `Entrega: ${presets.delivery ?? 'Todas'}`,
    sort: `Ordenar: ${sortLabel}`,
  };
}
