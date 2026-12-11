import { type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import {
  DEFAULT_EXPLORER_PARAMS,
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
} from './launch-explorer-neighborhood.helpers';
import { resolveExplorerFocusFallback } from './launch-explorer-presets.helpers';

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

export function syncExplorerRouteQueryParams(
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
  parsed: ParsedExplorerQueryParams;
  promoted: boolean;
  nextPendingSyncedQ: string | null;
  shouldOverwriteInput: boolean;
} {
  const result = applyExplorerQueryParamSync(map, service, state);
  const { params: parsed, promoted } = state.suppressInboundPromotion
    ? { params: result.parsed, promoted: false }
    : promoteNeighborhoodQueryParam(result.parsed, state.knownNeighborhoodNames);
  if (promoted) {
    applyExplorerParamsToService(service, parsed);
  }
  return {
    parsed,
    promoted,
    nextPendingSyncedQ: result.nextPendingSyncedQ,
    shouldOverwriteInput: promoted || result.shouldOverwriteInput,
  };
}

export function closeDropdownStates<K extends string>(
  menus: Readonly<Record<K, WritableSignal<boolean>>>,
  except?: K,
): void {
  for (const key of Object.keys(menus) as K[]) {
    if (key !== except) menus[key].set(false);
  }
}

export function commitClearFilters(
  service: Parameters<typeof applyExplorerParamsToService>[0] & {
    setActiveFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
): void {
  searchInput.set('');
  service.setActiveFilter('Todos');
  applyExplorerParamsToService(service, DEFAULT_EXPLORER_PARAMS);
}

export function restoreDismissedChipFocus(
  document: Document,
  chips: readonly HTMLButtonElement[],
  removedIndex: number,
  mobileTrigger?: HTMLButtonElement,
): void {
  focusAdjacentOrFallback(
    chips,
    removedIndex,
    () => resolveExplorerFocusFallback(document, mobileTrigger),
    { preventScroll: true },
  );
}

export function commitSearchSubmission(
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

export function commitAutocompleteNeighborhoodSelection(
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

export function commitNeighborhoodSelection(
  service: {
    setActiveFilter(v: string): void;
    setBairroFilter(v: string): void;
    setSearchQuery(v: string): void;
  },
  searchInput: WritableSignal<string>,
  activeQuery: string,
  bairro: string,
  knownNeighborhoodNames: readonly string[],
  launches: readonly { readonly nome: string; readonly slug: string; readonly bairro: string }[],
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    knownNeighborhoodNames,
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

export function commitAutocompleteLaunchSelection(
  service: {
    setActiveFilter(v: string): void;
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
  activeBairro: string,
  launch: { readonly name: string; readonly bairro: string },
): ExplorerQueryParamUpdates {
  const trimmedName = launch.name.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  const clearBairro = doesLaunchConflictWithBairro(activeBairro, launch.bairro);
  if (clearBairro) service.setBairroFilter('');
  return clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName };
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

export interface ExplorerUrlSyncController {
  scheduleSearchSync(delayMs: number): void;
  cancel(): void;
  handleQueryParamMap(map: ParamMap): void;
  sync(updates: ExplorerQueryParamUpdates): void;
}

export function createExplorerUrlSync(options: {
  router: Router;
  route: ActivatedRoute;
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string };
  isBrowser: boolean;
  searchInput: WritableSignal<string>;
  viewMode: WritableSignal<ExplorerViewMode>;
  snapshot: () => ExplorerFilterSnapshot;
  knownNeighborhoodNames: () => readonly string[];
}): ExplorerUrlSyncController {
  const debouncedSearch = createDebouncedTask();
  let pendingSyncedQ: string | null = null;
  let suppressInboundPromotion = false;

  const sync = (updates: ExplorerQueryParamUpdates): void => {
    debouncedSearch.cancel();
    suppressInboundPromotion = true;
    void Promise.resolve(
      navigateExplorerQueryParams(
        options.router,
        options.route,
        options.snapshot(),
        options.searchInput(),
        options.viewMode(),
        updates,
        (q) => (pendingSyncedQ = q),
        () => pendingSyncedQ,
      ),
    ).finally(() => {
      suppressInboundPromotion = false;
    });
  };

  return {
    scheduleSearchSync(delayMs: number): void {
      if (options.isBrowser) {
        debouncedSearch.schedule(() => sync({ q: options.searchInput().trim() }), delayMs);
      }
    },
    cancel(): void {
      debouncedSearch.cancel();
    },
    handleQueryParamMap(map: ParamMap): void {
      const result = syncExplorerRouteQueryParams(map, options.service, {
        currentInput: options.searchInput(),
        pendingSyncedQ,
        hasPendingDebounce: debouncedSearch.isPending(),
        suppressInboundPromotion,
        knownNeighborhoodNames: options.knownNeighborhoodNames(),
      });
      pendingSyncedQ = result.nextPendingSyncedQ;
      if (result.shouldOverwriteInput) {
        debouncedSearch.cancel();
        options.searchInput.set(result.parsed.q);
      }
      options.viewMode.set(result.parsed.visao);
      if (result.promoted && options.isBrowser) {
        sync({ q: '', bairro: result.parsed.bairro });
      }
    },
    sync,
  };
}
