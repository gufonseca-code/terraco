import {
  type LancamentoParkingFilter,
  type LancamentoSortBy,
} from '../../core/lancamentos.helpers';
import { type FilterDropdownOption } from '../shared/filter-dropdown.component';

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

export const PRICE_MAX_PRESETS = [
  { value: '350000', numericValue: 350_000, label: 'Até R$ 350 mil' },
  { value: '500000', numericValue: 500_000, label: 'Até R$ 500 mil' },
  { value: '700000', numericValue: 700_000, label: 'Até R$ 700 mil' },
  { value: '1000000', numericValue: 1_000_000, label: 'Até R$ 1 milhão' },
] as const;

export const AREA_MIN_PRESETS = [
  { value: '30', numericValue: 30, label: '30 m² ou mais', shortLabel: '30 m²+' },
  { value: '45', numericValue: 45, label: '45 m² ou mais', shortLabel: '45 m²+' },
  { value: '50', numericValue: 50, label: '50 m² ou mais', shortLabel: '50 m²+' },
  { value: '70', numericValue: 70, label: '70 m² ou mais', shortLabel: '70 m²+' },
  { value: '100', numericValue: 100, label: '100 m² ou mais', shortLabel: '100 m²+' },
] as const;

export const PARKING_PRESETS: readonly {
  readonly value: LancamentoParkingFilter;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { value: 'todas', label: 'Qualquer vaga', shortLabel: 'Todas' },
  { value: 'com-vaga', label: 'Vaga inclusa', shortLabel: 'Vaga inclusa' },
  {
    value: 'com-vaga-ou-opcional',
    label: 'Vaga inclusa ou opcional',
    shortLabel: 'Inclusa ou opcional',
  },
  { value: '2-ou-mais', label: '2 ou mais vagas', shortLabel: '2+ vagas' },
] as const;

export const DELIVERY_YEAR_PRESETS = [
  { value: '2028', numericValue: 2028, label: 'Até 2028' },
  { value: '2029', numericValue: 2029, label: 'Até 2029' },
  { value: '2030', numericValue: 2030, label: 'Até 2030' },
] as const;

export const SORT_OPTIONS: readonly {
  readonly value: LancamentoSortBy;
  readonly label: string;
}[] = [
  { value: 'relevancia', label: 'Relevância' },
  { value: 'menor-preco', label: 'Menor preço' },
  { value: 'maior-preco', label: 'Maior preço' },
  { value: 'maior-metragem', label: 'Maior metragem' },
  { value: 'entrega-proxima', label: 'Entrega mais próxima' },
] as const;

export const PRICE_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todos', label: 'Qualquer preço' },
  ...PRICE_MAX_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const AREA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer metragem' },
  ...AREA_MIN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const PARKING_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = PARKING_PRESETS.map(
  (preset) => ({ value: preset.value, label: preset.label }),
);

export const DELIVERY_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = [
  { value: 'todas', label: 'Qualquer entrega' },
  ...DELIVERY_YEAR_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
];

export const SORT_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = SORT_OPTIONS.map(
  (option) => ({
    value: option.value,
    label: option.label,
  }),
);

export const VALID_PRICE_MAX = new Set<number>(
  PRICE_MAX_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_AREA_MIN = new Set<number>(
  AREA_MIN_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_DELIVERY_YEARS = new Set<number>(
  DELIVERY_YEAR_PRESETS.map((preset) => preset.numericValue),
);
export const VALID_PARKING_VALUES = new Set<string>(PARKING_PRESETS.map((preset) => preset.value));
export const VALID_SORT_VALUES = new Set<string>(SORT_OPTIONS.map((option) => option.value));

export function getPricePresetLabel(maxPrice: number | null): string | null {
  return PRICE_MAX_PRESETS.find((preset) => preset.numericValue === maxPrice)?.label ?? null;
}

export function getAreaPreset(minArea: number | null) {
  return AREA_MIN_PRESETS.find((preset) => preset.numericValue === minArea) ?? null;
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
  'q' | 'bairro' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'objetivo';

export interface ActiveFilterChip {
  readonly key: ActiveFilterChipKey;
  readonly visibleLabel: string;
}

export interface ActiveFilterChipState extends ExplorerSelectionSnapshot {
  readonly searchQuery: string;
  readonly objetivoFilter: string | null;
}

export function buildActiveFilterChips(state: ActiveFilterChipState): readonly ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  const activeSearch = state.searchQuery.trim();
  if (activeSearch) chips.push({ key: 'q', visibleLabel: `Busca: ${activeSearch}` });
  const activeBairro = state.bairroFilter.trim();
  if (activeBairro) chips.push({ key: 'bairro', visibleLabel: `Bairro: ${activeBairro}` });
  if (state.tipologiaFilter !== 'Todas') {
    chips.push({ key: 'tipologia', visibleLabel: `Tipologia: ${state.tipologiaFilter}` });
  }
  const activePrice = getPricePresetLabel(state.maxPriceFilter);
  if (activePrice) chips.push({ key: 'price', visibleLabel: `Preço: ${activePrice}` });
  const activeArea = getAreaPreset(state.minAreaFilter);
  if (activeArea) chips.push({ key: 'area', visibleLabel: `Metragem: ${activeArea.shortLabel}` });
  const activeParking = getParkingPreset(state.parkingFilter);
  if (activeParking) {
    chips.push({ key: 'parking', visibleLabel: `Vagas: ${activeParking.shortLabel}` });
  }
  const activeDelivery = getDeliveryPresetLabel(state.deliveryYearFilter);
  if (activeDelivery) chips.push({ key: 'delivery', visibleLabel: `Entrega: ${activeDelivery}` });
  if (state.objetivoFilter) {
    chips.push({ key: 'objetivo', visibleLabel: `Objetivo: ${state.objetivoFilter}` });
  }
  return chips;
}

export interface ActiveFilterChipTarget {
  selectTipologia(tipologia: string): void;
  clearBairro(): void;
  clearSearchQuery(): void;
  selectPriceOption(value: string): void;
  selectAreaOption(value: string): void;
  selectParkingOption(value: string): void;
  selectDeliveryOption(value: string): void;
  clearObjetivo(): void;
}

export function applyActiveFilterChipDismissal(
  key: ActiveFilterChipKey,
  target: ActiveFilterChipTarget,
): void {
  const handlers: Record<ActiveFilterChipKey, () => void> = {
    q: () => target.clearSearchQuery(),
    bairro: () => target.clearBairro(),
    tipologia: () => target.selectTipologia('Todas'),
    price: () => target.selectPriceOption('todos'),
    area: () => target.selectAreaOption('todas'),
    parking: () => target.selectParkingOption('todas'),
    delivery: () => target.selectDeliveryOption('todas'),
    objetivo: () => target.clearObjetivo(),
  };
  handlers[key]();
}

export const EXPLORER_DROPDOWN_OPTIONS = {
  tipologia: TIPOLOGIA_DROPDOWN_OPTIONS,
  price: PRICE_DROPDOWN_OPTIONS,
  area: AREA_DROPDOWN_OPTIONS,
  parking: PARKING_DROPDOWN_OPTIONS,
  delivery: DELIVERY_DROPDOWN_OPTIONS,
  sort: SORT_DROPDOWN_OPTIONS,
} as const;

export function resolveExplorerFocusFallback(
  doc: Document,
  mobileTrigger: HTMLElement | null | undefined,
): HTMLElement | null {
  if (mobileTrigger && mobileTrigger.getClientRects().length > 0) {
    return mobileTrigger;
  }
  return doc.getElementById('explorer-search');
}

export interface ExplorerSelectionSnapshot {
  readonly bairroFilter: string;
  readonly tipologiaFilter: string;
  readonly maxPriceFilter: number | null;
  readonly minAreaFilter: number | null;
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
    price: String(snapshot.maxPriceFilter ?? 'todos'),
    area: String(snapshot.minAreaFilter ?? 'todas'),
    parking: snapshot.parkingFilter,
    delivery: String(snapshot.deliveryYearFilter ?? 'todas'),
    sort: snapshot.sortBy,
  };
}

export function buildExplorerActivePresets(snapshot: ExplorerSelectionSnapshot) {
  return {
    price: getPricePresetLabel(snapshot.maxPriceFilter),
    area: getAreaPreset(snapshot.minAreaFilter),
    parking: getParkingPreset(snapshot.parkingFilter),
    delivery: getDeliveryPresetLabel(snapshot.deliveryYearFilter),
  };
}

export function parseOptionalPresetInt(value: string): number | null {
  const numeric = Number.parseInt(value, 10);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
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

export type ExplorerPresetOptionKind = 'price' | 'area' | 'parking' | 'delivery' | 'sort';

export interface ExplorerPresetSetterTarget {
  setMaxPriceFilter(value: number | null): void;
  setMinAreaFilter(value: number | null): void;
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
    case 'price': {
      const precoMax = value === 'todos' ? null : parseOptionalPresetInt(value);
      service.setMaxPriceFilter(precoMax);
      return { precoMax };
    }
    case 'area': {
      const metragemMin = value === 'todas' ? null : parseOptionalPresetInt(value);
      service.setMinAreaFilter(metragemMin);
      return { metragemMin };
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
