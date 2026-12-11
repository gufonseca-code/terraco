import { signal, type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import { type BairroSummary } from '../../core/bairros.types';
import { type LancamentoSortBy, type LancamentoSummary } from '../../core/lancamentos.helpers';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import {
  type ExplorerFilterSnapshot,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  type ParsedExplorerQueryParams,
  applyExplorerParamsToService,
  buildMergedExplorerQueryParams,
  parseExplorerQueryParams,
} from './launch-explorer.helpers';
import {
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
  promoteNeighborhoodQueryParam,
  resolveKnownNeighborhoodName,
} from './launch-explorer-neighborhood.helpers';
import {
  buildExplorerActivePresets,
  buildExplorerSelectedValues,
  getSortOptionLabel,
  resolveExplorerFocusFallback,
} from './launch-explorer-presets.helpers';
import {
  computeFilterRelaxationOptions,
  resolveNearbyRecoveryLaunches,
} from './launch-explorer-recovery.helpers';

export function createExplorerDropdownMenus() {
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

export function applyAutocompleteNeighborhoodSelection(
  bairro: string,
  service: ExplorerSearchService,
  searchInput: WritableSignal<string>,
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  searchInput.set('');
  service.setActiveFilter('Todos');
  service.setSearchQuery('');
  service.setBairroFilter(trimmed);
  return { q: '', bairro: trimmed };
}

export function resolveExplorerEmptyState(
  shouldSkip: boolean,
  items: readonly LancamentoSummary[],
  snapshot: ExplorerFilterSnapshot,
  matchedBairro: BairroSummary | null,
  bairros: readonly BairroSummary[],
) {
  if (shouldSkip) return { relaxationOptions: [], nearbyRecoveryLaunches: [] };
  const relaxationOptions = computeFilterRelaxationOptions({ items, ...snapshot });
  const nearbyRecoveryLaunches = resolveNearbyRecoveryLaunches({
    matchedBairro,
    bairros,
    allLaunches: items,
    objetivoFilter: snapshot.objetivoFilter,
    relaxationOptionCount: relaxationOptions.length,
  });
  return { relaxationOptions, nearbyRecoveryLaunches };
}

type ExplorerSearchService = Parameters<typeof applyExplorerParamsToService>[0] & {
  bairroFilter(): string;
  searchQuery(): string;
  setActiveFilter(value: string): void;
  setSearchQuery(value: string): void;
  setBairroFilter(value: string): void;
};

export interface ExplorerSearchContext {
  readonly service: ExplorerSearchService;
  readonly searchInput: WritableSignal<string>;
  readonly knownNeighborhoods: readonly string[];
  readonly launches: readonly Pick<LancamentoSummary, 'nome' | 'slug' | 'bairro'>[];
}

export function applyExplorerSearchSubmit(
  term: string,
  ctx: ExplorerSearchContext,
): ExplorerQueryParamUpdates {
  const { service, searchInput, knownNeighborhoods, launches } = ctx;
  const trimmed = term.trim();
  service.setActiveFilter('Todos');
  const matchedNeighborhood = resolveKnownNeighborhoodName(trimmed, knownNeighborhoods);
  if (matchedNeighborhood) {
    searchInput.set('');
    service.setSearchQuery('');
    service.setBairroFilter(matchedNeighborhood);
    return { q: '', bairro: matchedNeighborhood };
  }
  searchInput.set(trimmed);
  service.setSearchQuery(trimmed);
  const activeBairro = service.bairroFilter().trim();
  if (
    activeBairro.length > 0 &&
    doesQueryConflictWithBairro(trimmed, activeBairro, knownNeighborhoods, launches)
  ) {
    service.setBairroFilter('');
    return { q: trimmed, bairro: '' };
  }
  return { q: trimmed };
}

export function applyExplorerNeighborhoodSelection(
  bairro: string,
  ctx: ExplorerSearchContext,
): ExplorerQueryParamUpdates {
  const { service, searchInput, knownNeighborhoods, launches } = ctx;
  const trimmed = bairro.trim();
  const activeQuery = searchInput().trim() || service.searchQuery().trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    knownNeighborhoods,
    launches,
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

export function applyAutocompleteLaunchSelection(
  launch: { readonly name: string; readonly bairro: string },
  service: ExplorerSearchService,
  searchInput: WritableSignal<string>,
): ExplorerQueryParamUpdates {
  const trimmedName = launch.name.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  if (doesLaunchConflictWithBairro(service.bairroFilter(), launch.bairro)) {
    service.setBairroFilter('');
    return { q: trimmedName, bairro: '' };
  }
  return { q: trimmedName };
}

export function buildExplorerToolbarLabels(
  selected: ReturnType<typeof buildExplorerSelectedValues>,
  presets: ReturnType<typeof buildExplorerActivePresets>,
  sortBy: LancamentoSortBy,
) {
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

export function applyExplorerRouteQueryParams(
  map: ParamMap,
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string },
  state: {
    currentInput: string;
    pendingSyncedQ: string | null;
    hasPendingDebounce: boolean;
    suppressInboundPromotion: boolean;
    knownNeighborhoods: readonly string[];
  },
): {
  nextPendingSyncedQ: string | null;
  visao: ExplorerViewMode;
  nextInput: string | null;
  promotedBairro: string | null;
} {
  const result = applyExplorerQueryParamSync(map, service, state);
  if (!result.shouldOverwriteInput) {
    return {
      nextPendingSyncedQ: result.nextPendingSyncedQ,
      visao: result.parsed.visao,
      nextInput: null,
      promotedBairro: null,
    };
  }
  const { params: parsed, promoted } = state.suppressInboundPromotion
    ? { params: result.parsed, promoted: false }
    : promoteNeighborhoodQueryParam(result.parsed, state.knownNeighborhoods);
  if (promoted) {
    applyExplorerParamsToService(service, parsed);
    return {
      nextPendingSyncedQ: result.nextPendingSyncedQ,
      visao: parsed.visao,
      nextInput: parsed.q,
      promotedBairro: parsed.bairro,
    };
  }
  return {
    nextPendingSyncedQ: result.nextPendingSyncedQ,
    visao: result.parsed.visao,
    nextInput: result.parsed.q,
    promotedBairro: null,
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
