import { type Signal, type WritableSignal } from '@angular/core';
import {
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  type LancamentoSummary,
} from '../../core/lancamentos.helpers';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import {
  DEFAULT_EXPLORER_PARAMS,
  EMPTY_EXPLORER_QUERY_UPDATES,
  applyExplorerParamsToService,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
} from './launch-explorer.helpers';
import {
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
} from './launch-explorer-neighborhood.helpers';

/**
 * Narrow view of the catalog service used by the explorer's search/filter
 * interactions. Matches the setters `applyExplorerParamsToService` needs plus
 * `setActiveFilter`, so the service can be passed through unchanged.
 */
export interface ExplorerSearchFilterService {
  setActiveFilter(filter: string): void;
  setSearchQuery(query: string): void;
  setBairroFilter(bairro: string): void;
  setTipologiaFilter(tipologia: string): void;
  setObjetivoFilter(objetivo: string | null): void;
  setMaxPriceFilter(v: number | null): void;
  setMinAreaFilter(v: number | null): void;
  setParkingFilter(v: LancamentoParkingFilter): void;
  setDeliveryYearFilter(v: number | null): void;
  setSortBy(v: LancamentoSortBy): void;
}

/**
 * Everything the explorer's search/filter interaction handlers need, bundled
 * so the component keeps one-line delegations. The component builds this once
 * from its own signals and service.
 */
export interface ExplorerSearchInteraction {
  service: ExplorerSearchFilterService;
  searchInput: WritableSignal<string>;
  searchQuery: Signal<string>;
  bairroFilter: Signal<string>;
  lancamentos: Signal<readonly LancamentoSummary[]>;
  knownNeighborhoodNames: Signal<readonly string[]>;
  viewMode: WritableSignal<ExplorerViewMode>;
  selectedLaunchSlug: WritableSignal<string | null>;
  hoveredLaunchSlug: WritableSignal<string | null>;
  isBrowser: boolean;
  syncQueryParams: (updates: ExplorerQueryParamUpdates) => void;
  scheduleSearchSync: (task: () => void) => void;
  closeOtherMenus: () => void;
  focusSearchInput: () => void;
}

export function submitExplorerSearch(interaction: ExplorerSearchInteraction, term: string): void {
  const trimmed = term.trim();
  interaction.searchInput.set(trimmed);
  interaction.service.setActiveFilter('Todos');
  interaction.service.setSearchQuery(trimmed);
  interaction.syncQueryParams({ q: trimmed });
}

export function selectAutocompleteNeighborhood(
  interaction: ExplorerSearchInteraction,
  bairro: string,
): void {
  const trimmed = bairro.trim();
  interaction.searchInput.set('');
  interaction.service.setActiveFilter('Todos');
  interaction.service.setSearchQuery('');
  interaction.service.setBairroFilter(trimmed);
  interaction.syncQueryParams({ q: '', bairro: trimmed });
}

export function selectAutocompleteLaunch(
  interaction: ExplorerSearchInteraction,
  launch: LaunchSuggestion,
): void {
  const trimmedName = launch.name.trim();
  interaction.searchInput.set(trimmedName);
  interaction.service.setActiveFilter('Todos');
  interaction.service.setSearchQuery(trimmedName);
  const clearBairro = doesLaunchConflictWithBairro(interaction.bairroFilter(), launch.bairro);
  if (clearBairro) interaction.service.setBairroFilter('');
  interaction.syncQueryParams(clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName });
}

export function selectExplorerNeighborhood(
  interaction: ExplorerSearchInteraction,
  bairro: string,
): void {
  const trimmed = bairro.trim();
  const activeQuery = interaction.searchInput().trim() || interaction.searchQuery().trim();
  const shouldClearQuery = doesQueryConflictWithBairro(
    activeQuery,
    trimmed,
    interaction.knownNeighborhoodNames(),
    interaction.lancamentos(),
  );
  interaction.service.setActiveFilter('Todos');
  interaction.service.setBairroFilter(trimmed);
  if (shouldClearQuery) {
    interaction.searchInput.set('');
    interaction.service.setSearchQuery('');
    interaction.syncQueryParams({ bairro: trimmed, q: '' });
    return;
  }
  interaction.syncQueryParams({ bairro: trimmed });
}

export function clearExplorerBairro(interaction: ExplorerSearchInteraction): void {
  interaction.service.setBairroFilter('');
  interaction.syncQueryParams({ bairro: '' });
}

export function clearExplorerSearchQuery(interaction: ExplorerSearchInteraction): void {
  interaction.searchInput.set('');
  interaction.service.setSearchQuery('');
  interaction.syncQueryParams({ q: '' });
}

export function selectExplorerTipologia(
  interaction: ExplorerSearchInteraction,
  tipologia: string,
): void {
  const next = tipologia.trim() || 'Todas';
  interaction.service.setTipologiaFilter(next);
  interaction.syncQueryParams({ tipologia: next === 'Todas' ? '' : next });
}

export function clearExplorerObjetivo(interaction: ExplorerSearchInteraction): void {
  interaction.service.setObjetivoFilter(null);
  interaction.syncQueryParams({ objetivo: '' });
}

export function changeExplorerSearchInput(
  interaction: ExplorerSearchInteraction,
  term: string,
): void {
  interaction.searchInput.set(term);
  interaction.service.setSearchQuery(term);
  if (interaction.isBrowser) {
    interaction.scheduleSearchSync(() =>
      interaction.syncQueryParams({ q: interaction.searchInput().trim() }),
    );
  }
}

export function setExplorerViewMode(
  interaction: ExplorerSearchInteraction,
  mode: ExplorerViewMode,
): void {
  if (interaction.viewMode() === mode) return;
  interaction.viewMode.set(mode);
  if (mode === 'lista') {
    interaction.selectedLaunchSlug.set(null);
    interaction.hoveredLaunchSlug.set(null);
  }
  interaction.syncQueryParams({ visao: mode === 'mapa' ? 'mapa' : '' });
}

export function clearExplorerFilters(interaction: ExplorerSearchInteraction): void {
  interaction.closeOtherMenus();
  interaction.searchInput.set('');
  interaction.service.setActiveFilter('Todos');
  applyExplorerParamsToService(interaction.service, DEFAULT_EXPLORER_PARAMS);
  interaction.syncQueryParams(EMPTY_EXPLORER_QUERY_UPDATES);
  interaction.focusSearchInput();
}
