import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LancamentosService, BairrosService, type BairroSummary, UtmService } from '../../core';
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
import { type JourneyDestination, NextJourneyComponent } from '../shared/next-journey.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import * as explorerHelpers from './launch-explorer.helpers';
import { type ExplorerQueryParamUpdates } from './launch-explorer.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

type ExplorerDropdownKey =
  'neighborhood' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'sort';

@Component({
  selector: 'app-launch-explorer',
  imports: [
    RouterLink,
    BreadcrumbComponent,
    FilterDropdownComponent,
    LaunchCardComponent,
    LaunchCardSkeletonComponent,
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
  readonly maxPriceFilter = this.lancamentosService.maxPriceFilter;
  readonly minAreaFilter = this.lancamentosService.minAreaFilter;
  readonly parkingFilter = this.lancamentosService.parkingFilter;
  readonly deliveryYearFilter = this.lancamentosService.deliveryYearFilter;
  readonly sortBy = this.lancamentosService.sortBy;
  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly tipologiaOptions = explorerHelpers.TIPOLOGIA_DROPDOWN_OPTIONS;
  readonly priceOptions = explorerHelpers.PRICE_DROPDOWN_OPTIONS;
  readonly areaOptions = explorerHelpers.AREA_DROPDOWN_OPTIONS;
  readonly parkingOptions = explorerHelpers.PARKING_DROPDOWN_OPTIONS;
  readonly deliveryOptions = explorerHelpers.DELIVERY_DROPDOWN_OPTIONS;
  readonly sortOptions = explorerHelpers.SORT_DROPDOWN_OPTIONS;
  readonly bairrosGuides = this.bairrosService.bairros;

  readonly neighborhoodGuideLinks = computed<readonly NeighborhoodGuideLink[]>(() =>
    this.bairrosGuides().map((guide) => ({
      label: guide.nome,
      route: `/bairros/${guide.slug}`,
    })),
  );

  readonly catalogNextDestinations: readonly JourneyDestination[] =
    explorerHelpers.CATALOG_NEXT_DESTINATIONS;

  readonly searchInput = signal<string>('');
  readonly neighborhoodMenuOpen = signal<boolean>(false);
  readonly tipologiaMenuOpen = signal<boolean>(false);
  readonly priceMenuOpen = signal<boolean>(false);
  readonly areaMenuOpen = signal<boolean>(false);
  readonly parkingMenuOpen = signal<boolean>(false);
  readonly deliveryMenuOpen = signal<boolean>(false);
  readonly sortMenuOpen = signal<boolean>(false);

  readonly neighborhoodOptions = computed<readonly FilterDropdownOption[]>(() => [
    { value: 'Todos', label: 'Todos os bairros' },
    ...this.quickNeighborhoods().map((bairro) => ({ value: bairro, label: bairro })),
  ]);

  readonly hasActiveNeighborhood = computed(() =>
    this.quickNeighborhoods().some((bairro) => this.isNeighborhoodActive(bairro)),
  );

  readonly selectedNeighborhoodValue = computed<string>(
    () => this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro)) ?? 'Todos',
  );
  readonly selectedTipologiaValue = computed<string>(
    () => this.tipologiaFilter().trim() || 'Todas',
  );
  readonly selectedPriceValue = computed<string>(() => String(this.maxPriceFilter() ?? 'todos'));
  readonly selectedAreaValue = computed<string>(() => String(this.minAreaFilter() ?? 'todas'));
  readonly selectedParkingValue = computed<string>(() => this.parkingFilter());
  readonly selectedDeliveryValue = computed<string>(() =>
    String(this.deliveryYearFilter() ?? 'todas'),
  );
  readonly selectedSortValue = computed<string>(() => this.sortBy());

  readonly selectedNeighborhoodLabel = computed(() =>
    this.selectedNeighborhoodValue() === 'Todos'
      ? 'Bairro: Todos'
      : `Bairro: ${this.selectedNeighborhoodValue()}`,
  );
  readonly selectedTipologiaLabel = computed(() =>
    this.selectedTipologiaValue() === 'Todas'
      ? 'Tipologia: Todas'
      : `Tipologia: ${this.selectedTipologiaValue()}`,
  );
  readonly activePriceLabel = computed(() =>
    explorerHelpers.getPricePresetLabel(this.maxPriceFilter()),
  );
  readonly selectedPriceLabel = computed(() => `Preço: ${this.activePriceLabel() ?? 'Todos'}`);
  readonly activeAreaPreset = computed(() => explorerHelpers.getAreaPreset(this.minAreaFilter()));
  readonly selectedAreaLabel = computed(
    () => `Metragem: ${this.activeAreaPreset()?.shortLabel ?? 'Todas'}`,
  );
  readonly activeParkingPreset = computed(() =>
    explorerHelpers.getParkingPreset(this.parkingFilter()),
  );
  readonly selectedParkingLabel = computed(
    () => `Vagas: ${this.activeParkingPreset()?.shortLabel ?? 'Todas'}`,
  );
  readonly activeDeliveryLabel = computed(() =>
    explorerHelpers.getDeliveryPresetLabel(this.deliveryYearFilter()),
  );
  readonly selectedDeliveryLabel = computed(
    () => `Entrega: ${this.activeDeliveryLabel() ?? 'Todas'}`,
  );
  readonly selectedSortLabel = computed(
    () => `Ordenar: ${explorerHelpers.getSortOptionLabel(this.sortBy())}`,
  );

  private readonly filterSnapshot = computed<explorerHelpers.ExplorerFilterSnapshot>(() => ({
    searchQuery: this.searchQuery(),
    bairroFilter: this.bairroFilter(),
    activeFilter: this.activeFilter(),
    tipologiaFilter: this.tipologiaFilter(),
    objetivoFilter: this.objetivoFilter(),
    maxPriceFilter: this.maxPriceFilter(),
    minAreaFilter: this.minAreaFilter(),
    parkingFilter: this.parkingFilter(),
    deliveryYearFilter: this.deliveryYearFilter(),
    sortBy: this.sortBy(),
  }));

  readonly searchedTerm = computed(() =>
    explorerHelpers.formatExplorerSearchedTerm(this.filterSnapshot()),
  );
  readonly hasActiveFilters = computed(() =>
    explorerHelpers.hasActiveExplorerFilters(this.filterSnapshot()),
  );

  readonly whatsappConciergeHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      explorerHelpers.formatExplorerConciergeMessage(this.searchedTerm()),
    ),
  );

  readonly matchedBairroGuide = computed<BairroSummary | null>(() =>
    explorerHelpers.findMatchedBairroGuide(
      this.bairroFilter().trim() || this.searchQuery().trim(),
      this.bairrosService.bairros(),
    ),
  );

  private readonly searchBarRef = viewChild<M3SearchBarComponent>('searchBarRef');
  private readonly neighborhoodDropdownRef =
    viewChild<FilterDropdownComponent>('neighborhoodDropdownRef');
  private readonly tipologiaDropdownRef =
    viewChild<FilterDropdownComponent>('tipologiaDropdownRef');

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const parsed = explorerHelpers.parseExplorerQueryParams(map);
      explorerHelpers.applyExplorerParamsToService(this.lancamentosService, parsed);
      this.searchInput.set(parsed.q);
    });
  }

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
  }

  closeOtherMenus(except?: ExplorerDropdownKey): void {
    if (except !== 'neighborhood') this.neighborhoodMenuOpen.set(false);
    if (except !== 'tipologia') this.tipologiaMenuOpen.set(false);
    if (except !== 'price') this.priceMenuOpen.set(false);
    if (except !== 'area') this.areaMenuOpen.set(false);
    if (except !== 'parking') this.parkingMenuOpen.set(false);
    if (except !== 'delivery') this.deliveryMenuOpen.set(false);
    if (except !== 'sort') this.sortMenuOpen.set(false);
  }

  closeMenus(): void {
    this.closeOtherMenus();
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

  selectPriceOption(value: string): void {
    this.closeMenus();
    const next = value === 'todos' ? null : explorerHelpers.parseOptionalPresetInt(value);
    this.lancamentosService.setMaxPriceFilter(next);
    this.syncQueryParams({ precoMax: next });
  }

  selectAreaOption(value: string): void {
    this.closeMenus();
    const next = value === 'todas' ? null : explorerHelpers.parseOptionalPresetInt(value);
    this.lancamentosService.setMinAreaFilter(next);
    this.syncQueryParams({ metragemMin: next });
  }

  selectParkingOption(value: string): void {
    this.closeMenus();
    const next = explorerHelpers.parseParkingOptionValue(value);
    this.lancamentosService.setParkingFilter(next);
    this.syncQueryParams({ vagas: next });
  }

  selectDeliveryOption(value: string): void {
    this.closeMenus();
    const next = value === 'todas' ? null : explorerHelpers.parseOptionalPresetInt(value);
    this.lancamentosService.setDeliveryYearFilter(next);
    this.syncQueryParams({ entrega: next });
  }

  selectSortOption(value: string): void {
    this.closeMenus();
    const next = explorerHelpers.parseSortOptionValue(value);
    this.lancamentosService.setSortBy(next);
    this.syncQueryParams({ ordenar: next });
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

    const activeBairro = this.bairroFilter().trim();
    const conflictsWithBairro =
      activeBairro.length > 0 &&
      launch.bairro.trim().length > 0 &&
      activeBairro.toLowerCase() !== launch.bairro.trim().toLowerCase();

    if (conflictsWithBairro) {
      this.lancamentosService.setBairroFilter('');
      this.syncQueryParams({ q: trimmedName, bairro: '' });
      return;
    }

    this.syncQueryParams({ q: trimmedName });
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

  isNeighborhoodActive(bairro: string): boolean {
    return this.bairroFilter().trim().toLowerCase() === bairro.trim().toLowerCase();
  }

  clearFilters(): void {
    this.closeMenus();
    this.searchInput.set('');
    this.lancamentosService.setActiveFilter('Todos');
    explorerHelpers.applyExplorerParamsToService(
      this.lancamentosService,
      explorerHelpers.DEFAULT_EXPLORER_PARAMS,
    );
    this.syncQueryParams(explorerHelpers.EMPTY_EXPLORER_QUERY_UPDATES);
    this.searchBarRef()?.focusInput();
  }

  private syncQueryParams(updates: ExplorerQueryParamUpdates): void {
    const currentTipologia = this.tipologiaFilter().trim();
    const mergedUpdates: ExplorerQueryParamUpdates = {
      q: this.searchInput().trim(),
      bairro: this.bairroFilter().trim(),
      tipologia: currentTipologia && currentTipologia !== 'Todas' ? currentTipologia : '',
      objetivo: this.objetivoFilter() ?? '',
      precoMax: this.maxPriceFilter(),
      metragemMin: this.minAreaFilter(),
      vagas: this.parkingFilter(),
      entrega: this.deliveryYearFilter(),
      ordenar: this.sortBy(),
      ...updates,
    };
    const queryParams = explorerHelpers.buildExplorerQueryParamsPatch(mergedUpdates);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
