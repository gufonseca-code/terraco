import { type ParamMap } from '@angular/router';
import { type BairroSummary } from '../../core/bairros.types';
import { normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoSummary,
  expandRegiaoKeywords,
  filterLancamentos,
  rankLancamentosByObjetivo,
} from '../../core/lancamentos.helpers';
import { resolveBairroInventory } from '../../pages/bairros-index.helpers';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';
import { type JourneyDestination } from '../shared/next-journey.component';

export const TIPOLOGIA_FILTERS = [
  'Todas',
  'Studio',
  '1 quarto',
  '2 quartos',
  'Garden',
  'Cobertura',
] as const;

export const TIPOLOGIA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = TIPOLOGIA_FILTERS.map(
  (tipologia) => ({
    value: tipologia,
    label: tipologia === 'Todas' ? 'Todas as tipologias' : tipologia,
  }),
);

export const CATALOG_NEXT_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Explorar por objetivo ou bairro',
    description:
      'Escolha seu objetivo em um clique para ordenar o catálogo ou abra os guias de bairros em BH.',
    actionLabel: 'Escolher por objetivo',
    route: '/',
    fragment: 'descoberta-guiada',
  },
  {
    title: 'Guias de bairros em BH',
    description:
      'Compare mobilidade, serviços de rotina e perfil dos lançamentos em Estoril, Prado, Santa Efigênia, Serrano e Buritis.',
    actionLabel: 'Explorar bairros',
    route: '/bairros',
  },
  {
    title: 'Guia do bairro Estoril',
    description:
      'Mobilidade pela Av. Barão Homem de Melo, proximidade ao Buritis e lançamentos na região.',
    actionLabel: 'Explorar Estoril',
    route: ['/bairros', 'estoril'],
  },
];
export type ExplorerViewMode = 'lista' | 'mapa';

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
  readonly visao: ExplorerViewMode;
}

export interface ExplorerQueryParamUpdates {
  readonly q?: string;
  readonly bairro?: string;
  readonly tipologia?: string;
  readonly objetivo?: string;
  readonly visao?: ExplorerViewMode | '';
}

export type FilterRelaxationKey = 'tipologia' | 'bairro' | 'q' | 'activeFilter';

export interface FilterRelaxationOption {
  readonly key: FilterRelaxationKey;
  readonly label: string;
  readonly count: number;
  readonly countLabel: string;
}

export const MAX_NEARBY_RECOVERY_LAUNCHES = 3;

function normalizeRegionQueryParam(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || normalizeSearchText(trimmed) === 'qualquer regiao') {
    return '';
  }
  return trimmed;
}

export function parseExplorerQueryParams(map: ParamMap): ParsedExplorerQueryParams {
  const q = normalizeRegionQueryParam(map.get('q') ?? '');
  const bairro = normalizeRegionQueryParam(map.get('bairro') ?? '');
  const tipologia = (map.get('tipologia') ?? '').trim() || 'Todas';
  const objetivo = (map.get('objetivo') ?? '').trim() || null;
  const rawVisao = (map.get('visao') ?? '').trim().toLowerCase();
  const visao: ExplorerViewMode = rawVisao === 'mapa' ? 'mapa' : 'lista';
  return { q, bairro, tipologia, objetivo, visao };
}

export function buildExplorerQueryParamsPatch(
  updates: ExplorerQueryParamUpdates,
): Record<string, string | null> {
  const queryParams: Record<string, string | null> = {};
  if ('q' in updates) {
    queryParams['q'] = updates.q || null;
  }
  if ('bairro' in updates) {
    queryParams['bairro'] = updates.bairro || null;
  }
  if ('tipologia' in updates) {
    queryParams['tipologia'] = updates.tipologia || null;
  }
  if ('objetivo' in updates) {
    queryParams['objetivo'] = updates.objetivo || null;
  }
  if ('visao' in updates) {
    queryParams['visao'] = updates.visao === 'mapa' ? 'mapa' : null;
  }
  return queryParams;
}

function formatLaunchCountLabel(count: number): string {
  return count === 1 ? '1 lançamento' : `${count} lançamentos`;
}

export interface RelaxationComputationInput {
  readonly items: readonly LancamentoSummary[];
  readonly searchQuery: string;
  readonly bairroFilter: string;
  readonly activeFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter: string | null;
}

export function computeFilterRelaxationOptions(
  input: RelaxationComputationInput,
): readonly FilterRelaxationOption[] {
  const { items, searchQuery, bairroFilter, activeFilter, tipologiaFilter, objetivoFilter } = input;
  const trimmedQuery = searchQuery.trim();
  const trimmedBairro = bairroFilter.trim();
  const trimmedTipologia = tipologiaFilter.trim();
  const trimmedActiveFilter = activeFilter.trim();
  const options: FilterRelaxationOption[] = [];

  if (trimmedTipologia && normalizeSearchText(trimmedTipologia) !== 'todas') {
    const count = filterLancamentos(
      trimmedQuery,
      trimmedActiveFilter || 'Todos',
      items,
      'Todas',
      objetivoFilter,
      trimmedBairro,
    ).length;
    if (count > 0) {
      options.push({
        key: 'tipologia',
        label: `Remover tipologia: ${trimmedTipologia}`,
        count,
        countLabel: formatLaunchCountLabel(count),
      });
    }
  }

  if (trimmedBairro && normalizeSearchText(trimmedBairro) !== 'todos') {
    const count = filterLancamentos(
      trimmedQuery,
      trimmedActiveFilter || 'Todos',
      items,
      trimmedTipologia || 'Todas',
      objetivoFilter,
      '',
    ).length;
    if (count > 0) {
      options.push({
        key: 'bairro',
        label: `Remover bairro: ${trimmedBairro}`,
        count,
        countLabel: formatLaunchCountLabel(count),
      });
    }
  }

  if (trimmedQuery) {
    const count = filterLancamentos(
      '',
      trimmedActiveFilter || 'Todos',
      items,
      trimmedTipologia || 'Todas',
      objetivoFilter,
      trimmedBairro,
    ).length;
    if (count > 0) {
      options.push({
        key: 'q',
        label: `Remover busca: ${trimmedQuery}`,
        count,
        countLabel: formatLaunchCountLabel(count),
      });
    }
  }

  if (trimmedActiveFilter && normalizeSearchText(trimmedActiveFilter) !== 'todos') {
    const count = filterLancamentos(
      trimmedQuery,
      'Todos',
      items,
      trimmedTipologia || 'Todas',
      objetivoFilter,
      trimmedBairro,
    ).length;
    if (count > 0) {
      options.push({
        key: 'activeFilter',
        label: `Remover filtro: ${trimmedActiveFilter}`,
        count,
        countLabel: formatLaunchCountLabel(count),
      });
    }
  }

  return options;
}

export function resolveMatchedBairroGuide(
  bairros: readonly BairroSummary[],
  bairroFilter: string,
  searchQuery: string,
): BairroSummary | null {
  const raw = bairroFilter.trim() || searchQuery.trim();
  if (!raw) {
    return null;
  }

  const normalized = normalizeSearchText(raw);
  const candidateTokens = new Set<string>([normalized, ...expandRegiaoKeywords(raw)]);

  return (
    bairros.find((bairro) => {
      if (
        candidateTokens.has(normalizeSearchText(bairro.nome)) ||
        candidateTokens.has(normalizeSearchText(bairro.slug))
      ) {
        return true;
      }
      return bairro.matchBairros.some((match) => candidateTokens.has(normalizeSearchText(match)));
    }) ?? null
  );
}

export interface NearbyRecoveryInput {
  readonly matchedBairro: BairroSummary | null;
  readonly bairros: readonly BairroSummary[];
  readonly allLaunches: readonly LancamentoSummary[];
  readonly objetivoFilter: string | null;
  readonly relaxationOptionCount: number;
  readonly maxItems?: number;
}

export function resolveNearbyRecoveryLaunches(
  input: NearbyRecoveryInput,
): readonly LancamentoSummary[] {
  const {
    matchedBairro,
    bairros,
    allLaunches,
    objetivoFilter,
    relaxationOptionCount,
    maxItems = MAX_NEARBY_RECOVERY_LAUNCHES,
  } = input;

  if (!matchedBairro || allLaunches.length === 0) {
    return [];
  }

  const inventory = resolveBairroInventory(matchedBairro, allLaunches);
  if (inventory.nearbyMatches.length > 0) {
    return rankLancamentosByObjetivo(inventory.nearbyMatches, objetivoFilter).slice(0, maxItems);
  }

  // When nearbyBairros is unset (e.g. Serrano), fall back to other published launches in the
  // same or closest region only when relaxation chips leave zero options.
  if (relaxationOptionCount > 0) {
    return [];
  }

  const directBairros = new Set(matchedBairro.matchBairros.map(normalizeSearchText));
  const otherLaunches = allLaunches.filter(
    (launch) => !directBairros.has(normalizeSearchText(launch.bairro)),
  );
  if (otherLaunches.length === 0) {
    return [];
  }

  const sameRegionBairros = new Set(
    bairros
      .filter(
        (bairro) =>
          bairro.slug !== matchedBairro.slug &&
          normalizeSearchText(bairro.regiao) === normalizeSearchText(matchedBairro.regiao),
      )
      .flatMap((bairro) => bairro.matchBairros.map(normalizeSearchText)),
  );

  const sameRegionLaunches = otherLaunches.filter((launch) =>
    sameRegionBairros.has(normalizeSearchText(launch.bairro)),
  );
  const candidates = sameRegionLaunches.length > 0 ? sameRegionLaunches : otherLaunches;

  return rankLancamentosByObjetivo(candidates, objetivoFilter).slice(0, maxItems);
}

export interface ExplorerSearchedTermInput {
  readonly searchQuery: string;
  readonly bairroFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter: string | null;
  readonly activeFilter: string;
}

export function buildExplorerSearchedTerm(input: ExplorerSearchedTermInput): string {
  const parts = [
    input.searchQuery.trim(),
    input.bairroFilter.trim(),
    input.tipologiaFilter !== 'Todas' ? input.tipologiaFilter : '',
    input.objetivoFilter ?? '',
  ].filter((part) => part.length > 0);
  if (parts.length > 0) {
    return parts.join(' · ');
  }
  const filter = input.activeFilter.trim();
  return filter && filter !== 'Todos' ? filter : '';
}

export function buildExplorerConciergeMessage(searchedTerm: string): string {
  return searchedTerm
    ? `Olá! Estava explorando os lançamentos em BH (${searchedTerm}) e gostaria de conversar sobre opções com esse perfil.`
    : 'Olá! Estava explorando o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
}

export function hasBairroConflict(activeBairro: string, launchBairro: string): boolean {
  const active = activeBairro.trim().toLowerCase();
  const launch = launchBairro.trim().toLowerCase();
  return active.length > 0 && launch.length > 0 && active !== launch;
}

export interface ExplorerCurrentQueryState {
  readonly searchInput: string;
  readonly bairroFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter: string | null;
  readonly viewMode: ExplorerViewMode;
}

export function buildMergedExplorerQueryParamsPatch(
  current: ExplorerCurrentQueryState,
  updates: ExplorerQueryParamUpdates,
): Record<string, string | null> {
  const currentTipologia = current.tipologiaFilter.trim();
  return buildExplorerQueryParamsPatch({
    q: current.searchInput.trim(),
    bairro: current.bairroFilter.trim(),
    tipologia: currentTipologia && currentTipologia !== 'Todas' ? currentTipologia : '',
    objetivo: current.objetivoFilter ?? '',
    visao: current.viewMode === 'mapa' ? 'mapa' : '',
    ...updates,
  });
}
