import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BairrosService, LancamentosService, UtmService } from '../../core';
import { BreadcrumbComponent, type BreadcrumbItem } from '../shared/breadcrumb.component';
import { focusAdjacentOrFallback } from '../shared/dialog.utils';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { FilterDropdownComponent } from '../shared/filter-dropdown.component';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { NeighborhoodGuidesNavComponent } from '../shared/neighborhood-guides-nav.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import * as h from './launch-explorer.helpers';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
import { scrollMapCardIntoView } from './launch-map.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';
import { MobileFilterSheetComponent } from './mobile-filter-sheet.component';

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
    MobileFilterSheetComponent,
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
  readonly dropdownOptions = h.EXPLORER_DROPDOWN_OPTIONS;
  readonly neighborhoodGuideLinks = computed(() =>
    this.bairrosService.bairros().map((g) => ({ label: g.nome, route: `/bairros/${g.slug}` })),
  );

  readonly searchInput = signal('');
  readonly neighborhoodMenuOpen = signal(false);
  readonly tipologiaMenuOpen = signal(false);
  readonly priceMenuOpen = signal(false);
  readonly areaMenuOpen = signal(false);
  readonly parkingMenuOpen = signal(false);
  readonly deliveryMenuOpen = signal(false);
  readonly sortMenuOpen = signal(false);
  readonly mobileFiltersOpen = signal(false);
  readonly viewMode = signal<h.ExplorerViewMode>('lista');
  readonly isMapView = computed(() => this.viewMode() === 'mapa');
  readonly selectedLaunchSlug = signal<string | null>(null);
  readonly hoveredLaunchSlug = signal<string | null>(null);
  readonly activeSelectedSlug = computed(() => {
    const slug = this.selectedLaunchSlug();
    return slug && this.filteredLancamentos().some((item) => item.slug === slug) ? slug : null;
  });

  readonly neighborhoodOptions = computed(() => [
    { value: 'Todos', label: 'Todos os bairros' },
    ...this.quickNeighborhoods().map((bairro) => ({ value: bairro, label: bairro })),
  ]);

  private readonly filterSnapshot = computed(() =>
    h.readExplorerFilterSnapshot(this.lancamentosService),
  );
  readonly hasActiveNeighborhood = computed(() => this.bairroFilter().trim().length > 0);
  readonly selectedValues = computed(() =>
    h.buildExplorerSelectedValues(this.quickNeighborhoods(), this.filterSnapshot()),
  );
  readonly activePresets = computed(() => h.buildExplorerActivePresets(this.filterSnapshot()));

  readonly selectedNeighborhoodLabel = computed(
    () => `Bairro: ${this.selectedValues().neighborhood}`,
  );
  readonly selectedTipologiaLabel = computed(() => `Tipologia: ${this.selectedValues().tipologia}`);
  readonly selectedPriceLabel = computed(() => `Preço: ${this.activePresets().price ?? 'Todos'}`);
  readonly selectedAreaLabel = computed(
    () => `Metragem: ${this.activePresets().area?.shortLabel ?? 'Todas'}`,
  );
  readonly selectedParkingLabel = computed(
    () => `Vagas: ${this.activePresets().parking?.shortLabel ?? 'Todas'}`,
  );
  readonly selectedDeliveryLabel = computed(
    () => `Entrega: ${this.activePresets().delivery ?? 'Todas'}`,
  );
  readonly selectedSortLabel = computed(() => `Ordenar: ${h.getSortOptionLabel(this.sortBy())}`);
  readonly searchedTerm = computed(() => h.formatExplorerSearchedTerm(this.filterSnapshot()));
  readonly hasActiveFilters = computed(() => h.hasActiveExplorerFilters(this.filterSnapshot()));
  readonly hasActiveFilterChips = computed(() => h.hasActiveFilterChips(this.filterSnapshot()));
  readonly activeSheetFilterCount = computed(() =>
    h.countActiveSheetFilters(this.filterSnapshot()),
  );
  readonly whatsappConciergeHref = computed(() =>
    this.utmService.buildWhatsAppUrl(h.formatExplorerConciergeMessage(this.searchedTerm())),
  );
  readonly matchedBairroGuide = computed(() =>
    h.resolveMatchedBairroGuide(
      this.bairrosService.bairros(),
      this.bairroFilter(),
      this.searchQuery(),
    ),
  );
  readonly relaxationOptions = computed(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : h.computeFilterRelaxationOptions({ items: this.lancamentos(), ...this.filterSnapshot() }),
  );
  readonly nearbyRecoveryLaunches = computed(() =>
    this.filteredLancamentos().length > 0 || this.isLoading()
      ? []
      : h.resolveNearbyRecoveryLaunches({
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
  readonly mobileFiltersTriggerRef =
    viewChild<ElementRef<HTMLButtonElement>>('mobileFiltersTriggerRef');
  private readonly activeFilterChips =
    viewChildren<ElementRef<HTMLButtonElement>>('activeFilterChip');
  private readonly pendingChipFocusIndex = signal<number | null>(null);

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const parsed = h.parseExplorerQueryParams(map);
      h.applyExplorerParamsToService(this.lancamentosService, parsed);
      this.searchInput.set(parsed.q);
      this.viewMode.set(parsed.visao);
    });

    afterRenderEffect(() => {
      const removedIndex = this.pendingChipFocusIndex();
      if (removedIndex === null) return;
      this.pendingChipFocusIndex.set(null);
      if (!this.isBrowser) return;
      const chips = this.activeFilterChips().map((ref) => ref.nativeElement);
      const fallback = () =>
        h.resolveExplorerFocusFallback(
          this.document,
          this.mobileFiltersTriggerRef()?.nativeElement,
        );
      focusAdjacentOrFallback(chips, removedIndex, fallback);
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

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
  }

  closeOtherMenus(except?: DropdownKey): void {
    const entries: readonly [DropdownKey, typeof this.sortMenuOpen][] = [
      ['neighborhood', this.neighborhoodMenuOpen],
      ['tipologia', this.tipologiaMenuOpen],
      ['price', this.priceMenuOpen],
      ['area', this.areaMenuOpen],
      ['parking', this.parkingMenuOpen],
      ['delivery', this.deliveryMenuOpen],
      ['sort', this.sortMenuOpen],
    ];
    for (const [key, state] of entries) if (key !== except) state.set(false);
  }

  openMobileFilters(): void {
    this.closeOtherMenus();
    this.mobileFiltersOpen.set(true);
  }

  dismissActiveFilterChip(event: Event, key: h.ActiveFilterChipKey): void {
    const chips = this.activeFilterChips().map((ref) => ref.nativeElement);
    const removedIndex = h.findDismissedChipIndex(event, chips);
    h.applyActiveFilterChipDismissal(key, this);
    this.pendingChipFocusIndex.set(removedIndex);
  }

  selectNeighborhoodOption(bairro: string, focusTrigger = true): void {
    this.closeOtherMenus();
    if (bairro === 'Todos') this.clearBairro();
    else this.selectNeighborhood(bairro);
    if (focusTrigger) this.neighborhoodDropdownRef()?.focusTrigger();
  }

  selectTipologiaOption(tipologia: string): void {
    this.closeOtherMenus();
    this.selectTipologia(tipologia);
    this.tipologiaDropdownRef()?.focusTrigger();
  }

  selectPriceOption(value: string): void {
    this.closeOtherMenus();
    const next = value === 'todos' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setMaxPriceFilter(next);
    this.syncQueryParams({ precoMax: next });
  }

  selectAreaOption(value: string): void {
    this.closeOtherMenus();
    const next = value === 'todas' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setMinAreaFilter(next);
    this.syncQueryParams({ metragemMin: next });
  }

  selectParkingOption(value: string): void {
    this.closeOtherMenus();
    const next = h.parseParkingOptionValue(value);
    this.lancamentosService.setParkingFilter(next);
    this.syncQueryParams({ vagas: next });
  }

  selectDeliveryOption(value: string): void {
    this.closeOtherMenus();
    const next = value === 'todas' ? null : h.parseOptionalPresetInt(value);
    this.lancamentosService.setDeliveryYearFilter(next);
    this.syncQueryParams({ entrega: next });
  }

  selectSortOption(value: string): void {
    this.closeOtherMenus();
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

  clearFilters(): void {
    this.closeOtherMenus();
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
