import { type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import {
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoSummary,
} from '../../core';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import {
  type ExplorerFilterSnapshot,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  type ParsedExplorerQueryParams,
  buildExplorerActivePresets,
  buildExplorerSelectedValues,
  buildMergedExplorerQueryParams,
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
  getSortOptionLabel,
  parseExplorerQueryParams,
  promoteNeighborhoodQueryParam,
  resolveNearbyRecoveryLaunches,
} from './launch-explorer.helpers';
import { resolveExplorerFocusFallback } from './launch-explorer-presets.helpers';

export const EMPTY_SHEET_QUERY_UPDATES: ExplorerQueryParamUpdates = {
  bairro: '',
  tipologia: '',
  precoMax: null,
  metragemMin: null,
  vagas: 'todas',
  entrega: null,
};

export const EMPTY_EXPLORER_QUERY_UPDATES: ExplorerQueryParamUpdates = {
  q: '',
  ...EMPTY_SHEET_QUERY_UPDATES,
  objetivo: '',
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

export interface ExplorerSheetFilterService {
  setBairroFilter(v: string): void;
  setTipologiaFilter(v: string): void;
  setMaxPriceFilter(v: number | null): void;
  setMinAreaFilter(v: number | null): void;
  setParkingFilter(v: LancamentoParkingFilter): void;
  setDeliveryYearFilter(v: number | null): void;
}

export interface ExplorerParamsService extends ExplorerSheetFilterService {
  setSearchQuery(v: string): void;
  setObjetivoFilter(v: string | null): void;
  setSortBy(v: LancamentoSortBy): void;
}

export function resetExplorerSheetFilters(service: ExplorerSheetFilterService): void {
  service.setBairroFilter('');
  service.setTipologiaFilter('Todas');
  service.setMaxPriceFilter(null);
  service.setMinAreaFilter(null);
  service.setParkingFilter('todas');
  service.setDeliveryYearFilter(null);
}

export function applyExplorerParamsToService(
  service: ExplorerParamsService,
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

export interface DebouncedTask {
  schedule(callback: () => void, delayMs: number): void;
  cancel(): void;
  isPending(): boolean;
}

export function createDebouncedTask(): DebouncedTask {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule(callback: () => void, delayMs: number): void {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        callback();
      }, delayMs);
    },
    cancel(): void {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    isPending(): boolean {
      return timer !== null;
    },
  };
}

export function applyExplorerQueryParamSync(
  map: ParamMap,
  service: ExplorerParamsService & { searchQuery(): string },
  state: {
    currentInput: string;
    pendingSyncedQ: string | null;
    hasPendingDebounce: boolean;
    suppressInboundPromotion: boolean;
    knownNeighborhoodNames: readonly string[];
  },
): {
  parsed: ParsedExplorerQueryParams;
  promoted: boolean;
  nextPendingSyncedQ: string | null;
  shouldOverwriteInput: boolean;
} {
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } = state.suppressInboundPromotion
    ? { params: rawParsed, promoted: false }
    : promoteNeighborhoodQueryParam(rawParsed, state.knownNeighborhoodNames);
  const isEcho = state.pendingSyncedQ !== null && parsed.q === state.pendingSyncedQ;
  const nextPendingSyncedQ = isEcho ? null : state.pendingSyncedQ;
  const preserveInput =
    (isEcho && state.hasPendingDebounce) || state.currentInput.trim() === parsed.q;

  applyExplorerParamsToService(
    service,
    preserveInput ? { ...parsed, q: service.searchQuery() } : parsed,
  );
  return { parsed, promoted, nextPendingSyncedQ, shouldOverwriteInput: !preserveInput };
}

export function closeDropdownStates<K extends string>(
  menus: Readonly<Record<K, WritableSignal<boolean>>>,
  except?: K,
): void {
  for (const key of Object.keys(menus) as K[]) {
    if (key !== except) menus[key].set(false);
  }
}

export function restoreDismissedChipFocus(
  document: Document,
  chips: readonly HTMLButtonElement[],
  removedIndex: number,
  mobileTrigger?: HTMLButtonElement,
): void {
  focusAdjacentOrFallback(chips, removedIndex, () =>
    resolveExplorerFocusFallback(document, mobileTrigger),
  );
}

export function navigateExplorerQueryParams(
  router: Router,
  route: ActivatedRoute,
  ctx: {
    snapshot: ExplorerFilterSnapshot;
    searchInput: string;
    viewMode: ExplorerViewMode;
    updates: ExplorerQueryParamUpdates;
    setPendingQ: (q: string | null) => void;
    getPendingQ: () => string | null;
  },
): Promise<boolean> {
  const queryParams = buildMergedExplorerQueryParams(
    ctx.snapshot,
    ctx.searchInput,
    ctx.viewMode,
    ctx.updates,
  );
  const syncedQ = queryParams['q'] ?? '';
  ctx.setPendingQ(syncedQ);
  return router
    .navigate([], {
      relativeTo: route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
    .finally(() => {
      if (ctx.getPendingQ() === syncedQ) ctx.setPendingQ(null);
    });
}

export function buildExplorerDropdownLabels(
  selected: ReturnType<typeof buildExplorerSelectedValues>,
  presets: ReturnType<typeof buildExplorerActivePresets>,
  sortBy: LancamentoSortBy,
): {
  neighborhood: string;
  tipologia: string;
  price: string;
  area: string;
  parking: string;
  delivery: string;
  sort: string;
} {
  return {
    neighborhood: `Bairro: ${selected.neighborhood}`,
    tipologia: `Tipologia: ${selected.tipologia}`,
    price: `Preço: ${presets.price ?? 'Todos'}`,
    area: `Metragem: ${presets.area?.shortLabel ?? 'Todas'}`,
    parking: `Vagas: ${presets.parking?.shortLabel ?? 'Todas'}`,
    delivery: `Entrega: ${presets.delivery ?? 'Todas'}`,
    sort: `Ordenar: ${getSortOptionLabel(sortBy)}`,
  };
}

export function applyExplorerNeighborhoodSelection(
  service: {
    setActiveFilter(v: string): void;
    setBairroFilter(v: string): void;
    setSearchQuery(v: string): void;
    searchQuery(): string;
  },
  searchInput: WritableSignal<string>,
  bairro: string,
  knownNeighborhoodNames: readonly string[],
  lancamentos: readonly LancamentoSummary[],
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  const activeQuery = searchInput().trim() || service.searchQuery().trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    knownNeighborhoodNames,
    lancamentos,
  );
  service.setActiveFilter('Todos');
  service.setBairroFilter(trimmed);
  if (shouldClearQuery) {
    searchInput.set('');
    service.setSearchQuery('');
    return { bairro: trimmed, q: '' };
  }
  return { bairro: trimmed };
}

export function applyExplorerAutocompleteLaunch(
  service: {
    setActiveFilter(v: string): void;
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
    bairroFilter(): string;
  },
  searchInput: WritableSignal<string>,
  launch: LaunchSuggestion,
): ExplorerQueryParamUpdates {
  const trimmedName = launch.name.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  const clearBairro = doesLaunchConflictWithBairro(service.bairroFilter(), launch.bairro);
  if (clearBairro) service.setBairroFilter('');
  return clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName };
}

export function applyExplorerSearchSubmitted(
  service: { setActiveFilter(v: string): void; setSearchQuery(v: string): void },
  searchInput: WritableSignal<string>,
  term: string,
): ExplorerQueryParamUpdates {
  const trimmed = term.trim();
  searchInput.set(trimmed);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmed);
  return { q: trimmed };
}

export function applyExplorerAutocompleteNeighborhood(
  service: {
    setActiveFilter(v: string): void;
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
  bairro: string,
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  searchInput.set('');
  service.setActiveFilter('Todos');
  service.setSearchQuery('');
  service.setBairroFilter(trimmed);
  return { q: '', bairro: trimmed };
}

export function resolveExplorerNearbyRecovery(
  service: {
    filteredLancamentos(): readonly LancamentoSummary[];
    isLoadingList(): boolean;
    listError?: () => boolean;
    lancamentos(): readonly LancamentoSummary[];
    objetivoFilter(): string | null;
  },
  bairros: Parameters<typeof resolveNearbyRecoveryLaunches>[0]['bairros'],
  matchedBairro: Parameters<typeof resolveNearbyRecoveryLaunches>[0]['matchedBairro'],
  relaxationOptionCount: number,
): ReturnType<typeof resolveNearbyRecoveryLaunches> {
  if (
    service.filteredLancamentos().length > 0 ||
    service.isLoadingList() ||
    service.listError?.()
  ) {
    return [];
  }
  return resolveNearbyRecoveryLaunches({
    matchedBairro,
    bairros,
    allLaunches: service.lancamentos(),
    objetivoFilter: service.objetivoFilter(),
    relaxationOptionCount,
  });
}
