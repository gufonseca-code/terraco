import { type WritableSignal } from '@angular/core';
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
  promoteNeighborhoodQueryParam,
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
    knownNeighborhoods?: readonly string[];
    suppressInboundPromotion?: boolean;
  },
): {
  parsed: ParsedExplorerQueryParams;
  promoted: boolean;
  nextPendingSyncedQ: string | null;
  shouldOverwriteInput: boolean;
} {
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } =
    state.suppressInboundPromotion || !state.knownNeighborhoods
      ? { params: rawParsed, promoted: false }
      : promoteNeighborhoodQueryParam(rawParsed, state.knownNeighborhoods);

  if (promoted) {
    applyExplorerParamsToService(service, parsed);
    return {
      parsed,
      promoted: true,
      nextPendingSyncedQ: null,
      shouldOverwriteInput: true,
    };
  }

  const isEcho = state.pendingSyncedQ !== null && parsed.q === state.pendingSyncedQ;
  const nextPendingSyncedQ = isEcho ? null : state.pendingSyncedQ;
  const preserveInput =
    (isEcho && state.hasPendingDebounce) || state.currentInput.trim() === parsed.q;

  applyExplorerParamsToService(
    service,
    preserveInput ? { ...parsed, q: service.searchQuery() } : parsed,
  );
  return { parsed, promoted: false, nextPendingSyncedQ, shouldOverwriteInput: !preserveInput };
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
  onNavigationStart?: () => void,
  onNavigationEnd?: () => void,
): void {
  const queryParams = buildMergedExplorerQueryParams(snapshot, searchInput, viewMode, updates);
  const syncedQ = queryParams['q'] ?? '';
  setPendingQ(syncedQ);
  onNavigationStart?.();
  void router
    .navigate([], {
      relativeTo: route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
    .finally(() => {
      if (getPendingQ() === syncedQ) setPendingQ(null);
      onNavigationEnd?.();
    });
}

export interface ExplorerSearchMutationService {
  setActiveFilter(v: string): void;
  setSearchQuery(v: string): void;
  setBairroFilter(v: string): void;
}

export function commitExplorerSearchSubmission(
  term: string,
  searchInput: WritableSignal<string>,
  service: ExplorerSearchMutationService,
): ExplorerQueryParamUpdates {
  const trimmed = term.trim();
  searchInput.set(trimmed);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmed);
  return { q: trimmed };
}

export function commitExplorerAutocompleteNeighborhood(
  bairro: string,
  searchInput: WritableSignal<string>,
  service: ExplorerSearchMutationService,
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  searchInput.set('');
  service.setActiveFilter('Todos');
  service.setSearchQuery('');
  service.setBairroFilter(trimmed);
  return { q: '', bairro: trimmed };
}

export function commitExplorerAutocompleteLaunch(
  launch: { readonly name: string; readonly bairro: string },
  activeBairro: string,
  searchInput: WritableSignal<string>,
  service: ExplorerSearchMutationService,
  conflictsWithBairro: (active: string, target: string) => boolean,
): ExplorerQueryParamUpdates {
  const trimmedName = launch.name.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  const clearBairro = conflictsWithBairro(activeBairro, launch.bairro);
  if (clearBairro) service.setBairroFilter('');
  return clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName };
}

export function commitExplorerNeighborhoodSelection(
  bairro: string,
  shouldClearQuery: boolean,
  searchInput: WritableSignal<string>,
  service: ExplorerSearchMutationService,
): ExplorerQueryParamUpdates {
  const trimmed = bairro.trim();
  service.setActiveFilter('Todos');
  service.setBairroFilter(trimmed);
  if (shouldClearQuery) {
    searchInput.set('');
    service.setSearchQuery('');
    return { bairro: trimmed, q: '' };
  }
  return { bairro: trimmed };
}
