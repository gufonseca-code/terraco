import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  BairrosService,
  type BairroSummary,
  LancamentosService,
  type LancamentoSummary,
  UtmService,
} from '../../core';
import { BreadcrumbComponent, type BreadcrumbItem } from '../shared/breadcrumb.component';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import {
  FilterDropdownComponent,
  type FilterDropdownOption,
} from '../shared/filter-dropdown.component';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  type NeighborhoodGuideLink,
  NeighborhoodGuidesNavComponent,
} from '../shared/neighborhood-guides-nav.component';
import { NextJourneyComponent } from '../shared/next-journey.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import {
  CATALOG_NEXT_DESTINATIONS,
  type ExplorerQueryParamUpdates,
  type ExplorerViewMode,
  type FilterRelaxationKey,
  type FilterRelaxationOption,
  TIPOLOGIA_DROPDOWN_OPTIONS,
  TIPOLOGIA_FILTERS,
  buildExplorerConciergeMessage,
  buildExplorerSearchedTerm,
  buildMergedExplorerQueryParamsPatch,
  computeFilterRelaxationOptions,
  hasBairroConflict,
  parseExplorerQueryParams,
  resolveMatchedBairroGuide,
  resolveNearbyRecoveryLaunches,
} from './launch-explorer.helpers';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
import { scrollMapCardIntoView } from './launch-map.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

@Component({
  selector: 'app-launch-explorer',
  imports: [
    RouterLink,
    BreadcrumbComponent,
    FilterDropdownComponent,
    LaunchCardComponent,
    LaunchCardSkeletonComponent,
    LaunchMapComponent,
    LaunchMapListCardComponent,
    EditorialLinkComponent,
    M3ButtonDirective,
    M3ChipDirective,
    M3SearchBarComponent,
    NeighborhoodGuidesNavComponent,
    NextJourneyComponent,
    TerracoIconComponent,
    ViewTransitionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-explorer.component.html',
})
export class LaunchExplorerComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  readonly lancamentos = this.lancamentosService.lancamentos;
  readonly breadcrumbs: readonly BreadcrumbItem[] = [
    { label: 'Início', route: '/' },
    { label: 'Lançamentos' },
  ];
  readonly filteredLancamentos = this.lancamentosService.filteredLancamentos;
  readonly quickNeighborhoods = this.lancamentosService.quickNeighborhoods;
  readonly searchQuery = this.lancamentosService.searchQuery;
  readonly bairroFilter = this.lancamentosService.bairroFilter;
  readonly activeFilter = this.lancamentosService.activeFilter;
  readonly tipologiaFilter = this.lancamentosService.tipologiaFilter;
  readonly objetivoFilter = this.lancamentosService.objetivoFilter;
  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly tipologiaFilters = TIPOLOGIA_FILTERS;
  readonly tipologiaOptions = TIPOLOGIA_DROPDOWN_OPTIONS;
  readonly bairrosGuides = this.bairrosService.bairros;

  readonly neighborhoodGuideLinks = computed<readonly NeighborhoodGuideLink[]>(() =>
    this.bairrosGuides().map((g) => ({ label: g.nome, route: `/bairros/${g.slug}` })),
  );

  readonly catalogNextDestinations = CATALOG_NEXT_DESTINATIONS;

  readonly searchInput = signal<string>('');
  readonly neighborhoodMenuOpen = signal<boolean>(false);
  readonly tipologiaMenuOpen = signal<boolean>(false);
  readonly viewMode = signal<ExplorerViewMode>('lista');
  readonly isMapView = computed(() => this.viewMode() === 'mapa');
  readonly selectedLaunchSlug = signal<string | null>(null);
  readonly hoveredLaunchSlug = signal<string | null>(null);

  readonly activeSelectedSlug = computed<string | null>(() => {
    const slug = this.selectedLaunchSlug();
    return slug && this.filteredLancamentos().some((item) => item.slug === slug) ? slug : null;
  });

  readonly neighborhoodOptions = computed<readonly FilterDropdownOption[]>(() => [
    { value: 'Todos', label: 'Todos os bairros' },
    ...this.quickNeighborhoods().map((bairro) => ({ value: bairro, label: bairro })),
  ]);

  readonly hasActiveNeighborhood = computed(() => this.bairroFilter().trim().length > 0);

  private readonly matchedQuickNeighborhood = computed(() =>
    this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro)),
  );

  readonly selectedNeighborhoodValue = computed<string>(
    () => this.matchedQuickNeighborhood() ?? (this.bairroFilter().trim() || 'Todos'),
  );

  readonly selectedTipologiaValue = computed<string>(
    () => this.tipologiaFilter().trim() || 'Todas',
  );

  readonly selectedNeighborhoodLabel = computed(() => {
    const current = this.matchedQuickNeighborhood() ?? this.bairroFilter().trim();
    return current ? `Bairro: ${current}` : 'Bairro: Todos';
  });

  readonly selectedTipologiaLabel = computed(() => {
    const current = this.tipologiaFilter().trim();
    return current && current !== 'Todas' ? `Tipologia: ${current}` : 'Tipologia: Todas';
  });

  readonly searchedTerm = computed(() =>
    buildExplorerSearchedTerm({
      searchQuery: this.searchQuery(),
      bairroFilter: this.bairroFilter(),
      tipologiaFilter: this.tipologiaFilter(),
      objetivoFilter: this.objetivoFilter(),
      activeFilter: this.activeFilter(),
    }),
  );

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.bairroFilter().trim().length > 0 ||
      this.activeFilter() !== 'Todos' ||
      this.tipologiaFilter() !== 'Todas' ||
      this.objetivoFilter() !== null,
  );

  readonly whatsappConciergeHref = computed(() =>
    this.utmService.buildWhatsAppUrl(buildExplorerConciergeMessage(this.searchedTerm())),
  );

  readonly matchedBairroGuide = computed<BairroSummary | null>(() =>
    resolveMatchedBairroGuide(
      this.bairrosService.bairros(),
      this.bairroFilter(),
      this.searchQuery(),
    ),
  );

  readonly relaxationOptions = computed<readonly FilterRelaxationOption[]>(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : computeFilterRelaxationOptions({
          items: this.lancamentos(),
          searchQuery: this.searchQuery(),
          bairroFilter: this.bairroFilter(),
          activeFilter: this.activeFilter(),
          tipologiaFilter: this.tipologiaFilter(),
          objetivoFilter: this.objetivoFilter(),
        }),
  );

  readonly nearbyRecoveryLaunches = computed<readonly LancamentoSummary[]>(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : resolveNearbyRecoveryLaunches({
          matchedBairro: this.matchedBairroGuide(),
          bairros: this.bairrosService.bairros(),
          allLaunches: this.lancamentos(),
          objetivoFilter: this.objetivoFilter(),
          relaxationOptionCount: this.relaxationOptions().length,
        }),
  );

  private readonly searchBarRef = viewChild<M3SearchBarComponent>('searchBarRef');
  private readonly neighborhoodDropdownRef =
    viewChild<FilterDropdownComponent>('neighborhoodDropdownRef');
  private readonly tipologiaDropdownRef =
    viewChild<FilterDropdownComponent>('tipologiaDropdownRef');

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const parsed = parseExplorerQueryParams(map);
      this.lancamentosService.setSearchQuery(parsed.q);
      this.lancamentosService.setBairroFilter(parsed.bairro);
      this.lancamentosService.setTipologiaFilter(parsed.tipologia);
      this.lancamentosService.setObjetivoFilter(parsed.objetivo);
      this.searchInput.set(parsed.q);
      this.viewMode.set(parsed.visao);
    });
  }

  setViewMode(mode: ExplorerViewMode): void {
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    if (mode === 'lista') {
      this.selectedLaunchSlug.set(null);
      this.hoveredLaunchSlug.set(null);
    }
    this.syncQueryParams({ visao: mode === 'mapa' ? 'mapa' : '' });
  }

  onMapPinSelected(slug: string | null): void {
    this.selectedLaunchSlug.set(slug);
    if (slug && this.isBrowser) scrollMapCardIntoView(this.document, slug);
  }

  onMapPinHovered(slug: string | null): void {
    this.hoveredLaunchSlug.set(slug);
  }

  onCardSelected(slug: string): void {
    this.selectedLaunchSlug.set(slug);
  }

  onCardHovered(slug: string | null): void {
    this.hoveredLaunchSlug.set(slug);
  }

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
  }

  closeNeighborhoodMenu(): void {
    this.neighborhoodMenuOpen.set(false);
  }

  closeTipologiaMenu(): void {
    this.tipologiaMenuOpen.set(false);
  }

  closeMenus(): void {
    this.neighborhoodMenuOpen.set(false);
    this.tipologiaMenuOpen.set(false);
  }

  selectNeighborhoodOption(bairro: string): void {
    this.closeMenus();
    if (bairro === 'Todos') this.clearBairro();
    else this.selectNeighborhood(bairro);
    this.neighborhoodDropdownRef()?.focusTrigger();
  }

  selectTipologiaOption(tipologia: string): void {
    this.closeMenus();
    this.selectTipologia(tipologia);
    this.tipologiaDropdownRef()?.focusTrigger();
  }

  onSearchSubmitted(term: string): void {
    const trimmed = term.trim();
    this.searchInput.set(trimmed);
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setSearchQuery(trimmed);
    this.syncQueryParams({ q: trimmed });
  }

  onAutocompleteNeighborhoodSelected(bairro: string): void {
    const trimmed = bairro.trim();
    this.searchInput.set('');
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setSearchQuery('');
    this.lancamentosService.setBairroFilter(trimmed);
    this.syncQueryParams({ q: '', bairro: trimmed });
  }

  onAutocompleteLaunchSelected(launch: LaunchSuggestion): void {
    const trimmedName = launch.name.trim();
    this.searchInput.set(trimmedName);
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setSearchQuery(trimmedName);
    const shouldClearBairro = hasBairroConflict(this.bairroFilter(), launch.bairro);
    if (shouldClearBairro) this.lancamentosService.setBairroFilter('');
    this.syncQueryParams(shouldClearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName });
  }

  selectNeighborhood(bairro: string): void {
    const trimmed = bairro.trim();
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setBairroFilter(trimmed);
    this.syncQueryParams({ bairro: trimmed });
  }

  clearBairro(): void {
    this.lancamentosService.setBairroFilter('');
    this.syncQueryParams({ bairro: '' });
  }

  clearSearchQuery(): void {
    this.searchInput.set('');
    this.lancamentosService.setSearchQuery('');
    this.syncQueryParams({ q: '' });
  }

  selectTipologia(tipologia: string): void {
    const next = tipologia.trim() || 'Todas';
    this.lancamentosService.setTipologiaFilter(next);
    this.syncQueryParams({ tipologia: next === 'Todas' ? '' : next });
  }

  clearObjetivo(): void {
    this.lancamentosService.setObjetivoFilter(null);
    this.syncQueryParams({ objetivo: '' });
  }

  clearActiveFilter(): void {
    this.lancamentosService.setActiveFilter('Todos');
  }

  applyRelaxation(key: FilterRelaxationKey): void {
    const actions: Record<FilterRelaxationKey, () => void> = {
      tipologia: () => this.selectTipologia('Todas'),
      bairro: () => this.clearBairro(),
      q: () => this.clearSearchQuery(),
      activeFilter: () => this.clearActiveFilter(),
    };
    actions[key]();
  }

  isNeighborhoodActive(bairro: string): boolean {
    return this.bairroFilter().trim().toLowerCase() === bairro.trim().toLowerCase();
  }

  clearFilters(): void {
    this.searchInput.set('');
    this.lancamentosService.setSearchQuery('');
    this.lancamentosService.setBairroFilter('');
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setTipologiaFilter('Todas');
    this.lancamentosService.setObjetivoFilter(null);
    this.syncQueryParams({ q: '', bairro: '', tipologia: '', objetivo: '' });
    this.searchBarRef()?.focusInput();
  }

  private syncQueryParams(updates: ExplorerQueryParamUpdates): void {
    const queryParams = buildMergedExplorerQueryParamsPatch(
      {
        searchInput: this.searchInput(),
        bairroFilter: this.bairroFilter(),
        tipologiaFilter: this.tipologiaFilter(),
        objetivoFilter: this.objetivoFilter(),
        viewMode: this.viewMode(),
      },
      updates,
    );
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
