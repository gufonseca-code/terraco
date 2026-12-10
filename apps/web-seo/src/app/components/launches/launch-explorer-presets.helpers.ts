import {
  type LancamentoAmenitySlug,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoStageSlug,
} from '../../core/lancamentos.helpers';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';
import {
  AMENITY_PRESETS,
  AREA_MIN_PRESETS,
  BATHROOMS_MIN_PRESETS,
  DELIVERY_YEAR_PRESETS,
  PARKING_PRESETS,
  PRICE_MAX_PRESETS,
  PRICE_MIN_PRESETS,
  SORT_OPTIONS,
  STAGE_PRESETS,
  SUITES_MIN_PRESETS,
  VALID_PARKING_VALUES,
  VALID_SORT_VALUES,
  VALID_STAGE_VALUES,
} from './launch-explorer-presets.constants';

export * from './launch-explorer-presets.constants';

export function getStagePreset(stage: LancamentoStageSlug | null) {
  return stage ? (STAGE_PRESETS.find((preset) => preset.value === stage) ?? null) : null;
}

export function getMinPricePreset(minPrice: number | null) {
  return PRICE_MIN_PRESETS.find((preset) => preset.numericValue === minPrice) ?? null;
}

export function getMaxPricePreset(maxPrice: number | null) {
  return PRICE_MAX_PRESETS.find((preset) => preset.numericValue === maxPrice) ?? null;
}

export function getPricePresetLabel(maxPrice: number | null): string | null {
  return getMaxPricePreset(maxPrice)?.label ?? null;
}

export function formatPriceRangeLabel(
  minPrice: number | null,
  maxPrice: number | null,
): string | null {
  const minPreset = getMinPricePreset(minPrice);
  const maxPreset = getMaxPricePreset(maxPrice);
  if (minPreset && maxPreset) {
    return `${minPreset.shortLabel} – ${maxPreset.shortLabel}`;
  }
  if (minPreset) {
    return minPreset.label;
  }
  if (maxPreset) {
    return maxPreset.label;
  }
  return null;
}

export function normalizePriceRange(
  minPrice: number | null,
  maxPrice: number | null,
  changed: 'min' | 'max' = 'min',
): { readonly minPrice: number | null; readonly maxPrice: number | null } {
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    return changed === 'min' ? { minPrice, maxPrice: null } : { minPrice: null, maxPrice };
  }
  return { minPrice, maxPrice };
}

export function getAreaPreset(minArea: number | null) {
  return AREA_MIN_PRESETS.find((preset) => preset.numericValue === minArea) ?? null;
}

export function getSuitesPreset(minSuites: number | null) {
  return SUITES_MIN_PRESETS.find((preset) => preset.numericValue === minSuites) ?? null;
}

export function getBathroomsPreset(minBathrooms: number | null) {
  return BATHROOMS_MIN_PRESETS.find((preset) => preset.numericValue === minBathrooms) ?? null;
}

export function getAmenityLabel(slug: LancamentoAmenitySlug): string | null {
  return AMENITY_PRESETS.find((preset) => preset.value === slug)?.label ?? null;
}

export function getParkingPreset(parking: LancamentoParkingFilter) {
  return parking === 'todas'
    ? null
    : (PARKING_PRESETS.find((preset) => preset.value === parking) ?? null);
}

export function getDeliveryPresetLabel(deliveryYear: number | null): string | null {
  return (
    DELIVERY_YEAR_PRESETS.find((preset) => preset.numericValue === deliveryYear)?.label ?? null
  );
}

export function getSortOptionLabel(sortBy: LancamentoSortBy): string {
  return SORT_OPTIONS.find((option) => option.value === sortBy)?.label ?? 'Relevância';
}

export type ActiveFilterChipKey =
  | 'q'
  | 'bairro'
  | 'tipologia'
  | 'stage'
  | 'minPrice'
  | 'price'
  | 'area'
  | 'suites'
  | 'bathrooms'
  | 'parking'
  | 'delivery'
  | 'objetivo'
  | `amenity:${LancamentoAmenitySlug}`;

export interface ActiveFilterChipTarget {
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
  clearObjetivo(): void;
}

export function applyActiveFilterChipDismissal(
  key: ActiveFilterChipKey,
  target: ActiveFilterChipTarget,
): void {
  if (key.startsWith('amenity:')) {
    const slug = key.slice('amenity:'.length) as LancamentoAmenitySlug;
    target.toggleAmenity(slug);
    return;
  }
  const handlers: Record<
    Exclude<ActiveFilterChipKey, `amenity:${LancamentoAmenitySlug}`>,
    () => void
  > = {
    q: () => target.clearSearchQuery(),
    bairro: () => target.clearBairro(),
    tipologia: () => target.selectTipologia('Todas'),
    stage: () => target.selectStageOption('todos'),
    minPrice: () => target.selectMinPriceOption('todos'),
    price: () => target.selectPriceOption('todos'),
    area: () => target.selectAreaOption('todas'),
    suites: () => target.selectSuitesOption('todas'),
    bathrooms: () => target.selectBathroomsOption('todos'),
    parking: () => target.selectParkingOption('todas'),
    delivery: () => target.selectDeliveryOption('todas'),
    objetivo: () => target.clearObjetivo(),
  };
  handlers[key as Exclude<ActiveFilterChipKey, `amenity:${LancamentoAmenitySlug}`>]();
}

export function resolveExplorerFocusFallback(
  doc: Document,
  mobileTrigger: HTMLElement | null | undefined,
): HTMLElement | null {
  if (mobileTrigger && mobileTrigger.getClientRects().length > 0) {
    return mobileTrigger;
  }
  return doc.getElementById('explorer-search');
}

export function findDismissedChipIndex(event: Event, chips: readonly HTMLButtonElement[]): number {
  const currentChip = event.currentTarget instanceof HTMLButtonElement ? event.currentTarget : null;
  const index = currentChip ? chips.indexOf(currentChip) : 0;
  return index >= 0 ? index : 0;
}

export interface ExplorerSelectionSnapshot {
  readonly bairroFilter: string;
  readonly tipologiaFilter: string;
  readonly objetivoFilter?: string | null;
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

export function buildNeighborhoodGuideLinks(
  bairros: readonly { readonly nome: string; readonly slug: string }[],
): readonly { readonly label: string; readonly route: string }[] {
  return bairros.map((g) => ({ label: g.nome, route: `/bairros/${g.slug}` }));
}

export function buildNeighborhoodOptions(
  quickNeighborhoods: readonly string[],
): readonly FilterDropdownOption[] {
  return [
    { value: 'Todos', label: 'Todos os bairros' },
    ...quickNeighborhoods.map((bairro) => ({ value: bairro, label: bairro })),
  ];
}

export function buildExplorerSelectedValues(
  quickNeighborhoods: readonly string[],
  snapshot: ExplorerSelectionSnapshot,
) {
  const normalizedBairro = snapshot.bairroFilter.trim().toLowerCase();
  const activeNeighborhood = quickNeighborhoods.find(
    (b) => b.trim().toLowerCase() === normalizedBairro,
  );
  return {
    neighborhood: activeNeighborhood ?? (snapshot.bairroFilter.trim() || 'Todos'),
    tipologia: snapshot.tipologiaFilter.trim() || 'Todas',
    objetivo: snapshot.objetivoFilter?.trim() || 'todos',
    stage: snapshot.stageFilter ?? 'todos',
    minPrice: String(snapshot.minPriceFilter ?? 'todos'),
    price: String(snapshot.maxPriceFilter ?? 'todos'),
    area: String(snapshot.minAreaFilter ?? 'todas'),
    suites: String(snapshot.minSuitesFilter ?? 'todas'),
    bathrooms: String(snapshot.minBathroomsFilter ?? 'todos'),
    amenities: snapshot.amenitiesFilter ?? [],
    parking: snapshot.parkingFilter,
    delivery: String(snapshot.deliveryYearFilter ?? 'todas'),
    sort: snapshot.sortBy,
  };
}

export function buildExplorerActivePresets(snapshot: ExplorerSelectionSnapshot) {
  return {
    stage: getStagePreset(snapshot.stageFilter ?? null),
    minPrice: getMinPricePreset(snapshot.minPriceFilter ?? null),
    maxPrice: getMaxPricePreset(snapshot.maxPriceFilter),
    priceRange: formatPriceRangeLabel(snapshot.minPriceFilter ?? null, snapshot.maxPriceFilter),
    price: getPricePresetLabel(snapshot.maxPriceFilter),
    area: getAreaPreset(snapshot.minAreaFilter),
    suites: getSuitesPreset(snapshot.minSuitesFilter ?? null),
    bathrooms: getBathroomsPreset(snapshot.minBathroomsFilter ?? null),
    amenities: (snapshot.amenitiesFilter ?? [])
      .map((slug) => ({ slug, label: getAmenityLabel(slug) }))
      .filter(
        (item): item is { slug: LancamentoAmenitySlug; label: string } => item.label !== null,
      ),
    parking: getParkingPreset(snapshot.parkingFilter),
    delivery: getDeliveryPresetLabel(snapshot.deliveryYearFilter),
  };
}

export function parseOptionalPresetInt(value: string): number | null {
  const numeric = Number.parseInt(value, 10);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

export function parseStageOptionValue(value: string): LancamentoStageSlug | null {
  return VALID_STAGE_VALUES.has(value) ? (value as LancamentoStageSlug) : null;
}

export function parseParkingOptionValue(value: string): LancamentoParkingFilter {
  return VALID_PARKING_VALUES.has(value) ? (value as LancamentoParkingFilter) : 'todas';
}

export function parseSortOptionValue(value: string): LancamentoSortBy {
  return VALID_SORT_VALUES.has(value) ? (value as LancamentoSortBy) : 'relevancia';
}

export const EXPLORER_BREADCRUMBS = [
  { label: 'Início', route: '/' },
  { label: 'Lançamentos' },
] as const;

export type ExplorerPresetOptionKind =
  | 'stage'
  | 'minPrice'
  | 'price'
  | 'area'
  | 'suites'
  | 'bathrooms'
  | 'parking'
  | 'delivery'
  | 'sort';

export interface ExplorerPresetSetterTarget {
  minPriceFilter?(): number | null;
  maxPriceFilter?(): number | null;
  setStageFilter?(value: LancamentoStageSlug | null): void;
  setMinPriceFilter?(value: number | null): void;
  setMaxPriceFilter(value: number | null): void;
  setMinAreaFilter(value: number | null): void;
  setMinSuitesFilter?(value: number | null): void;
  setMinBathroomsFilter?(value: number | null): void;
  setParkingFilter(value: LancamentoParkingFilter): void;
  setDeliveryYearFilter(value: number | null): void;
  setSortBy(value: LancamentoSortBy): void;
}

export function applyExplorerPresetOption(
  service: ExplorerPresetSetterTarget,
  kind: ExplorerPresetOptionKind,
  value: string,
) {
  switch (kind) {
    case 'stage': {
      const estagio = parseStageOptionValue(value);
      service.setStageFilter?.(estagio);
      return { estagio };
    }
    case 'minPrice': {
      const rawMin = value === 'todos' ? null : parseOptionalPresetInt(value);
      const currentMax = service.maxPriceFilter?.() ?? null;
      const { minPrice, maxPrice } = normalizePriceRange(rawMin, currentMax, 'min');
      service.setMinPriceFilter?.(minPrice);
      if (maxPrice !== currentMax) {
        service.setMaxPriceFilter(maxPrice);
        return { precoMin: minPrice, precoMax: maxPrice };
      }
      return { precoMin: minPrice };
    }
    case 'price': {
      const rawMax = value === 'todos' ? null : parseOptionalPresetInt(value);
      const currentMin = service.minPriceFilter?.() ?? null;
      const { minPrice, maxPrice } = normalizePriceRange(currentMin, rawMax, 'max');
      service.setMaxPriceFilter(maxPrice);
      if (minPrice !== currentMin) {
        service.setMinPriceFilter?.(minPrice);
        return { precoMin: minPrice, precoMax: maxPrice };
      }
      return { precoMax: maxPrice };
    }
    case 'area': {
      const metragemMin = value === 'todas' ? null : parseOptionalPresetInt(value);
      service.setMinAreaFilter(metragemMin);
      return { metragemMin };
    }
    case 'suites': {
      const suites = value === 'todas' ? null : parseOptionalPresetInt(value);
      service.setMinSuitesFilter?.(suites);
      return { suites };
    }
    case 'bathrooms': {
      const banhos = value === 'todos' ? null : parseOptionalPresetInt(value);
      service.setMinBathroomsFilter?.(banhos);
      return { banhos };
    }
    case 'parking': {
      const vagas = parseParkingOptionValue(value);
      service.setParkingFilter(vagas);
      return { vagas };
    }
    case 'delivery': {
      const entrega = value === 'todas' ? null : parseOptionalPresetInt(value);
      service.setDeliveryYearFilter(entrega);
      return { entrega };
    }
    case 'sort': {
      const ordenar = parseSortOptionValue(value);
      service.setSortBy(ordenar);
      return { ordenar };
    }
  }
}
