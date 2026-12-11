import { type ElementRef, type WritableSignal } from '@angular/core';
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

export interface ExplorerQueryParamSyncHost {
  searchInput: WritableSignal<string>;
  viewMode: WritableSignal<ExplorerViewMode>;
  pendingUrlSearchSync: string | null;
  searchUrlSync: DebouncedTask;
  suppressInboundPromotion: boolean;
  knownNeighborhoodNames: () => readonly string[];
  isBrowser: boolean;
  syncQueryParams(updates: ExplorerQueryParamUpdates): void;
  snapshot: () => ExplorerFilterSnapshot;
}

export interface ExplorerDismissedChipFocusHost {
  pendingChipFocusIndex: WritableSignal<number | null>;
  isBrowser: boolean;
  activeFilterChips: () => readonly ElementRef<HTMLButtonElement>[];
  mobileFiltersTriggerRef: () => ElementRef<HTMLButtonElement> | undefined;
}

export function handleExplorerQueryParamMap(
  map: ParamMap,
  service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string },
  host: ExplorerQueryParamSyncHost,
): void {
  const result = applyExplorerQueryParamSync(map, service, {
    currentInput: host.searchInput(),
    pendingSyncedQ: host.pendingUrlSearchSync,
    hasPendingDebounce: host.searchUrlSync.isPending(),
  });
  host.pendingUrlSearchSync = result.nextPendingSyncedQ;
  if (result.shouldOverwriteInput) {
    host.searchUrlSync.cancel();
    host.searchInput.set(result.parsed.q);
  }
  host.viewMode.set(result.parsed.visao);
  // Neighborhood promotion runs after the echo guard. When nothing is
  // promoted, applyExplorerQueryParamSync above already applied the URL
  // params (preserving the in-progress input on echoes), so a second apply
  // would only undo that preservation. Only the promotion pass applies the
  // promoted params and clears the search box.
  if (host.suppressInboundPromotion) return;
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } = promoteNeighborhoodQueryParam(
    rawParsed,
    host.knownNeighborhoodNames(),
  );
  if (!promoted) return;
  applyExplorerParamsToService(service, parsed);
  host.searchInput.set(parsed.q);
  if (host.isBrowser) {
    host.syncQueryParams({ q: '', bairro: parsed.bairro });
  }
}

export function syncExplorerQueryParams(
  router: Router,
  route: ActivatedRoute,
  host: ExplorerQueryParamSyncHost,
  updates: ExplorerQueryParamUpdates,
): void {
  host.searchUrlSync.cancel();
  host.suppressInboundPromotion = true;
  void navigateExplorerQueryParams(
    router,
    route,
    host.snapshot(),
    host.searchInput(),
    host.viewMode(),
    updates,
    (q) => {
      host.pendingUrlSearchSync = q;
    },
    () => host.pendingUrlSearchSync,
  ).finally(() => {
    host.suppressInboundPromotion = false;
  });
}

export function handleExplorerDismissedChipFocus(
  host: ExplorerDismissedChipFocusHost,
  document: Document,
): void {
  const removedIndex = host.pendingChipFocusIndex();
  if (removedIndex === null) return;
  host.pendingChipFocusIndex.set(null);
  if (!host.isBrowser) return;
  restoreDismissedChipFocus(
    document,
    host.activeFilterChips().map((ref) => ref.nativeElement),
    removedIndex,
    host.mobileFiltersTriggerRef()?.nativeElement,
  );
}
