import { type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import {
  DEFAULT_EXPLORER_PARAMS,
  EMPTY_EXPLORER_QUERY_UPDATES,
  type ExplorerFilterSnapshot,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  type ParsedExplorerQueryParams,
  applyExplorerParamsToService,
  buildMergedExplorerQueryParams,
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
  parseExplorerQueryParams,
  promoteNeighborhoodQueryParam,
} from './launch-explorer.helpers';
import { resolveExplorerFocusFallback } from './launch-explorer-presets.helpers';

export const CATALOG_CARD_IMAGE_SIZES =
  '(max-width: 639px) calc(100vw - 32px), (max-width: 767px) calc(100vw - 48px), (max-width: 1023px) 50vw, 33vw';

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

export function applyExplorerRouteQueryParamMap(
  map: ParamMap,
  service: Parameters<typeof applyExplorerQueryParamSync>[1],
  ctx: {
    suppressInboundPromotion: boolean;
    knownNeighborhoodNames: readonly string[];
    isBrowser: boolean;
    searchUrlSync: DebouncedTask;
    searchInput: WritableSignal<string>;
    viewMode: WritableSignal<ExplorerViewMode>;
    getPendingQ: () => string | null;
    setPendingQ: (q: string | null) => void;
    syncQueryParams: (updates: ExplorerQueryParamUpdates) => void;
  },
): void {
  const rawParsed = parseExplorerQueryParams(map);
  const { params: promotedParams, promoted } = ctx.suppressInboundPromotion
    ? { params: rawParsed, promoted: false }
    : promoteNeighborhoodQueryParam(rawParsed, ctx.knownNeighborhoodNames);

  if (promoted) {
    ctx.searchUrlSync.cancel();
    ctx.setPendingQ(null);
    applyExplorerParamsToService(service, promotedParams);
    ctx.searchInput.set(promotedParams.q);
    ctx.viewMode.set(promotedParams.visao);
    if (ctx.isBrowser) ctx.syncQueryParams({ q: '', bairro: promotedParams.bairro });
    return;
  }

  const result = applyExplorerQueryParamSync(map, service, {
    currentInput: ctx.searchInput(),
    pendingSyncedQ: ctx.getPendingQ(),
    hasPendingDebounce: ctx.searchUrlSync.isPending(),
  });
  ctx.setPendingQ(result.nextPendingSyncedQ);
  if (result.shouldOverwriteInput) {
    ctx.searchUrlSync.cancel();
    ctx.searchInput.set(result.parsed.q);
  }
  ctx.viewMode.set(result.parsed.visao);
}

export function applyNeighborhoodSelection(
  bairro: string,
  service: {
    searchQuery(): string;
    setActiveFilter(v: string): void;
    setBairroFilter(v: string): void;
    setSearchQuery(v: string): void;
  },
  searchInput: WritableSignal<string>,
  knownNeighborhoodNames: readonly string[],
  launches: readonly { readonly slug: string; readonly nome: string; readonly bairro: string }[],
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
): void {
  const trimmed = bairro.trim();
  const activeQuery = searchInput().trim() || service.searchQuery().trim();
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
    syncQueryParams({ bairro: trimmed, q: '' });
    return;
  }
  syncQueryParams({ bairro: trimmed });
}

export function applyAutocompleteLaunchSelection(
  launch: LaunchSuggestion,
  service: {
    bairroFilter(): string;
    setActiveFilter(v: string): void;
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
): void {
  const trimmedName = launch.name.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  const clearBairro = doesLaunchConflictWithBairro(service.bairroFilter(), launch.bairro);
  if (clearBairro) service.setBairroFilter('');
  syncQueryParams(clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName });
}

export function applyAutocompleteNeighborhoodSelection(
  bairro: string,
  service: {
    setActiveFilter(v: string): void;
    setSearchQuery(v: string): void;
    setBairroFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
): void {
  const trimmed = bairro.trim();
  searchInput.set('');
  service.setActiveFilter('Todos');
  service.setSearchQuery('');
  service.setBairroFilter(trimmed);
  syncQueryParams({ q: '', bairro: trimmed });
}

export function applySearchSubmission(
  term: string,
  service: { setActiveFilter(v: string): void; setSearchQuery(v: string): void },
  searchInput: WritableSignal<string>,
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
): void {
  const trimmed = term.trim();
  searchInput.set(trimmed);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmed);
  syncQueryParams({ q: trimmed });
}

export function resetExplorerFilters(
  service: Parameters<typeof applyExplorerParamsToService>[0] & {
    setActiveFilter(v: string): void;
  },
  searchInput: WritableSignal<string>,
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
): void {
  searchInput.set('');
  service.setActiveFilter('Todos');
  applyExplorerParamsToService(service, DEFAULT_EXPLORER_PARAMS);
  syncQueryParams(EMPTY_EXPLORER_QUERY_UPDATES);
}
