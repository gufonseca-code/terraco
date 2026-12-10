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
): void {
  const queryParams = buildMergedExplorerQueryParams(snapshot, searchInput, viewMode, updates);
  const syncedQ = queryParams['q'] ?? '';
  setPendingQ(syncedQ);
  void router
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

export function syncInboundExplorerRouteParams(
  map: ParamMap,
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string },
  options: {
    currentInput: string;
    pendingSyncedQ: string | null;
    searchUrlSync: DebouncedTask;
    suppressInboundPromotion: boolean;
    knownNeighborhoodNames: readonly string[];
    promote: (
      parsed: ParsedExplorerQueryParams,
      known: readonly string[],
    ) => { params: ParsedExplorerQueryParams; promoted: boolean };
  },
): {
  nextPendingSyncedQ: string | null;
  searchInput: string;
  viewMode: ExplorerViewMode;
  promotedBairro: string | null;
} {
  const result = applyExplorerQueryParamSync(map, service, {
    currentInput: options.currentInput,
    pendingSyncedQ: options.pendingSyncedQ,
    hasPendingDebounce: options.searchUrlSync.isPending(),
  });
  if (result.shouldOverwriteInput) {
    options.searchUrlSync.cancel();
  }
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } = options.suppressInboundPromotion
    ? { params: rawParsed, promoted: false }
    : options.promote(rawParsed, options.knownNeighborhoodNames);
  applyExplorerParamsToService(service, parsed);
  return {
    nextPendingSyncedQ: result.nextPendingSyncedQ,
    searchInput: parsed.q,
    viewMode: parsed.visao,
    promotedBairro: promoted ? parsed.bairro : null,
  };
}

export interface ExplorerSearchActionService {
  setActiveFilter(value: string): void;
  setSearchQuery(value: string): void;
  setBairroFilter(value: string): void;
  setTipologiaFilter(value: string): void;
  setObjetivoFilter(value: string | null): void;
}

export type ExplorerSearchAction =
  | { type: 'submit'; term: string }
  | { type: 'autocompleteNeighborhood'; bairro: string }
  | { type: 'autocompleteLaunch'; name: string; clearBairro: boolean }
  | { type: 'selectNeighborhood'; bairro: string; clearQuery: boolean }
  | { type: 'clearBairro' }
  | { type: 'clearSearch' }
  | { type: 'tipologia'; tipologia: string }
  | { type: 'clearObjetivo' };

export function applyExplorerSearchAction(
  service: ExplorerSearchActionService,
  setSearchInput: (value: string) => void,
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void,
  action: ExplorerSearchAction,
): void {
  if (action.type === 'clearBairro') {
    service.setBairroFilter('');
    syncQueryParams({ bairro: '' });
    return;
  }
  if (action.type === 'clearSearch') {
    setSearchInput('');
    service.setSearchQuery('');
    syncQueryParams({ q: '' });
    return;
  }
  if (action.type === 'tipologia') {
    const next = action.tipologia.trim() || 'Todas';
    service.setTipologiaFilter(next);
    syncQueryParams({ tipologia: next === 'Todas' ? '' : next });
    return;
  }
  if (action.type === 'clearObjetivo') {
    service.setObjetivoFilter(null);
    syncQueryParams({ objetivo: '' });
    return;
  }
  service.setActiveFilter('Todos');
  if (action.type === 'submit') {
    const trimmed = action.term.trim();
    setSearchInput(trimmed);
    service.setSearchQuery(trimmed);
    syncQueryParams({ q: trimmed });
    return;
  }
  if (action.type === 'autocompleteNeighborhood') {
    const trimmed = action.bairro.trim();
    setSearchInput('');
    service.setSearchQuery('');
    service.setBairroFilter(trimmed);
    syncQueryParams({ q: '', bairro: trimmed });
    return;
  }
  if (action.type === 'autocompleteLaunch') {
    const trimmed = action.name.trim();
    setSearchInput(trimmed);
    service.setSearchQuery(trimmed);
    if (action.clearBairro) service.setBairroFilter('');
    syncQueryParams(action.clearBairro ? { q: trimmed, bairro: '' } : { q: trimmed });
    return;
  }
  const trimmed = action.bairro.trim();
  service.setBairroFilter(trimmed);
  if (action.clearQuery) {
    setSearchInput('');
    service.setSearchQuery('');
  }
  syncQueryParams(action.clearQuery ? { bairro: trimmed, q: '' } : { bairro: trimmed });
}

export function resetExplorerServiceFilters(
  service: Parameters<typeof applyExplorerParamsToService>[0] & {
    setActiveFilter(value: string): void;
    setBoundsFilter?: (bounds: null) => void;
  },
  defaultParams: ParsedExplorerQueryParams,
): void {
  service.setActiveFilter('Todos');
  service.setBoundsFilter?.(null);
  applyExplorerParamsToService(service, defaultParams);
}

export function flushPendingChipFocus(
  pending: WritableSignal<number | null>,
  isBrowser: boolean,
  document: Document,
  chips: readonly { nativeElement: HTMLButtonElement }[],
  mobileTrigger?: HTMLButtonElement,
): void {
  const removedIndex = pending();
  if (removedIndex === null) return;
  pending.set(null);
  if (!isBrowser) return;
  restoreDismissedChipFocus(
    document,
    chips.map((ref) => ref.nativeElement),
    removedIndex,
    mobileTrigger,
  );
}

export function buildExplorerEmptyRecovery<TLaunch, TBairro>(
  isEmpty: boolean,
  computeRelaxation: () => readonly TLaunch[],
  computeNearby: (relaxationCount: number) => readonly TBairro[],
): { relaxation: readonly TLaunch[]; nearby: readonly TBairro[] } {
  if (!isEmpty) return { relaxation: [], nearby: [] };
  const relaxation = computeRelaxation();
  return { relaxation, nearby: computeNearby(relaxation.length) };
}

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
