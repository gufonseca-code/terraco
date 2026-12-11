import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { BairrosService, LancamentosService, QUICK_NEIGHBORHOODS, UtmService } from '../../core';
import { BreadcrumbComponent, type BreadcrumbItem } from '../shared/breadcrumb.component';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { FilterDropdownComponent } from '../shared/filter-dropdown.component';
import { InlineErrorRecoveryComponent } from '../shared/inline-error-recovery.component';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { NeighborhoodGuidesNavComponent } from '../shared/neighborhood-guides-nav.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';
import * as h from './launch-explorer.helpers';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
import { scrollMapCardIntoView, scrollMapContainerIntoView } from './launch-map.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';
import { MobileFilterSheetComponent } from './mobile-filter-sheet.component';

const SEARCH_URL_SYNC_DEBOUNCE_MS = 280;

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
    InlineErrorRecoveryComponent,
    M3ButtonDirective,
    M3ChipDirective,
    M3GroupDirective,
    M3GroupItemDirective,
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  readonly lancamentos = this.lancamentosService.lancamentos;
  readonly breadcrumbs: readonly BreadcrumbItem[] = h.EXPLORER_BREADCRUMBS;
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
  readonly listError = computed<boolean>(() => this.lancamentosService.listError?.() ?? false);
  readonly dropdownOptions = h.EXPLORER_DROPDOWN_OPTIONS;
  readonly neighborhoodGuideLinks = computed(() =>
    h.buildNeighborhoodGuideLinks(this.bairrosService.bairros()),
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
    return slug && this.filteredLancamentos().some((i) => i.slug === slug) ? slug : null;
  });
  readonly neighborhoodOptions = computed(() =>
    h.buildNeighborhoodOptions(this.quickNeighborhoods()),
  );
  private readonly knownNeighborhoodNames = computed(() =>
    h.collectKnownNeighborhoodNames(
      this.quickNeighborhoods(),
      this.lancamentos(),
      this.bairrosService.bairros(),
      QUICK_NEIGHBORHOODS,
    ),
  );
  private readonly snapshot = computed(() => h.readExplorerFilterSnapshot(this.lancamentosService));
  readonly hasActiveNeighborhood = computed(() => this.bairroFilter().trim().length > 0);
  readonly selectedValues = computed(() =>
    h.buildExplorerSelectedValues(this.quickNeighborhoods(), this.snapshot()),
  );
  readonly activePresets = computed(() => h.buildExplorerActivePresets(this.snapshot()));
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
  readonly searchedTerm = computed(() => h.formatExplorerSearchedTerm(this.snapshot()));
  readonly emptyStateHeading = computed(() => h.formatExplorerEmptyStateHeading(this.snapshot()));
  readonly hasActiveFilters = computed(() => h.hasActiveExplorerFilters(this.snapshot()));
  readonly activeFilterChipItems = computed(() => h.buildActiveFilterChips(this.snapshot()));
  readonly hasActiveFilterChips = computed(() => h.hasActiveFilterChips(this.snapshot()));
  readonly activeSheetFilterCount = computed(() => h.countActiveSheetFilters(this.snapshot()));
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
    this.filteredLancamentos().length > 0 || this.isLoading() || this.listError()
      ? []
      : h.computeFilterRelaxationOptions({ items: this.lancamentos(), ...this.snapshot() }),
  );
  readonly nearbyRecoveryLaunches = computed(() =>
    this.filteredLancamentos().length > 0 || this.isLoading() || this.listError()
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
  private readonly urlSync = h.createExplorerUrlSync({
    router: this.router,
    route: this.route,
    service: this.lancamentosService,
    isBrowser: this.isBrowser,
    searchInput: this.searchInput,
    viewMode: this.viewMode,
    snapshot: () => this.snapshot(),
    knownNeighborhoodNames: () => this.knownNeighborhoodNames(),
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.urlSync.cancel());
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((map) => this.urlSync.handleQueryParamMap(map));

    afterRenderEffect(() => {
      const removedIndex = this.pendingChipFocusIndex();
      if (removedIndex === null) return;
      this.pendingChipFocusIndex.set(null);
      if (!this.isBrowser) return;
      h.restoreDismissedChipFocus(
        this.document,
        this.activeFilterChips().map((ref) => ref.nativeElement),
        removedIndex,
        this.mobileFiltersTriggerRef()?.nativeElement,
      );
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

  onCardSelected = (slug: string): void => {
    this.selectedLaunchSlug.set(slug);
    if (this.isBrowser) scrollMapContainerIntoView(this.document);
  };
  onLaunchHovered = (slug: string | null): void => this.hoveredLaunchSlug.set(slug);

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
    this.urlSync.scheduleSearchSync(SEARCH_URL_SYNC_DEBOUNCE_MS);
  }

  closeOtherMenus(except?: DropdownKey): void {
    const menus: Record<DropdownKey, typeof this.neighborhoodMenuOpen> = {
      neighborhood: this.neighborhoodMenuOpen,
      tipologia: this.tipologiaMenuOpen,
      price: this.priceMenuOpen,
      area: this.areaMenuOpen,
      parking: this.parkingMenuOpen,
      delivery: this.deliveryMenuOpen,
      sort: this.sortMenuOpen,
    };
    h.closeDropdownStates(menus, except);
  }

  openMobileFilters(): void {
    this.closeOtherMenus();
    this.mobileFiltersOpen.set(true);
  }

  removeActiveFilterChip(key: h.ActiveFilterChipKey, index: number): void {
    h.applyActiveFilterChipDismissal(key, this);
    this.pendingChipFocusIndex.set(index >= 0 ? index : 0);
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

  selectPriceOption = (value: string): void => this.commitPresetOption('price', value);
  selectAreaOption = (value: string): void => this.commitPresetOption('area', value);
  selectParkingOption = (value: string): void => this.commitPresetOption('parking', value);
  selectDeliveryOption = (value: string): void => this.commitPresetOption('delivery', value);
  selectSortOption = (value: string): void => this.commitPresetOption('sort', value);
  onSearchSubmitted = (term: string): void =>
    this.syncQueryParams(h.commitSearchSubmission(this.lancamentosService, this.searchInput, term));
  onAutocompleteNeighborhoodSelected = (bairro: string): void =>
    this.syncQueryParams(
      h.commitAutocompleteNeighborhoodSelection(this.lancamentosService, this.searchInput, bairro),
    );
  onAutocompleteLaunchSelected = (launch: LaunchSuggestion): void =>
    this.syncQueryParams(
      h.commitAutocompleteLaunchSelection(
        this.lancamentosService,
        this.searchInput,
        this.bairroFilter(),
        launch,
      ),
    );
  selectNeighborhood = (bairro: string): void =>
    this.syncQueryParams(
      h.commitNeighborhoodSelection(
        this.lancamentosService,
        this.searchInput,
        this.searchInput().trim() || this.searchQuery().trim(),
        bairro,
        this.knownNeighborhoodNames(),
        this.lancamentos(),
      ),
    );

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

  applyRelaxation = (key: h.FilterRelaxationKey): void =>
    h.applyExplorerRelaxation(key, this, () => this.lancamentosService.setActiveFilter('Todos'));
  retryLaunches = (): void => void this.lancamentosService.retryList?.();

  clearFilters(): void {
    this.closeOtherMenus();
    h.commitClearFilters(this.lancamentosService, this.searchInput);
    this.syncQueryParams(h.EMPTY_EXPLORER_QUERY_UPDATES);
    this.searchBarRef()?.focusInput();
  }

  private commitPresetOption(kind: h.ExplorerPresetOptionKind, value: string): void {
    this.closeOtherMenus();
    this.syncQueryParams(h.applyExplorerPresetOption(this.lancamentosService, kind, value));
  }

  private syncQueryParams(updates: h.ExplorerQueryParamUpdates): void {
    this.urlSync.sync(updates);
  }
}
