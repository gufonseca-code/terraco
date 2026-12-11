import { type WritableSignal, signal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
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
import { promoteNeighborhoodQueryParam } from './launch-explorer-neighborhood.helpers';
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
    knownNeighborhoods?: readonly string[];
    suppressInboundPromotion?: boolean;
  },
): {
  parsed: ParsedExplorerQueryParams;
  nextPendingSyncedQ: string | null;
  shouldOverwriteInput: boolean;
  promoted: boolean;
} {
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } =
    !state.suppressInboundPromotion && state.knownNeighborhoods?.length
      ? promoteNeighborhoodQueryParam(rawParsed, state.knownNeighborhoods)
      : { params: rawParsed, promoted: false };
  const isEcho = state.pendingSyncedQ !== null && parsed.q === state.pendingSyncedQ;
  const nextPendingSyncedQ = isEcho ? null : state.pendingSyncedQ;
  const preserveInput =
    !promoted && ((isEcho && state.hasPendingDebounce) || state.currentInput.trim() === parsed.q);

  applyExplorerParamsToService(
    service,
    preserveInput ? { ...parsed, q: service.searchQuery() } : parsed,
  );
  return { parsed, nextPendingSyncedQ, shouldOverwriteInput: !preserveInput, promoted };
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
  setSuppressInboundPromotion?: (suppress: boolean) => void,
): Promise<boolean> {
  const queryParams = buildMergedExplorerQueryParams(snapshot, searchInput, viewMode, updates);
  const syncedQ = queryParams['q'] ?? '';
  setPendingQ(syncedQ);
  setSuppressInboundPromotion?.(true);
  return router
    .navigate([], {
      relativeTo: route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
    .finally(() => {
      if (getPendingQ() === syncedQ) setPendingQ(null);
      setSuppressInboundPromotion?.(false);
    });
}

export interface ExplorerSyncController {
  cancel(): void;
  scheduleSearchSync(callback: () => void, delayMs: number): void;
  applyRouteParams(
    map: ParamMap,
    service: Parameters<typeof applyExplorerQueryParamSync>[1],
    currentInput: string,
    knownNeighborhoods: readonly string[],
  ): ReturnType<typeof applyExplorerQueryParamSync>;
  navigate(
    snapshot: ExplorerFilterSnapshot,
    searchInput: string,
    viewMode: ExplorerViewMode,
    updates: ExplorerQueryParamUpdates,
  ): void;
}

export function createExplorerSyncController(
  router: Router,
  route: ActivatedRoute,
): ExplorerSyncController {
  const searchUrlSync = createDebouncedTask();
  let pendingUrlSearchSync: string | null = null;
  let pendingNavigationCount = 0;

  return {
    cancel: () => searchUrlSync.cancel(),
    scheduleSearchSync: (callback, delayMs) => searchUrlSync.schedule(callback, delayMs),
    applyRouteParams(map, service, currentInput, knownNeighborhoods) {
      const result = applyExplorerQueryParamSync(map, service, {
        currentInput,
        pendingSyncedQ: pendingUrlSearchSync,
        hasPendingDebounce: searchUrlSync.isPending(),
        knownNeighborhoods,
        suppressInboundPromotion: pendingNavigationCount > 0,
      });
      pendingUrlSearchSync = result.nextPendingSyncedQ;
      if (result.shouldOverwriteInput) {
        searchUrlSync.cancel();
      }
      return result;
    },
    navigate(snapshot, searchInput, viewMode, updates) {
      searchUrlSync.cancel();
      void navigateExplorerQueryParams(
        router,
        route,
        snapshot,
        searchInput,
        viewMode,
        updates,
        (q) => (pendingUrlSearchSync = q),
        () => pendingUrlSearchSync,
        (suppress) => {
          pendingNavigationCount = Math.max(0, pendingNavigationCount + (suppress ? 1 : -1));
        },
      );
    },
  };
}

export type ExplorerDropdownKey =
  'neighborhood' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'sort';

export function createExplorerDropdownMenus(): Readonly<
  Record<ExplorerDropdownKey, WritableSignal<boolean>>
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

export function buildSelectNeighborhoodUpdates(
  bairro: string,
  activeQuery: string,
  knownNeighborhoods: readonly string[],
  launches: readonly Pick<
    import('../../core/lancamentos.helpers').LancamentoSummary,
    'nome' | 'slug' | 'bairro'
  >[],
  doesConflict: (
    query: string,
    targetBairro: string,
    known: readonly string[],
    items: readonly Pick<
      import('../../core/lancamentos.helpers').LancamentoSummary,
      'nome' | 'slug' | 'bairro'
    >[],
  ) => boolean,
): {
  readonly trimmed: string;
  readonly clearQuery: boolean;
  readonly updates: ExplorerQueryParamUpdates;
} {
  const trimmed = bairro.trim();
  const clearQuery = doesConflict(activeQuery, trimmed, knownNeighborhoods, launches);
  return {
    trimmed,
    clearQuery,
    updates: clearQuery ? { bairro: trimmed, q: '' } : { bairro: trimmed },
  };
}
