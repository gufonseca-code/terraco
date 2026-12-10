import { type BairroSummary } from '../../core/bairros.types';
import { normalizeSearchText } from '../../core/format.utils';
import {
  type LancamentoAmenitySlug,
  type LancamentoFilterOptions,
  type LancamentoParkingFilter,
  type LancamentoStageSlug,
  type LancamentoSummary,
  expandRegiaoKeywords,
  filterLancamentos,
  rankLancamentosByObjetivo,
} from '../../core/lancamentos.helpers';
import { resolveBairroInventory } from '../../pages/bairros-index.helpers';
import {
  getAmenityLabel,
  getAreaPreset,
  getBathroomsPreset,
  getDeliveryPresetLabel,
  getMinPricePreset,
  getParkingPreset,
  getPricePresetLabel,
  getStagePreset,
  getSuitesPreset,
} from './launch-explorer-presets.helpers';

export type FilterRelaxationKey =
  | 'tipologia'
  | 'bairro'
  | 'q'
  | 'activeFilter'
  | 'stage'
  | 'minPrice'
  | 'maxPrice'
  | 'minArea'
  | 'minSuites'
  | 'minBathrooms'
  | 'parking'
  | 'deliveryYear'
  | `amenity:${LancamentoAmenitySlug}`;

export interface FilterRelaxationOption {
  readonly key: FilterRelaxationKey;
  readonly label: string;
  readonly count: number;
  readonly countLabel: string;
}

export const MAX_NEARBY_RECOVERY_LAUNCHES = 3;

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
  readonly stageFilter?: LancamentoStageSlug | null;
  readonly minPriceFilter?: number | null;
  readonly maxPriceFilter?: number | null;
  readonly minAreaFilter?: number | null;
  readonly minSuitesFilter?: number | null;
  readonly minBathroomsFilter?: number | null;
  readonly amenitiesFilter?: readonly LancamentoAmenitySlug[];
  readonly parkingFilter?: LancamentoParkingFilter;
  readonly deliveryYearFilter?: number | null;
}

export function computeFilterRelaxationOptions(
  input: RelaxationComputationInput,
): readonly FilterRelaxationOption[] {
  const {
    items,
    searchQuery,
    bairroFilter,
    activeFilter,
    tipologiaFilter,
    objetivoFilter,
    stageFilter = null,
    minPriceFilter = null,
    maxPriceFilter = null,
    minAreaFilter = null,
    minSuitesFilter = null,
    minBathroomsFilter = null,
    amenitiesFilter = [],
    parkingFilter = 'todas',
    deliveryYearFilter = null,
  } = input;
  const trimmedQuery = searchQuery.trim();
  const trimmedBairro = bairroFilter.trim();
  const trimmedTipologia = tipologiaFilter.trim();
  const trimmedActiveFilter = activeFilter.trim();
  const baseOptions: LancamentoFilterOptions = {
    stage: stageFilter,
    minPrice: minPriceFilter,
    maxPrice: maxPriceFilter,
    minArea: minAreaFilter,
    minSuites: minSuitesFilter,
    minBathrooms: minBathroomsFilter,
    amenities: amenitiesFilter,
    parking: parkingFilter,
    deliveryYear: deliveryYearFilter,
  };
  const options: FilterRelaxationOption[] = [];

  const pushIfMatches = (key: FilterRelaxationKey, label: string, count: number): void => {
    if (count > 0) {
      options.push({ key, label, count, countLabel: formatLaunchCountLabel(count) });
    }
  };

  const activeFilterValue = trimmedActiveFilter || 'Todos';
  const tipologiaValue = trimmedTipologia || 'Todas';
  const countWith = (
    overrides: Partial<typeof baseOptions> = {},
    query = trimmedQuery,
    active = activeFilterValue,
    tipologia = tipologiaValue,
    objetivo = objetivoFilter,
    bairro = trimmedBairro,
  ): number =>
    filterLancamentos(query, active, items, tipologia, objetivo, bairro, {
      ...baseOptions,
      ...overrides,
    }).length;

  if (trimmedTipologia && normalizeSearchText(trimmedTipologia) !== 'todas') {
    pushIfMatches(
      'tipologia',
      `Remover tipologia: ${trimmedTipologia}`,
      countWith({}, trimmedQuery, activeFilterValue, 'Todas'),
    );
  }
  if (trimmedBairro && normalizeSearchText(trimmedBairro) !== 'todos') {
    pushIfMatches(
      'bairro',
      `Remover bairro: ${trimmedBairro}`,
      countWith({}, trimmedQuery, activeFilterValue, tipologiaValue, objetivoFilter, ''),
    );
  }
  if (trimmedQuery) {
    pushIfMatches('q', `Remover busca: ${trimmedQuery}`, countWith({}, ''));
  }
  if (trimmedActiveFilter && normalizeSearchText(trimmedActiveFilter) !== 'todos') {
    pushIfMatches(
      'activeFilter',
      `Remover filtro: ${trimmedActiveFilter}`,
      countWith({}, trimmedQuery, 'Todos'),
    );
  }

  const stagePreset = getStagePreset(stageFilter);
  if (stageFilter !== null && stagePreset) {
    pushIfMatches(
      'stage',
      `Remover estágio: ${stagePreset.shortLabel}`,
      countWith({ stage: null }),
    );
  }

  const minPricePreset = getMinPricePreset(minPriceFilter);
  if (minPriceFilter !== null && minPricePreset) {
    pushIfMatches(
      'minPrice',
      `Remover preço mín.: ${minPricePreset.shortLabel}`,
      countWith({ minPrice: null }),
    );
  }

  const priceLabel = getPricePresetLabel(maxPriceFilter);
  if (maxPriceFilter !== null && priceLabel) {
    pushIfMatches('maxPrice', `Remover preço: ${priceLabel}`, countWith({ maxPrice: null }));
  }

  const areaPreset = getAreaPreset(minAreaFilter);
  if (minAreaFilter !== null && areaPreset) {
    pushIfMatches(
      'minArea',
      `Remover metragem: ${areaPreset.shortLabel}`,
      countWith({ minArea: null }),
    );
  }

  const suitesPreset = getSuitesPreset(minSuitesFilter);
  if (minSuitesFilter !== null && suitesPreset) {
    pushIfMatches(
      'minSuites',
      `Remover suítes: ${suitesPreset.shortLabel}`,
      countWith({ minSuites: null }),
    );
  }

  const bathroomsPreset = getBathroomsPreset(minBathroomsFilter);
  if (minBathroomsFilter !== null && bathroomsPreset) {
    pushIfMatches(
      'minBathrooms',
      `Remover banheiros: ${bathroomsPreset.shortLabel}`,
      countWith({ minBathrooms: null }),
    );
  }

  const parkingPreset = getParkingPreset(parkingFilter);
  if (parkingFilter !== 'todas' && parkingPreset) {
    pushIfMatches(
      'parking',
      `Remover vagas: ${parkingPreset.shortLabel}`,
      countWith({ parking: 'todas' }),
    );
  }

  const deliveryLabel = getDeliveryPresetLabel(deliveryYearFilter);
  if (deliveryYearFilter !== null && deliveryLabel) {
    pushIfMatches(
      'deliveryYear',
      `Remover entrega: ${deliveryLabel}`,
      countWith({ deliveryYear: null }),
    );
  }

  for (const amenity of amenitiesFilter) {
    const amenityLabel = getAmenityLabel(amenity);
    if (!amenityLabel) continue;
    pushIfMatches(
      `amenity:${amenity}`,
      `Remover comodidade: ${amenityLabel}`,
      countWith({ amenities: amenitiesFilter.filter((slug) => slug !== amenity) }),
    );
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
