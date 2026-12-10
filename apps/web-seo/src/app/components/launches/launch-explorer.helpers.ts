import {
  type LancamentoAmenitySlug,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoStageSlug,
} from '../../core/lancamentos.helpers';
import {
  formatPriceRangeLabel,
  getAmenityLabel,
  getAreaPreset,
  getBathroomsPreset,
  getDeliveryPresetLabel,
  getParkingPreset,
  getStagePreset,
  getSuitesPreset,
} from './launch-explorer-presets.helpers';
import {
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  buildExplorerQueryParamsPatch,
} from './launch-explorer-query.helpers';
import { type FilterRelaxationKey } from './launch-explorer-recovery.helpers';

export * from './launch-explorer-neighborhood.helpers';
export * from './launch-explorer-presets.helpers';
export * from './launch-explorer-query.helpers';
export * from './launch-explorer-recovery.helpers';
export * from './launch-explorer-sync.helpers';

export function formatExplorerConciergeMessage(term: string): string {
  return term
    ? `Olá! Estava vendo os lançamentos em BH (${term}) e gostaria de conversar sobre opções com esse perfil.`
    : 'Olá! Estava vendo o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
}

export interface ExplorerFilterSnapshot {
  readonly searchQuery: string;
  readonly bairroFilter: string;
  readonly activeFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter: string | null;
  readonly stageFilter?: LancamentoStageSlug | null;
  readonly minPriceFilter?: number | null;
  readonly maxPriceFilter: number | null;
  readonly minAreaFilter: number | null;
  readonly minSuitesFilter?: number | null;
  readonly minBathroomsFilter?: number | null;
  readonly amenitiesFilter?: readonly LancamentoAmenitySlug[];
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
  stageFilter?(): LancamentoStageSlug | null;
  minPriceFilter?(): number | null;
  maxPriceFilter(): number | null;
  minAreaFilter(): number | null;
  minSuitesFilter?(): number | null;
  minBathroomsFilter?(): number | null;
  amenitiesFilter?(): readonly LancamentoAmenitySlug[];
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
    stageFilter: service.stageFilter?.() ?? null,
    minPriceFilter: service.minPriceFilter?.() ?? null,
    maxPriceFilter: service.maxPriceFilter(),
    minAreaFilter: service.minAreaFilter(),
    minSuitesFilter: service.minSuitesFilter?.() ?? null,
    minBathroomsFilter: service.minBathroomsFilter?.() ?? null,
    amenitiesFilter: service.amenitiesFilter?.() ?? [],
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
): Record<string, string | null> {
  const currentTipologia = snapshot.tipologiaFilter.trim();
  return buildExplorerQueryParamsPatch({
    q: searchInput.trim(),
    bairro: snapshot.bairroFilter.trim(),
    tipologia: currentTipologia && currentTipologia !== 'Todas' ? currentTipologia : '',
    objetivo: snapshot.objetivoFilter ?? '',
    visao: viewMode === 'mapa' ? 'mapa' : '',
    estagio: snapshot.stageFilter ?? null,
    precoMin: snapshot.minPriceFilter ?? null,
    precoMax: snapshot.maxPriceFilter,
    metragemMin: snapshot.minAreaFilter,
    suites: snapshot.minSuitesFilter ?? null,
    banhos: snapshot.minBathroomsFilter ?? null,
    comodidades: snapshot.amenitiesFilter ?? [],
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
    (state.stageFilter ?? null) !== null ||
    (state.minPriceFilter ?? null) !== null ||
    state.maxPriceFilter !== null ||
    state.minAreaFilter !== null ||
    (state.minSuitesFilter ?? null) !== null ||
    (state.minBathroomsFilter ?? null) !== null ||
    (state.amenitiesFilter?.length ?? 0) > 0 ||
    state.parkingFilter !== 'todas' ||
    state.deliveryYearFilter !== null
  );
}

export function countActiveSheetFilters(state: ExplorerFilterSnapshot): number {
  let count = 0;
  if (state.bairroFilter.trim().length > 0) count += 1;
  if (state.objetivoFilter !== null) count += 1;
  if ((state.stageFilter ?? null) !== null) count += 1;
  if (state.tipologiaFilter !== 'Todas') count += 1;
  if ((state.minPriceFilter ?? null) !== null || state.maxPriceFilter !== null) count += 1;
  if (state.minAreaFilter !== null) count += 1;
  if ((state.minSuitesFilter ?? null) !== null) count += 1;
  if ((state.minBathroomsFilter ?? null) !== null) count += 1;
  if (state.parkingFilter !== 'todas') count += 1;
  if (state.deliveryYearFilter !== null) count += 1;
  count += state.amenitiesFilter?.length ?? 0;
  return count;
}

export function countActiveSecondaryFilters(state: ExplorerFilterSnapshot): number {
  let count = 0;
  if (state.objetivoFilter !== null) count += 1;
  if (state.minAreaFilter !== null) count += 1;
  if ((state.minSuitesFilter ?? null) !== null) count += 1;
  if ((state.minBathroomsFilter ?? null) !== null) count += 1;
  if (state.parkingFilter !== 'todas') count += 1;
  if (state.deliveryYearFilter !== null) count += 1;
  count += state.amenitiesFilter?.length ?? 0;
  return count;
}

export function hasActiveExplorerFilters(state: ExplorerFilterSnapshot): boolean {
  return (
    hasActiveFilterChips(state) || state.activeFilter !== 'Todos' || state.sortBy !== 'relevancia'
  );
}

export function formatExplorerSearchedTerm(state: ExplorerFilterSnapshot): string {
  const amenityLabels = (state.amenitiesFilter ?? [])
    .map((slug) => getAmenityLabel(slug) ?? '')
    .filter(Boolean);
  const parts = [
    state.searchQuery.trim(),
    state.bairroFilter.trim(),
    getStagePreset(state.stageFilter ?? null)?.label ?? '',
    state.tipologiaFilter !== 'Todas' ? state.tipologiaFilter : '',
    state.objetivoFilter ?? '',
    formatPriceRangeLabel(state.minPriceFilter ?? null, state.maxPriceFilter) ?? '',
    getAreaPreset(state.minAreaFilter)?.label ?? '',
    getSuitesPreset(state.minSuitesFilter ?? null)?.label ?? '',
    getBathroomsPreset(state.minBathroomsFilter ?? null)?.label ?? '',
    getParkingPreset(state.parkingFilter)?.label ?? '',
    getDeliveryPresetLabel(state.deliveryYearFilter) ?? '',
    ...amenityLabels,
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
    (state.stageFilter ?? null) !== null ||
    (state.minPriceFilter ?? null) !== null ||
    state.maxPriceFilter !== null ||
    state.minAreaFilter !== null ||
    (state.minSuitesFilter ?? null) !== null ||
    (state.minBathroomsFilter ?? null) !== null ||
    (state.amenitiesFilter?.length ?? 0) > 0 ||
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
  selectStageOption(value: string): void;
  selectMinPriceOption(value: string): void;
  selectPriceOption(value: string): void;
  selectAreaOption(value: string): void;
  selectSuitesOption(value: string): void;
  selectBathroomsOption(value: string): void;
  selectParkingOption(value: string): void;
  selectDeliveryOption(value: string): void;
  toggleAmenity(slug: LancamentoAmenitySlug): void;
}

export function applyExplorerRelaxation(
  key: FilterRelaxationKey,
  target: ExplorerRelaxationTarget,
  clearActiveFilter: () => void,
): void {
  if (key.startsWith('amenity:')) {
    const slug = key.slice('amenity:'.length) as LancamentoAmenitySlug;
    target.toggleAmenity(slug);
    return;
  }
  const handlers: Record<
    Exclude<FilterRelaxationKey, `amenity:${LancamentoAmenitySlug}`>,
    () => void
  > = {
    tipologia: () => target.selectTipologia('Todas'),
    bairro: () => target.clearBairro(),
    q: () => target.clearSearchQuery(),
    activeFilter: clearActiveFilter,
    stage: () => target.selectStageOption('todos'),
    minPrice: () => target.selectMinPriceOption('todos'),
    maxPrice: () => target.selectPriceOption('todos'),
    minArea: () => target.selectAreaOption('todas'),
    minSuites: () => target.selectSuitesOption('todas'),
    minBathrooms: () => target.selectBathroomsOption('todos'),
    parking: () => target.selectParkingOption('todas'),
    deliveryYear: () => target.selectDeliveryOption('todas'),
  };
  handlers[key as Exclude<FilterRelaxationKey, `amenity:${LancamentoAmenitySlug}`>]();
}
