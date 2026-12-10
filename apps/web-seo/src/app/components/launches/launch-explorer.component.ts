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
  LancamentosService,
  UtmService,
  type BairroSummary,
  type LancamentoSummary,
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
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import * as h from './launch-explorer.helpers';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
import { scrollMapCardIntoView } from './launch-map.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

type DropdownKey =
  'neighborhood' | 'tipologia' | 'price' | 'area' | 'parking' | 'delivery' | 'sort';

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
  readonly maxPriceFilter = this.lancamentosService.maxPriceFilter;
  readonly minAreaFilter = this.lancamentosService.minAreaFilter;
  readonly parkingFilter = this.lancamentosService.parkingFilter;
  readonly deliveryYearFilter = this.lancamentosService.deliveryYearFilter;
  readonly sortBy = this.lancamentosService.sortBy;
  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly tipologiaOptions = h.TIPOLOGIA_DROPDOWN_OPTIONS;
  readonly priceOptions = h.PRICE_DROPDOWN_OPTIONS;
  readonly areaOptions = h.AREA_DROPDOWN_OPTIONS;
  readonly parkingOptions = h.PARKING_DROPDOWN_OPTIONS;
  readonly deliveryOptions = h.DELIVERY_DROPDOWN_OPTIONS;
  readonly sortOptions = h.SORT_DROPDOWN_OPTIONS;
  readonly bairrosGuides = this.bairrosService.bairros;

  readonly neighborhoodGuideLinks = computed<readonly NeighborhoodGuideLink[]>(() =>
    this.bairrosGuides().map((guide) => ({ label: guide.nome, route: `/bairros/${guide.slug}` })),
  );

  readonly searchInput = signal('');
  readonly neighborhoodMenuOpen = signal(false);
  readonly tipologiaMenuOpen = signal(false);
  readonly priceMenuOpen = signal(false);
  readonly areaMenuOpen = signal(false);
  readonly parkingMenuOpen = signal(false);
  readonly deliveryMenuOpen = signal(false);
  readonly sortMenuOpen = signal(false);
  readonly viewMode = signal<h.ExplorerViewMode>('lista');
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
  readonly selectedNeighborhoodValue = computed(() => {
    const active = this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro));
    return active ?? (this.bairroFilter().trim() || 'Todos');
  });
  readonly selectedTipologiaValue = computed(() => this.tipologiaFilter().trim() || 'Todas');
  readonly selectedPriceValue = computed(() => String(this.maxPriceFilter() ?? 'todos'));
  readonly selectedAreaValue = computed(() => String(this.minAreaFilter() ?? 'todas'));
  readonly selectedParkingValue = computed(() => this.parkingFilter());
  readonly selectedDeliveryValue = computed(() => String(this.deliveryYearFilter() ?? 'todas'));
  readonly selectedSortValue = computed(() => this.sortBy());

  readonly selectedNeighborhoodLabel = computed(
    () => `Bairro: ${this.selectedNeighborhoodValue()}`,
  );
  readonly selectedTipologiaLabel = computed(() => `Tipologia: ${this.selectedTipologiaValue()}`);
  readonly activePriceLabel = computed(() => h.getPricePresetLabel(this.maxPriceFilter()));
  readonly selectedPriceLabel = computed(() => `Preço: ${this.activePriceLabel() ?? 'Todos'}`);
  readonly activeAreaPreset = computed(() => h.getAreaPreset(this.minAreaFilter()));
  readonly selectedAreaLabel = computed(
    () => `Metragem: ${this.activeAreaPreset()?.shortLabel ?? 'Todas'}`,
  );
  readonly activeParkingPreset = computed(() => h.getParkingPreset(this.parkingFilter()));
  readonly selectedParkingLabel = computed(
    () => `Vagas: ${this.activeParkingPreset()?.shortLabel ?? 'Todas'}`,
  );
  readonly activeDeliveryLabel = computed(() =>
    h.getDeliveryPresetLabel(this.deliveryYearFilter()),
  );
  readonly selectedDeliveryLabel = computed(
    () => `Entrega: ${this.activeDeliveryLabel() ?? 'Todas'}`,
  );
  readonly selectedSortLabel = computed(() => `Ordenar: ${h.getSortOptionLabel(this.sortBy())}`);

  private readonly filterSnapshot = computed(() =>
    h.readExplorerFilterSnapshot(this.lancamentosService),
  );
  readonly searchedTerm = computed(() => h.formatExplorerSearchedTerm(this.filterSnapshot()));
  readonly hasActiveFilters = computed(() => h.hasActiveExplorerFilters(this.filterSnapshot()));
  readonly whatsappConciergeHref = computed(() =>
    this.utmService.buildWhatsAppUrl(h.formatExplorerConciergeMessage(this.searchedTerm())),
  );

  readonly matchedBairroGuide = computed<BairroSummary | null>(() =>
    h.resolveMatchedBairroGuide(this.bairrosGuides(), this.bairroFilter(), this.searchQuery()),
  );

  readonly relaxationOptions = computed<readonly h.FilterRelaxationOption[]>(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : h.computeFilterRelaxationOptions({ items: this.lancamentos(), ...this.filterSnapshot() }),
  );

  readonly nearbyRecoveryLaunches = computed<readonly LancamentoSummary[]>(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : h.resolveNearbyRecoveryLaunches({
          matchedBairro: this.matchedBairroGuide(),
          bairros: this.bairrosGuides(),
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
      const parsed = h.parseExplorerQueryParams(map);
      h.applyExplorerParamsToService(this.lancamentosService, parsed);
      this.searchInput.set(parsed.q);
      this.viewMode.set(parsed.visao);
    });
  }

  setViewMode(mode: h.ExplorerViewMode): void {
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

  closeOtherMenus(except?: DropdownKey): void {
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
    const next = value === 'todos' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setMaxPriceFilter(next);
    this.syncQueryParams({ precoMax: next });
  }

  selectAreaOption(value: string): void {
    this.closeMenus();
    const next = value === 'todas' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setMinAreaFilter(next);
    this.syncQueryParams({ metragemMin: next });
  }

  selectParkingOption(value: string): void {
    this.closeMenus();
    const next = h.parseParkingOptionValue(value);
    this.lancamentosService.setParkingFilter(next);
    this.syncQueryParams({ vagas: next });
  }

  selectDeliveryOption(value: string): void {
    this.closeMenus();
    const next = value === 'todas' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setDeliveryYearFilter(next);
    this.syncQueryParams({ entrega: next });
  }

  selectSortOption(value: string): void {
    this.closeMenus();
    const next = h.parseSortOptionValue(value);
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
    const clearBairro = h.doesLaunchConflictWithBairro(this.bairroFilter(), launch.bairro);
    if (clearBairro) this.lancamentosService.setBairroFilter('');
    this.syncQueryParams(clearBairro ? { q: trimmedName, bairro: '' } : { q: trimmedName });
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

  applyRelaxation(key: h.FilterRelaxationKey): void {
    h.applyExplorerRelaxation(key, this, () => this.lancamentosService.setActiveFilter('Todos'));
  }

  isNeighborhoodActive(bairro: string): boolean {
    return this.bairroFilter().trim().toLowerCase() === bairro.trim().toLowerCase();
  }

  clearFilters(): void {
    this.closeMenus();
    this.searchInput.set('');
    this.lancamentosService.setActiveFilter('Todos');
    h.applyExplorerParamsToService(this.lancamentosService, h.DEFAULT_EXPLORER_PARAMS);
    this.syncQueryParams(h.EMPTY_EXPLORER_QUERY_UPDATES);
    this.searchBarRef()?.focusInput();
  }

  private syncQueryParams(updates: h.ExplorerQueryParamUpdates): void {
    const queryParams = h.buildMergedExplorerQueryParams(
      this.filterSnapshot(),
      this.searchInput(),
      this.viewMode(),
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
