import { type ParamMap } from '@angular/router';
import {
  CATALOG_EXPLORER_QUERY_KEYS,
  DEFAULT_CATALOG_PARKING,
  DEFAULT_CATALOG_SORT,
  VALID_AREA_MIN,
  VALID_DELIVERY_YEARS,
  VALID_PARKING_VALUES,
  VALID_PRICE_MAX,
  VALID_SORT_VALUES,
  normalizeCatalogViewMode,
  parseAllowedCatalogInteger,
  type CatalogExplorerQueryKey,
  type ExplorerViewMode,
} from '../../core/catalog-query.contract';
import { normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoParkingFilter,
  type LancamentoSortBy,
} from '../../core/lancamentos.helpers';
import {
  getAreaPreset,
  getDeliveryPresetLabel,
  getParkingPreset,
  getPricePresetLabel,
} from './launch-explorer-presets.helpers';
import { type FilterRelaxationKey } from './launch-explorer-recovery.helpers';

export { CATALOG_EXPLORER_QUERY_KEYS, type CatalogExplorerQueryKey, type ExplorerViewMode };
export * from './launch-explorer-neighborhood.helpers';
export * from './launch-explorer-presets.helpers';
export * from './launch-explorer-recovery.helpers';
export * from './launch-explorer-sync.helpers';

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
  readonly visao: ExplorerViewMode;
  readonly precoMax: number | null;
  readonly metragemMin: number | null;
  readonly vagas: LancamentoParkingFilter;
  readonly entrega: number | null;
  readonly ordenar: LancamentoSortBy;
}

export interface ExplorerQueryParamUpdates {
  readonly q?: string;
  readonly bairro?: string;
  readonly tipologia?: string;
  readonly objetivo?: string;
  readonly visao?: ExplorerViewMode | '';
  readonly precoMax?: number | null;
  readonly metragemMin?: number | null;
  readonly vagas?: LancamentoParkingFilter;
  readonly entrega?: number | null;
  readonly ordenar?: LancamentoSortBy;
}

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
  const visao = normalizeCatalogViewMode(map.get('visao'));
  const precoMax = parseAllowedCatalogInteger(map.get('precoMax'), VALID_PRICE_MAX);
  const metragemMin = parseAllowedCatalogInteger(map.get('metragemMin'), VALID_AREA_MIN);
  const rawVagas = (map.get('vagas') ?? '').trim().toLowerCase();
  const vagas: LancamentoParkingFilter = VALID_PARKING_VALUES.has(rawVagas)
    ? (rawVagas as LancamentoParkingFilter)
    : DEFAULT_CATALOG_PARKING;
  const entrega = parseAllowedCatalogInteger(map.get('entrega'), VALID_DELIVERY_YEARS);
  const rawOrdenar = (map.get('ordenar') ?? '').trim().toLowerCase();
  const ordenar: LancamentoSortBy = VALID_SORT_VALUES.has(rawOrdenar)
    ? (rawOrdenar as LancamentoSortBy)
    : DEFAULT_CATALOG_SORT;

  return { q, bairro, tipologia, objetivo, visao, precoMax, metragemMin, vagas, entrega, ordenar };
}

const EXPLORER_QUERY_PARAM_SERIALIZERS: Readonly<
  Record<CatalogExplorerQueryKey, (updates: ExplorerQueryParamUpdates) => string | null>
> = {
  q: (u) => u.q || null,
  bairro: (u) => u.bairro || null,
  tipologia: (u) => u.tipologia || null,
  objetivo: (u) => u.objetivo || null,
  visao: (u) => (u.visao === 'mapa' ? 'mapa' : null),
  precoMax: (u) =>
    typeof u.precoMax === 'number' && VALID_PRICE_MAX.has(u.precoMax) ? String(u.precoMax) : null,
  metragemMin: (u) =>
    typeof u.metragemMin === 'number' && VALID_AREA_MIN.has(u.metragemMin)
      ? String(u.metragemMin)
      : null,
  vagas: (u) =>
    u.vagas && u.vagas !== DEFAULT_CATALOG_PARKING && VALID_PARKING_VALUES.has(u.vagas)
      ? u.vagas
      : null,
  entrega: (u) =>
    typeof u.entrega === 'number' && VALID_DELIVERY_YEARS.has(u.entrega) ? String(u.entrega) : null,
  ordenar: (u) =>
    u.ordenar && u.ordenar !== DEFAULT_CATALOG_SORT && VALID_SORT_VALUES.has(u.ordenar)
      ? u.ordenar
      : null,
};

export function buildExplorerQueryParamsPatch(
  updates: ExplorerQueryParamUpdates,
): Partial<Record<CatalogExplorerQueryKey, string | null>> {
  const queryParams: Partial<Record<CatalogExplorerQueryKey, string | null>> = {};
  for (const key of CATALOG_EXPLORER_QUERY_KEYS) {
    if (key in updates) {
      queryParams[key] = EXPLORER_QUERY_PARAM_SERIALIZERS[key](updates);
    }
  }
  return queryParams;
}

export const EMPTY_EXPLORER_QUERY_UPDATES: ExplorerQueryParamUpdates = {
  q: '',
  bairro: '',
  tipologia: '',
  objetivo: '',
  precoMax: null,
  metragemMin: null,
  vagas: 'todas',
  entrega: null,
  ordenar: 'relevancia',
};

export const DEFAULT_EXPLORER_PARAMS: ParsedExplorerQueryParams = {
  q: '',
  bairro: '',
  tipologia: 'Todas',
  objetivo: null,
  visao: 'lista',
  precoMax: null,
  metragemMin: null,
  vagas: 'todas',
  entrega: null,
  ordenar: 'relevancia',
};

export function formatExplorerConciergeMessage(term: string): string {
  return term
    ? `Olá! Estava vendo os lançamentos em BH (${term}) e gostaria de conversar sobre opções com esse perfil.`
    : 'Olá! Estava vendo o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
}

export function applyExplorerParamsToService(
  service: {
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
    setTipologiaFilter(v: string): void;
    setObjetivoFilter(v: string | null): void;
    setMaxPriceFilter(v: number | null): void;
    setMinAreaFilter(v: number | null): void;
    setParkingFilter(v: LancamentoParkingFilter): void;
    setDeliveryYearFilter(v: number | null): void;
    setSortBy(v: LancamentoSortBy): void;
  },
  params: ParsedExplorerQueryParams,
): void {
  service.setSearchQuery(params.q);
  service.setBairroFilter(params.bairro);
  service.setTipologiaFilter(params.tipologia);
  service.setObjetivoFilter(params.objetivo);
  service.setMaxPriceFilter(params.precoMax);
  service.setMinAreaFilter(params.metragemMin);
  service.setParkingFilter(params.vagas);
  service.setDeliveryYearFilter(params.entrega);
  service.setSortBy(params.ordenar);
}

export interface ExplorerFilterSnapshot {
  readonly searchQuery: string;
  readonly bairroFilter: string;
  readonly activeFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter: string | null;
  readonly maxPriceFilter: number | null;
  readonly minAreaFilter: number | null;
  readonly parkingFilter: LancamentoParkingFilter;
  readonly deliveryYearFilter: number | null;
  readonly sortBy: LancamentoSortBy;
}

export function readExplorerFilterSnapshot(service: {
  searchQuery(): string;
  bairroFilter(): string;
  activeFilter(): string;
  tipologiaFilter(): string;
  objetivoFilter(): string | null;
  maxPriceFilter(): number | null;
  minAreaFilter(): number | null;
  parkingFilter(): LancamentoParkingFilter;
  deliveryYearFilter(): number | null;
  sortBy(): LancamentoSortBy;
}): ExplorerFilterSnapshot {
  return {
    searchQuery: service.searchQuery(),
    bairroFilter: service.bairroFilter(),
    activeFilter: service.activeFilter(),
    tipologiaFilter: service.tipologiaFilter(),
    objetivoFilter: service.objetivoFilter(),
    maxPriceFilter: service.maxPriceFilter(),
    minAreaFilter: service.minAreaFilter(),
    parkingFilter: service.parkingFilter(),
    deliveryYearFilter: service.deliveryYearFilter(),
    sortBy: service.sortBy(),
  };
}

export function buildMergedExplorerQueryParams(
  snapshot: ExplorerFilterSnapshot,
  searchInput: string,
  viewMode: ExplorerViewMode,
  updates: ExplorerQueryParamUpdates,
): Partial<Record<CatalogExplorerQueryKey, string | null>> {
  const currentTipologia = snapshot.tipologiaFilter.trim();
  return buildExplorerQueryParamsPatch({
    q: searchInput.trim(),
    bairro: snapshot.bairroFilter.trim(),
    tipologia: currentTipologia && currentTipologia !== 'Todas' ? currentTipologia : '',
    objetivo: snapshot.objetivoFilter ?? '',
    visao: viewMode === 'mapa' ? 'mapa' : '',
    precoMax: snapshot.maxPriceFilter,
    metragemMin: snapshot.minAreaFilter,
    vagas: snapshot.parkingFilter,
    entrega: snapshot.deliveryYearFilter,
    ordenar: snapshot.sortBy,
    ...updates,
  });
}

export function hasActiveFilterChips(state: ExplorerFilterSnapshot): boolean {
  return (
    state.searchQuery.trim().length > 0 ||
    state.bairroFilter.trim().length > 0 ||
    state.tipologiaFilter !== 'Todas' ||
    state.objetivoFilter !== null ||
    state.maxPriceFilter !== null ||
    state.minAreaFilter !== null ||
    state.parkingFilter !== 'todas' ||
    state.deliveryYearFilter !== null
  );
}

export function countActiveSheetFilters(state: ExplorerFilterSnapshot): number {
  let count = 0;
  if (state.bairroFilter.trim().length > 0) count += 1;
  if (state.tipologiaFilter !== 'Todas') count += 1;
  if (state.maxPriceFilter !== null) count += 1;
  if (state.minAreaFilter !== null) count += 1;
  if (state.parkingFilter !== 'todas') count += 1;
  if (state.deliveryYearFilter !== null) count += 1;
  return count;
}

export function hasActiveExplorerFilters(state: ExplorerFilterSnapshot): boolean {
  return (
    hasActiveFilterChips(state) || state.activeFilter !== 'Todos' || state.sortBy !== 'relevancia'
  );
}

export function formatExplorerSearchedTerm(state: ExplorerFilterSnapshot): string {
  const parts = [
    state.searchQuery.trim(),
    state.bairroFilter.trim(),
    state.tipologiaFilter !== 'Todas' ? state.tipologiaFilter : '',
    state.objetivoFilter ?? '',
    getPricePresetLabel(state.maxPriceFilter) ?? '',
    getAreaPreset(state.minAreaFilter)?.label ?? '',
    getParkingPreset(state.parkingFilter)?.label ?? '',
    getDeliveryPresetLabel(state.deliveryYearFilter) ?? '',
  ].filter((part) => part.length > 0);
  if (parts.length > 0) {
    return parts.join(' · ');
  }
  const filter = state.activeFilter.trim();
  return filter && filter !== 'Todos' ? filter : '';
}

export function formatExplorerEmptyStateHeading(state: ExplorerFilterSnapshot): string {
  const bairro = state.bairroFilter.trim();
  const query = state.searchQuery.trim();
  const locationParts: string[] = [];
  if (bairro) {
    locationParts.push(bairro);
  }
  if (query && query.toLowerCase() !== bairro.toLowerCase()) {
    locationParts.push(query);
  }
  const locationTerm = locationParts.join(' · ');

  const activeFilter = state.activeFilter.trim();
  const hasNonLocationFilters =
    state.tipologiaFilter !== 'Todas' ||
    state.objetivoFilter !== null ||
    state.maxPriceFilter !== null ||
    state.minAreaFilter !== null ||
    state.parkingFilter !== 'todas' ||
    state.deliveryYearFilter !== null ||
    (activeFilter.length > 0 && activeFilter !== 'Todos');

  if (locationTerm && hasNonLocationFilters) {
    return `Nenhum lançamento em "${locationTerm}" com esses filtros`;
  }
  if (locationTerm) {
    return `Ainda não temos lançamentos em "${locationTerm}" por aqui`;
  }
  if (hasNonLocationFilters) {
    return 'Nenhum lançamento combina com os filtros selecionados';
  }
  return 'Nenhum lançamento encontrado';
}

export interface ExplorerRelaxationTarget {
  selectTipologia(tipologia: string): void;
  clearBairro(): void;
  clearSearchQuery(): void;
  selectPriceOption(value: string): void;
  selectAreaOption(value: string): void;
  selectParkingOption(value: string): void;
  selectDeliveryOption(value: string): void;
}

export function applyExplorerRelaxation(
  key: FilterRelaxationKey,
  target: ExplorerRelaxationTarget,
  clearActiveFilter: () => void,
): void {
  const handlers: Record<FilterRelaxationKey, () => void> = {
    tipologia: () => target.selectTipologia('Todas'),
    bairro: () => target.clearBairro(),
    q: () => target.clearSearchQuery(),
    activeFilter: clearActiveFilter,
    maxPrice: () => target.selectPriceOption('todos'),
    minArea: () => target.selectAreaOption('todas'),
    parking: () => target.selectParkingOption('todas'),
    deliveryYear: () => target.selectDeliveryOption('todas'),
  };
  handlers[key]();
}
