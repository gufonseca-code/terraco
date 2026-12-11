import { signal, type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import { type BairroSummary, type LancamentoSummary, type LancamentosService } from '../../core';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import {
  type ExplorerFilterSnapshot,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  type FilterRelaxationOption,
  type ParsedExplorerQueryParams,
  applyExplorerParamsToService,
  buildMergedExplorerQueryParams,
  computeFilterRelaxationOptions,
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
  getSortOptionLabel,
  parseExplorerQueryParams,
  promoteNeighborhoodQueryParam,
  resolveNearbyRecoveryLaunches,
} from './launch-explorer.helpers';
import { resolveExplorerFocusFallback } from './launch-explorer-presets.helpers';

export type ExplorerDropdownKey =
  'neighborhood' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'sort';

export function createExplorerDropdownMenus(): Record<
  ExplorerDropdownKey,
  WritableSignal<boolean>
> {
  return {
    neighborhood: signal(false),
    tipologia: signal(false),
    price: signal(false),
    area: signal(false),
    parking: signal(false),
    delivery: signal(false),
    sort: signal(false),
  };
}

export interface ExplorerDropdownLabels {
  readonly neighborhood: string;
  readonly tipologia: string;
  readonly price: string;
  readonly area: string;
  readonly parking: string;
  readonly delivery: string;
  readonly sort: string;
}

export function buildExplorerLabels(
  selectedValues: { readonly neighborhood: string; readonly tipologia: string },
  activePresets: {
    readonly price: string | null;
    readonly area: { readonly shortLabel: string } | null;
    readonly parking: { readonly shortLabel: string } | null;
    readonly delivery: string | null;
  },
  sortBy: Parameters<typeof getSortOptionLabel>[0],
): ExplorerDropdownLabels {
  return {
    neighborhood: `Bairro: ${selectedValues.neighborhood}`,
    tipologia: `Tipologia: ${selectedValues.tipologia}`,
    price: `Preço: ${activePresets.price ?? 'Todos'}`,
    area: `Metragem: ${activePresets.area?.shortLabel ?? 'Todas'}`,
    parking: `Vagas: ${activePresets.parking?.shortLabel ?? 'Todas'}`,
    delivery: `Entrega: ${activePresets.delivery ?? 'Todas'}`,
    sort: `Ordenar: ${getSortOptionLabel(sortBy)}`,
  };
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
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string },
  state: {
    currentInput: string;
    pendingSyncedQ: string | null;
    hasPendingDebounce: boolean;
  },
): {
  parsed: ParsedExplorerQueryParams;
  nextPendingSyncedQ: string | null;
  shouldOverwriteInput: boolean;
} {
  const parsed = parseExplorerQueryParams(map);
  const isEcho = state.pendingSyncedQ !== null && parsed.q === state.pendingSyncedQ;
  const nextPendingSyncedQ = isEcho ? null : state.pendingSyncedQ;
  const preserveInput =
    (isEcho && state.hasPendingDebounce) || state.currentInput.trim() === parsed.q;

  applyExplorerParamsToService(
    service,
    preserveInput ? { ...parsed, q: service.searchQuery() } : parsed,
  );
  return { parsed, nextPendingSyncedQ, shouldOverwriteInput: !preserveInput };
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
  snapshot: ExplorerFilterSnapshot,
  searchInput: string,
  viewMode: ExplorerViewMode,
  updates: ExplorerQueryParamUpdates,
  setPendingQ: (q: string | null) => void,
  getPendingQ: () => string | null,
): Promise<boolean> {
  const queryParams = buildMergedExplorerQueryParams(snapshot, searchInput, viewMode, updates);
  const syncedQ = queryParams['q'] ?? '';
  setPendingQ(syncedQ);
  return router
    .navigate([], {
      relativeTo: route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
    .finally(() => {
      if (getPendingQ() === syncedQ) setPendingQ(null);
    });
}

export function resolveExplorerNeighborhoodSelection(
  bairro: string,
  activeQuery: string,
  knownNeighborhoodNames: readonly string[],
  launches: readonly LancamentoSummary[],
): {
  readonly trimmed: string;
  readonly updates: ExplorerQueryParamUpdates;
  readonly clearQ: boolean;
} {
  const trimmed = bairro.trim();
  const clearQ = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    knownNeighborhoodNames,
    launches,
  );
  return { trimmed, clearQ, updates: clearQ ? { bairro: trimmed, q: '' } : { bairro: trimmed } };
}

export function resolveExplorerLaunchSelection(
  launch: LaunchSuggestion,
  currentBairro: string,
): {
  readonly trimmedName: string;
  readonly clearBairro: boolean;
  readonly updates: ExplorerQueryParamUpdates;
} {
  const trimmedName = launch.name.trim();
  const clearBairro = doesLaunchConflictWithBairro(currentBairro, launch.bairro);
  return {
    trimmedName,
    clearBairro,
    updates: clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName },
  };
}

export function syncExplorerInboundRouteParams(
  map: ParamMap,
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string },
  state: {
    currentInput: string;
    pendingSyncedQ: string | null;
    hasPendingDebounce: boolean;
    suppressInboundPromotion: boolean;
    knownNeighborhoodNames: readonly string[];
  },
): {
  readonly nextPendingSyncedQ: string | null;
  readonly viewMode: ExplorerViewMode;
  readonly nextInput: string | null;
  readonly promotedBairro: string | null;
} {
  const result = applyExplorerQueryParamSync(map, service, state);
  const { params: parsed, promoted } = state.suppressInboundPromotion
    ? { params: result.parsed, promoted: false }
    : promoteNeighborhoodQueryParam(result.parsed, state.knownNeighborhoodNames);
  if (promoted) {
    applyExplorerParamsToService(service, parsed);
    return {
      nextPendingSyncedQ: result.nextPendingSyncedQ,
      viewMode: parsed.visao,
      nextInput: parsed.q,
      promotedBairro: parsed.bairro,
    };
  }
  return {
    nextPendingSyncedQ: result.nextPendingSyncedQ,
    viewMode: parsed.visao,
    nextInput: result.shouldOverwriteInput ? result.parsed.q : null,
    promotedBairro: null,
  };
}

export function computeExplorerRecoveryState(params: {
  readonly hasResults: boolean;
  readonly isLoading: boolean;
  readonly listError: boolean;
  readonly items: readonly LancamentoSummary[];
  readonly snapshot: ExplorerFilterSnapshot;
  readonly matchedBairro: BairroSummary | null;
  readonly bairros: readonly BairroSummary[];
}): {
  readonly relaxationOptions: readonly FilterRelaxationOption[];
  readonly nearbyRecoveryLaunches: readonly LancamentoSummary[];
} {
  if (params.hasResults || params.isLoading || params.listError) {
    return { relaxationOptions: [], nearbyRecoveryLaunches: [] };
  }
  const relaxationOptions = computeFilterRelaxationOptions({
    items: params.items,
    ...params.snapshot,
  });
  const nearbyRecoveryLaunches = resolveNearbyRecoveryLaunches({
    matchedBairro: params.matchedBairro,
    bairros: params.bairros,
    allLaunches: params.items,
    objetivoFilter: params.snapshot.objetivoFilter,
    relaxationOptionCount: relaxationOptions.length,
  });
  return { relaxationOptions, nearbyRecoveryLaunches };
}

export function applyExplorerSearchSubmitted(
  service: Pick<LancamentosService, 'setActiveFilter' | 'setSearchQuery'>,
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
  service: Pick<LancamentosService, 'setActiveFilter' | 'setSearchQuery' | 'setBairroFilter'>,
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

export function applyExplorerAutocompleteLaunch(
  service: Pick<LancamentosService, 'setActiveFilter' | 'setSearchQuery' | 'setBairroFilter'>,
  searchInput: WritableSignal<string>,
  launch: LaunchSuggestion,
  currentBairro: string,
): ExplorerQueryParamUpdates {
  const { trimmedName, clearBairro, updates } = resolveExplorerLaunchSelection(
    launch,
    currentBairro,
  );
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  if (clearBairro) service.setBairroFilter('');
  return updates;
}

export function applyExplorerNeighborhoodSelection(
  service: Pick<LancamentosService, 'setActiveFilter' | 'setSearchQuery' | 'setBairroFilter'>,
  searchInput: WritableSignal<string>,
  bairro: string,
  activeQuery: string,
  knownNeighborhoodNames: readonly string[],
  items: readonly LancamentoSummary[],
): ExplorerQueryParamUpdates {
  const { trimmed, clearQ, updates } = resolveExplorerNeighborhoodSelection(
    bairro,
    activeQuery,
    knownNeighborhoodNames,
    items,
  );
  service.setActiveFilter('Todos');
  service.setBairroFilter(trimmed);
  if (clearQ) {
    searchInput.set('');
    service.setSearchQuery('');
  }
  return updates;
}

export function clearExplorerBairro(
  service: Pick<LancamentosService, 'setBairroFilter'>,
): ExplorerQueryParamUpdates {
  service.setBairroFilter('');
  return { bairro: '' };
}

export function clearExplorerSearchQuery(
  service: Pick<LancamentosService, 'setSearchQuery'>,
  searchInput: WritableSignal<string>,
): ExplorerQueryParamUpdates {
  searchInput.set('');
  service.setSearchQuery('');
  return { q: '' };
}

export function applyExplorerTipologia(
  service: Pick<LancamentosService, 'setTipologiaFilter'>,
  tipologia: string,
): ExplorerQueryParamUpdates {
  const next = tipologia.trim() || 'Todas';
  service.setTipologiaFilter(next);
  return { tipologia: next === 'Todas' ? '' : next };
}

export function clearExplorerObjetivo(
  service: Pick<LancamentosService, 'setObjetivoFilter'>,
): ExplorerQueryParamUpdates {
  service.setObjetivoFilter(null);
  return { objetivo: '' };
}
