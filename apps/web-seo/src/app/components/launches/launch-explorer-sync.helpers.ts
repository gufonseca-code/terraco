import { type WritableSignal } from '@angular/core';
import { type ActivatedRoute, type ParamMap, type Router } from '@angular/router';
import {
  CANONICAL_AMENITY_SLUGS,
  type LancamentoAmenitySlug,
  type LancamentoSummary,
} from '../../core/lancamentos.helpers';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import {
  doesQueryConflictWithBairro,
  promoteNeighborhoodQueryParam,
} from './launch-explorer-neighborhood.helpers';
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
  onFinally?: () => void,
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
      onFinally?.();
    });
}

export function toggleCanonicalAmenity(
  current: readonly LancamentoAmenitySlug[],
  slug: LancamentoAmenitySlug,
): readonly LancamentoAmenitySlug[] {
  const nextSet = new Set<LancamentoAmenitySlug>(current);
  if (nextSet.has(slug)) {
    nextSet.delete(slug);
  } else {
    nextSet.add(slug);
  }
  return CANONICAL_AMENITY_SLUGS.filter((candidate) => nextSet.has(candidate));
}

export function syncExplorerRouteQueryParams(
  map: ParamMap,
  service: Parameters<typeof applyExplorerQueryParamSync>[1],
  state: Parameters<typeof applyExplorerQueryParamSync>[2] & {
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
  const rawParsed = parseExplorerQueryParams(map);
  const { params: parsed, promoted } = state.suppressInboundPromotion
    ? { params: rawParsed, promoted: false }
    : promoteNeighborhoodQueryParam(rawParsed, state.knownNeighborhoodNames);
  if (promoted) {
    applyExplorerParamsToService(service, parsed);
  }
  return {
    parsed,
    promoted,
    nextPendingSyncedQ: result.nextPendingSyncedQ,
    shouldOverwriteInput: result.shouldOverwriteInput || promoted,
  };
}

export function resolveNeighborhoodSelectionUpdates(
  bairro: string,
  activeQuery: string,
  knownNeighborhoodNames: readonly string[],
  launches: readonly LancamentoSummary[],
): { trimmed: string; shouldClearQuery: boolean; updates: ExplorerQueryParamUpdates } {
  const trimmed = bairro.trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    knownNeighborhoodNames,
    launches,
  );
  return {
    trimmed,
    shouldClearQuery,
    updates: shouldClearQuery ? { bairro: trimmed, q: '' } : { bairro: trimmed },
  };
}

export interface ExplorerActionService {
  setActiveFilter(v: string): void;
  setSearchQuery(v: string): void;
  setBairroFilter(v: string): void;
  setTipologiaFilter(v: string): void;
  setObjetivoFilter(v: string | null): void;
  setMinPriceFilter?(v: number | null): void;
  setMaxPriceFilter(v: number | null): void;
  setAmenitiesFilter?(v: readonly LancamentoAmenitySlug[]): void;
}

export function applySearchSubmittedAction(
  service: ExplorerActionService,
  searchInput: WritableSignal<string>,
  term: string,
): ExplorerQueryParamUpdates {
  const trimmed = term.trim();
  searchInput.set(trimmed);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmed);
  return { q: trimmed };
}

export function applyAutocompleteNeighborhoodAction(
  service: ExplorerActionService,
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

export function applyAutocompleteLaunchAction(
  service: ExplorerActionService,
  searchInput: WritableSignal<string>,
  currentBairro: string,
  launchName: string,
  launchBairro: string,
  doesConflict: (current: string, next: string) => boolean,
): ExplorerQueryParamUpdates {
  const trimmedName = launchName.trim();
  searchInput.set(trimmedName);
  service.setActiveFilter('Todos');
  service.setSearchQuery(trimmedName);
  const clearBairro = doesConflict(currentBairro, launchBairro);
  if (clearBairro) service.setBairroFilter('');
  return clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName };
}

export function applyNeighborhoodSelectionAction(
  service: ExplorerActionService,
  searchInput: WritableSignal<string>,
  activeQuery: string,
  bairro: string,
  knownNeighborhoodNames: readonly string[],
  launches: readonly LancamentoSummary[],
): ExplorerQueryParamUpdates {
  const { trimmed, shouldClearQuery, updates } = resolveNeighborhoodSelectionUpdates(
    bairro,
    activeQuery,
    knownNeighborhoodNames,
    launches,
  );
  service.setActiveFilter('Todos');
  service.setBairroFilter(trimmed);
  if (shouldClearQuery) {
    searchInput.set('');
    service.setSearchQuery('');
  }
  return updates;
}

export function applyExplorerDirectFilter(
  service: ExplorerActionService,
  searchInput: WritableSignal<string>,
  kind:
    'clearBairro' | 'clearSearch' | 'clearObjetivo' | 'clearPriceRange' | 'tipologia' | 'objetivo',
  value = '',
): ExplorerQueryParamUpdates {
  if (kind === 'clearBairro') {
    service.setBairroFilter('');
    return { bairro: '' };
  }
  if (kind === 'clearSearch') {
    searchInput.set('');
    service.setSearchQuery('');
    return { q: '' };
  }
  if (kind === 'clearObjetivo') {
    service.setObjetivoFilter(null);
    return { objetivo: '' };
  }
  if (kind === 'clearPriceRange') {
    service.setMinPriceFilter?.(null);
    service.setMaxPriceFilter(null);
    return { precoMin: null, precoMax: null };
  }
  if (kind === 'tipologia') {
    const next = value.trim() || 'Todas';
    service.setTipologiaFilter(next);
    return { tipologia: next === 'Todas' ? '' : next };
  }
  const next = value === 'todos' ? null : value.trim() || null;
  service.setObjetivoFilter(next);
  return { objetivo: next ?? '' };
}
