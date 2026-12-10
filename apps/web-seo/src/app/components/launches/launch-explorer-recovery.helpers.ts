import { type BairroSummary } from '../../core/bairros.types';
import { normalizeSearchText } from '../../core/format.utils';
import {
  type GeoBounds,
  type LancamentoFilterOptions,
  type LancamentoParkingFilter,
  type LancamentoSummary,
  expandRegiaoKeywords,
  filterLancamentos,
  rankLancamentosByObjetivo,
} from '../../core/lancamentos.helpers';
import { resolveBairroInventory } from '../../pages/bairros-index.helpers';
import {
  getAreaPreset,
  getDeliveryPresetLabel,
  getParkingPreset,
  getPricePresetLabel,
} from './launch-explorer-presets.helpers';

export type FilterRelaxationKey =
  | 'tipologia'
  | 'bairro'
  | 'q'
  | 'activeFilter'
  | 'maxPrice'
  | 'minArea'
  | 'parking'
  | 'deliveryYear'
  | 'bounds';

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
  readonly maxPriceFilter?: number | null;
  readonly minAreaFilter?: number | null;
  readonly parkingFilter?: LancamentoParkingFilter;
  readonly deliveryYearFilter?: number | null;
  readonly boundsFilter?: GeoBounds | null;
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
    maxPriceFilter = null,
    minAreaFilter = null,
    parkingFilter = 'todas',
    deliveryYearFilter = null,
    boundsFilter = null,
  } = input;
  const trimmedQuery = searchQuery.trim();
  const trimmedBairro = bairroFilter.trim();
  const trimmedTipologia = tipologiaFilter.trim();
  const trimmedActiveFilter = activeFilter.trim();
  const baseOptions: LancamentoFilterOptions = {
    maxPrice: maxPriceFilter,
    minArea: minAreaFilter,
    parking: parkingFilter,
    deliveryYear: deliveryYearFilter,
    bounds: boundsFilter,
  };
  const options: FilterRelaxationOption[] = [];

  const pushIfMatches = (key: FilterRelaxationKey, label: string, count: number): void => {
    if (count > 0) {
      options.push({ key, label, count, countLabel: formatLaunchCountLabel(count) });
    }
  };

  if (trimmedTipologia && normalizeSearchText(trimmedTipologia) !== 'todas') {
    pushIfMatches(
      'tipologia',
      `Remover tipologia: ${trimmedTipologia}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        'Todas',
        objetivoFilter,
        trimmedBairro,
        baseOptions,
      ).length,
    );
  }

  if (trimmedBairro && normalizeSearchText(trimmedBairro) !== 'todos') {
    pushIfMatches(
      'bairro',
      `Remover bairro: ${trimmedBairro}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        '',
        baseOptions,
      ).length,
    );
  }

  if (trimmedQuery) {
    pushIfMatches(
      'q',
      `Remover busca: ${trimmedQuery}`,
      filterLancamentos(
        '',
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        baseOptions,
      ).length,
    );
  }

  if (trimmedActiveFilter && normalizeSearchText(trimmedActiveFilter) !== 'todos') {
    pushIfMatches(
      'activeFilter',
      `Remover filtro: ${trimmedActiveFilter}`,
      filterLancamentos(
        trimmedQuery,
        'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        baseOptions,
      ).length,
    );
  }

  const priceLabel = getPricePresetLabel(maxPriceFilter);
  if (maxPriceFilter !== null && priceLabel) {
    pushIfMatches(
      'maxPrice',
      `Remover preço: ${priceLabel}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        { ...baseOptions, maxPrice: null },
      ).length,
    );
  }

  const areaPreset = getAreaPreset(minAreaFilter);
  if (minAreaFilter !== null && areaPreset) {
    pushIfMatches(
      'minArea',
      `Remover metragem: ${areaPreset.shortLabel}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        { ...baseOptions, minArea: null },
      ).length,
    );
  }

  const parkingPreset = getParkingPreset(parkingFilter);
  if (parkingFilter !== 'todas' && parkingPreset) {
    pushIfMatches(
      'parking',
      `Remover vagas: ${parkingPreset.shortLabel}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        { ...baseOptions, parking: 'todas' },
      ).length,
    );
  }

  const deliveryLabel = getDeliveryPresetLabel(deliveryYearFilter);
  if (deliveryYearFilter !== null && deliveryLabel) {
    pushIfMatches(
      'deliveryYear',
      `Remover entrega: ${deliveryLabel}`,
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        { ...baseOptions, deliveryYear: null },
      ).length,
    );
  }

  if (boundsFilter !== null) {
    pushIfMatches(
      'bounds',
      'Remover área do mapa',
      filterLancamentos(
        trimmedQuery,
        trimmedActiveFilter || 'Todos',
        items,
        trimmedTipologia || 'Todas',
        objetivoFilter,
        trimmedBairro,
        { ...baseOptions, bounds: null },
      ).length,
    );
  }

  return options;
}

export interface ExplorerRelaxationTarget {
  selectTipologia(tipologia: string): void;
  clearBairro(): void;
  clearSearchQuery(): void;
  selectPriceOption(value: string): void;
  selectAreaOption(value: string): void;
  selectParkingOption(value: string): void;
  selectDeliveryOption(value: string): void;
  clearBoundsFilter(): void;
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
    bounds: () => target.clearBoundsFilter(),
  };
  handlers[key]();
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
