import { type ParamMap } from '@angular/router';
import { normalizeSearchText } from '../../core/format.utils';
import {
  CANONICAL_AMENITY_SLUGS,
  type LancamentoAmenitySlug,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoStageSlug,
} from '../../core/lancamentos.helpers';
import {
  VALID_AMENITY_VALUES,
  VALID_AREA_MIN,
  VALID_BATHROOMS_MIN,
  VALID_DELIVERY_YEARS,
  VALID_PARKING_VALUES,
  VALID_PRICE_MAX,
  VALID_PRICE_MIN,
  VALID_SORT_VALUES,
  VALID_STAGE_VALUES,
  VALID_SUITES_MIN,
  normalizePriceRange,
} from './launch-explorer-presets.helpers';

export type ExplorerViewMode = 'lista' | 'mapa';

export interface ParsedExplorerQueryParams {
  readonly q: string;
  readonly bairro: string;
  readonly tipologia: string;
  readonly objetivo: string | null;
  readonly visao: ExplorerViewMode;
  readonly estagio: LancamentoStageSlug | null;
  readonly precoMin: number | null;
  readonly precoMax: number | null;
  readonly metragemMin: number | null;
  readonly suites: number | null;
  readonly banhos: number | null;
  readonly comodidades: readonly LancamentoAmenitySlug[];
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
  readonly estagio?: LancamentoStageSlug | null;
  readonly precoMin?: number | null;
  readonly precoMax?: number | null;
  readonly metragemMin?: number | null;
  readonly suites?: number | null;
  readonly banhos?: number | null;
  readonly comodidades?: readonly LancamentoAmenitySlug[];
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

function parseAmenitiesParam(raw: string | null): readonly LancamentoAmenitySlug[] {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return [];
  }
  const selected = new Set<string>();
  for (const token of trimmed.split(',')) {
    const normalized = token.trim().toLowerCase();
    if (VALID_AMENITY_VALUES.has(normalized)) {
      selected.add(normalized);
    }
  }
  return CANONICAL_AMENITY_SLUGS.filter((slug) => selected.has(slug));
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
  const rawVisao = (map.get('visao') ?? '').trim().toLowerCase();
  const visao: ExplorerViewMode = rawVisao === 'mapa' ? 'mapa' : 'lista';
  const rawEstagio = (map.get('estagio') ?? '').trim().toLowerCase();
  const estagio: LancamentoStageSlug | null = VALID_STAGE_VALUES.has(rawEstagio)
    ? (rawEstagio as LancamentoStageSlug)
    : null;
  const rawPrecoMin = parseAllowedInteger(map.get('precoMin'), VALID_PRICE_MIN);
  const rawPrecoMax = parseAllowedInteger(map.get('precoMax'), VALID_PRICE_MAX);
  const { minPrice: precoMin, maxPrice: precoMax } = normalizePriceRange(
    rawPrecoMin,
    rawPrecoMax,
    'min',
  );
  const metragemMin = parseAllowedInteger(map.get('metragemMin'), VALID_AREA_MIN);
  const suites = parseAllowedInteger(map.get('suites'), VALID_SUITES_MIN);
  const banhos = parseAllowedInteger(map.get('banhos'), VALID_BATHROOMS_MIN);
  const comodidades = parseAmenitiesParam(map.get('comodidades'));
  const rawVagas = (map.get('vagas') ?? '').trim().toLowerCase();
  const vagas: LancamentoParkingFilter = VALID_PARKING_VALUES.has(rawVagas)
    ? (rawVagas as LancamentoParkingFilter)
    : 'todas';
  const entrega = parseAllowedInteger(map.get('entrega'), VALID_DELIVERY_YEARS);
  const rawOrdenar = (map.get('ordenar') ?? '').trim().toLowerCase();
  const ordenar: LancamentoSortBy = VALID_SORT_VALUES.has(rawOrdenar)
    ? (rawOrdenar as LancamentoSortBy)
    : 'relevancia';

  return {
    q,
    bairro,
    tipologia,
    objetivo,
    visao,
    estagio,
    precoMin,
    precoMax,
    metragemMin,
    suites,
    banhos,
    comodidades,
    vagas,
    entrega,
    ordenar,
  };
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
  if ('estagio' in updates) {
    queryParams['estagio'] =
      updates.estagio && VALID_STAGE_VALUES.has(updates.estagio) ? updates.estagio : null;
  }
  if ('precoMin' in updates) {
    queryParams['precoMin'] =
      typeof updates.precoMin === 'number' && VALID_PRICE_MIN.has(updates.precoMin)
        ? String(updates.precoMin)
        : null;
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
  if ('suites' in updates) {
    queryParams['suites'] =
      typeof updates.suites === 'number' && VALID_SUITES_MIN.has(updates.suites)
        ? String(updates.suites)
        : null;
  }
  if ('banhos' in updates) {
    queryParams['banhos'] =
      typeof updates.banhos === 'number' && VALID_BATHROOMS_MIN.has(updates.banhos)
        ? String(updates.banhos)
        : null;
  }
  if ('comodidades' in updates) {
    const validSlugs = CANONICAL_AMENITY_SLUGS.filter((slug) =>
      (updates.comodidades ?? []).includes(slug),
    );
    queryParams['comodidades'] = validSlugs.length > 0 ? validSlugs.join(',') : null;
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
  estagio: null,
  precoMin: null,
  precoMax: null,
  metragemMin: null,
  suites: null,
  banhos: null,
  comodidades: [],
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
  estagio: null,
  precoMin: null,
  precoMax: null,
  metragemMin: null,
  suites: null,
  banhos: null,
  comodidades: [],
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
    setStageFilter?(v: LancamentoStageSlug | null): void;
    setMinPriceFilter?(v: number | null): void;
    setMaxPriceFilter(v: number | null): void;
    setMinAreaFilter(v: number | null): void;
    setMinSuitesFilter?(v: number | null): void;
    setMinBathroomsFilter?(v: number | null): void;
    setAmenitiesFilter?(v: readonly LancamentoAmenitySlug[]): void;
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
  service.setStageFilter?.(params.estagio);
  service.setMinPriceFilter?.(params.precoMin);
  service.setMaxPriceFilter(params.precoMax);
  service.setMinAreaFilter(params.metragemMin);
  service.setMinSuitesFilter?.(params.suites);
  service.setMinBathroomsFilter?.(params.banhos);
  service.setAmenitiesFilter?.(params.comodidades);
  service.setParkingFilter(params.vagas);
  service.setDeliveryYearFilter(params.entrega);
  service.setSortBy(params.ordenar);
}
