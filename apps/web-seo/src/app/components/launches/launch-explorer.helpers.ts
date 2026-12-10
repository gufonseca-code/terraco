import { type ParamMap } from '@angular/router';
import {
  type BairroSummary,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
} from '../../core';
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
  { value: 'com-vaga', label: 'Com vaga', shortLabel: 'Com vaga' },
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

const VALID_PRICE_MAX = new Set<number>(PRICE_MAX_PRESETS.map((preset) => preset.numericValue));
const VALID_AREA_MIN = new Set<number>(AREA_MIN_PRESETS.map((preset) => preset.numericValue));
const VALID_DELIVERY_YEARS = new Set<number>(
  DELIVERY_YEAR_PRESETS.map((preset) => preset.numericValue),
);
const VALID_PARKING_VALUES = new Set<string>(PARKING_PRESETS.map((preset) => preset.value));
const VALID_SORT_VALUES = new Set<string>(SORT_OPTIONS.map((option) => option.value));

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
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
  readonly precoMax?: number | null;
  readonly metragemMin?: number | null;
  readonly vagas?: LancamentoParkingFilter;
  readonly entrega?: number | null;
  readonly ordenar?: LancamentoSortBy;
}

function parseAllowedInteger(raw: string | null, allowed: ReadonlySet<number>): number | null {
  const trimmed = (raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return allowed.has(parsed) ? parsed : null;
}

export function parseExplorerQueryParams(map: ParamMap): ParsedExplorerQueryParams {
  const q = (map.get('q') ?? '').trim();
  const bairro = (map.get('bairro') ?? '').trim();
  const tipologia = (map.get('tipologia') ?? '').trim() || 'Todas';
  const objetivo = (map.get('objetivo') ?? '').trim() || null;
  const precoMax = parseAllowedInteger(map.get('precoMax'), VALID_PRICE_MAX);
  const metragemMin = parseAllowedInteger(map.get('metragemMin'), VALID_AREA_MIN);
  const rawVagas = (map.get('vagas') ?? '').trim().toLowerCase();
  const vagas: LancamentoParkingFilter = VALID_PARKING_VALUES.has(rawVagas)
    ? (rawVagas as LancamentoParkingFilter)
    : 'todas';
  const entrega = parseAllowedInteger(map.get('entrega'), VALID_DELIVERY_YEARS);
  const rawOrdenar = (map.get('ordenar') ?? '').trim().toLowerCase();
  const ordenar: LancamentoSortBy = VALID_SORT_VALUES.has(rawOrdenar)
    ? (rawOrdenar as LancamentoSortBy)
    : 'relevancia';

  return { q, bairro, tipologia, objetivo, precoMax, metragemMin, vagas, entrega, ordenar };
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
  if ('precoMax' in updates) {
    queryParams['precoMax'] =
      typeof updates.precoMax === 'number' && VALID_PRICE_MAX.has(updates.precoMax)
        ? String(updates.precoMax)
        : null;
  }
  if ('metragemMin' in updates) {
    queryParams['metragemMin'] =
      typeof updates.metragemMin === 'number' && VALID_AREA_MIN.has(updates.metragemMin)
        ? String(updates.metragemMin)
        : null;
  }
  if ('vagas' in updates) {
    queryParams['vagas'] =
      updates.vagas && updates.vagas !== 'todas' && VALID_PARKING_VALUES.has(updates.vagas)
        ? updates.vagas
        : null;
  }
  if ('entrega' in updates) {
    queryParams['entrega'] =
      typeof updates.entrega === 'number' && VALID_DELIVERY_YEARS.has(updates.entrega)
        ? String(updates.entrega)
        : null;
  }
  if ('ordenar' in updates) {
    queryParams['ordenar'] =
      updates.ordenar && updates.ordenar !== 'relevancia' && VALID_SORT_VALUES.has(updates.ordenar)
        ? updates.ordenar
        : null;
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

export function parseOptionalPresetInt(value: string): number | null {
  const numeric = Number.parseInt(value, 10);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

export function parseParkingOptionValue(value: string): LancamentoParkingFilter {
  return value === 'com-vaga' || value === '2-ou-mais' ? value : 'todas';
}

export function parseSortOptionValue(value: string): LancamentoSortBy {
  return VALID_SORT_VALUES.has(value) ? (value as LancamentoSortBy) : 'relevancia';
}

export function formatExplorerConciergeMessage(term: string): string {
  return term
    ? `Olá! Estava explorando os lançamentos em BH (${term}) e gostaria de conversar sobre opções com esse perfil.`
    : 'Olá! Estava explorando o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
}

export function findMatchedBairroGuide(
  rawQuery: string,
  bairros: readonly BairroSummary[],
): BairroSummary | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  return (
    bairros.find(
      (bairro) =>
        bairro.nome.toLowerCase() === q ||
        bairro.slug === q ||
        bairro.matchBairros.some((match) => match.toLowerCase() === q),
    ) ?? null
  );
}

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

export const DEFAULT_EXPLORER_PARAMS: ParsedExplorerQueryParams = {
  q: '',
  bairro: '',
  tipologia: 'Todas',
  objetivo: null,
  precoMax: null,
  metragemMin: null,
  vagas: 'todas',
  entrega: null,
  ordenar: 'relevancia',
};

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

export function hasActiveExplorerFilters(state: ExplorerFilterSnapshot): boolean {
  return (
    state.searchQuery.trim().length > 0 ||
    state.bairroFilter.trim().length > 0 ||
    state.activeFilter !== 'Todos' ||
    state.tipologiaFilter !== 'Todas' ||
    state.objetivoFilter !== null ||
    state.maxPriceFilter !== null ||
    state.minAreaFilter !== null ||
    state.parkingFilter !== 'todas' ||
    state.deliveryYearFilter !== null ||
    state.sortBy !== 'relevancia'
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
