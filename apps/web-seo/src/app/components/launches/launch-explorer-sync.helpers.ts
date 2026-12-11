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

export type ExplorerDropdownKey =
  'neighborhood' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'sort';

export interface ExplorerMenuSignals {
  readonly neighborhoodMenuOpen: WritableSignal<boolean>;
  readonly tipologiaMenuOpen: WritableSignal<boolean>;
  readonly priceMenuOpen: WritableSignal<boolean>;
  readonly areaMenuOpen: WritableSignal<boolean>;
  readonly parkingMenuOpen: WritableSignal<boolean>;
  readonly deliveryMenuOpen: WritableSignal<boolean>;
  readonly sortMenuOpen: WritableSignal<boolean>;
}

export function closeExplorerMenus(
  target: ExplorerMenuSignals,
  except?: ExplorerDropdownKey,
): void {
  closeDropdownStates(
    {
      neighborhood: target.neighborhoodMenuOpen,
      tipologia: target.tipologiaMenuOpen,
      price: target.priceMenuOpen,
      area: target.areaMenuOpen,
      parking: target.parkingMenuOpen,
      delivery: target.deliveryMenuOpen,
      sort: target.sortMenuOpen,
    },
    except,
  );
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

export interface InboundRouteSyncContext {
  readonly service: Parameters<typeof applyExplorerParamsToService>[0] & { searchQuery(): string };
  readonly currentInput: string;
  readonly pendingSyncedQ: string | null;
  readonly searchUrlSync: DebouncedTask;
  readonly suppressInboundPromotion: boolean;
  readonly knownNeighborhoods: readonly string[];
  readonly isBrowser: boolean;
  readonly setPendingSyncedQ: (q: string | null) => void;
  readonly setSearchInput: (q: string) => void;
  readonly setViewMode: (mode: ExplorerViewMode) => void;
  readonly syncQueryParams: (updates: ExplorerQueryParamUpdates) => void;
}

export function syncInboundExplorerQueryParams(map: ParamMap, ctx: InboundRouteSyncContext): void {
  const res = applyExplorerQueryParamSync(map, ctx.service, {
    currentInput: ctx.currentInput,
    pendingSyncedQ: ctx.pendingSyncedQ,
    hasPendingDebounce: ctx.searchUrlSync.isPending(),
  });
  ctx.setPendingSyncedQ(res.nextPendingSyncedQ);
  if (res.shouldOverwriteInput) {
    ctx.searchUrlSync.cancel();
    ctx.setSearchInput(res.parsed.q);
  }
  const { params: parsed, promoted } = ctx.suppressInboundPromotion
    ? { params: res.parsed, promoted: false }
    : promoteNeighborhoodQueryParam(res.parsed, ctx.knownNeighborhoods);
  if (promoted) {
    applyExplorerParamsToService(ctx.service, parsed);
    ctx.setSearchInput(parsed.q);
    if (ctx.isBrowser) ctx.syncQueryParams({ q: '', bairro: parsed.bairro });
  }
  ctx.setViewMode(parsed.visao);
}
