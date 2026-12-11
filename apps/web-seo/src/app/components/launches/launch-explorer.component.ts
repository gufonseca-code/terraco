import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  BairrosService,
  LancamentosService,
  LiveAnnouncerService,
  QUICK_NEIGHBORHOODS,
  UtmService,
} from '../../core';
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
import { scrollMapCardIntoView } from './launch-map.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';
import { MobileFilterSheetComponent } from './mobile-filter-sheet.component';

const SEARCH_URL_SYNC_DEBOUNCE_MS = 280;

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
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly utmService = inject(UtmService);
  private wasShowingLoading = false;
  private readonly searchUrlSync = h.createDebouncedTask();
  private pendingUrlSearchSync: string | null = null;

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
  private readonly menus = h.createExplorerDropdownMenus();
  readonly neighborhoodMenuOpen = this.menus.neighborhood;
  readonly tipologiaMenuOpen = this.menus.tipologia;
  readonly priceMenuOpen = this.menus.price;
  readonly areaMenuOpen = this.menus.area;
  readonly parkingMenuOpen = this.menus.parking;
  readonly deliveryMenuOpen = this.menus.delivery;
  readonly sortMenuOpen = this.menus.sort;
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
  private readonly labels = computed(() =>
    h.buildExplorerLabels(this.selectedValues(), this.activePresets(), this.sortBy()),
  );
  readonly selectedNeighborhoodLabel = computed(() => this.labels().neighborhood);
  readonly selectedTipologiaLabel = computed(() => this.labels().tipologia);
  readonly selectedPriceLabel = computed(() => this.labels().price);
  readonly selectedAreaLabel = computed(() => this.labels().area);
  readonly selectedParkingLabel = computed(() => this.labels().parking);
  readonly selectedDeliveryLabel = computed(() => this.labels().delivery);
  readonly selectedSortLabel = computed(() => this.labels().sort);
  readonly searchedTerm = computed(() => h.formatExplorerSearchedTerm(this.snapshot()));
  readonly emptyStateHeading = computed(() => h.formatExplorerEmptyStateHeading(this.snapshot()));
  readonly hasActiveFilters = computed(() => h.hasActiveExplorerFilters(this.snapshot()));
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
  private readonly recovery = computed(() =>
    h.computeExplorerRecoveryState({
      hasResults: this.filteredLancamentos().length > 0,
      isLoading: this.isLoading(),
      listError: this.listError(),
      items: this.lancamentos(),
      snapshot: this.snapshot(),
      matchedBairro: this.matchedBairroGuide(),
      bairros: this.bairrosService.bairros(),
    }),
  );
  readonly relaxationOptions = computed(() => this.recovery().relaxationOptions);
  readonly nearbyRecoveryLaunches = computed(() => this.recovery().nearbyRecoveryLaunches);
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
  private suppressInboundPromotion = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.searchUrlSync.cancel());
    effect(() => {
      const showing = !this.listError() && this.isLoading() && this.lancamentos().length === 0;
      if (showing && !this.wasShowingLoading)
        this.liveAnnouncer.announce('Carregando lançamentos.');
      this.wasShowingLoading = showing;
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const synced = h.syncExplorerInboundRouteParams(map, this.lancamentosService, {
        currentInput: this.searchInput(),
        pendingSyncedQ: this.pendingUrlSearchSync,
        hasPendingDebounce: this.searchUrlSync.isPending(),
        suppressInboundPromotion: this.suppressInboundPromotion,
        knownNeighborhoodNames: this.knownNeighborhoodNames(),
      });
      this.pendingUrlSearchSync = synced.nextPendingSyncedQ;
      if (synced.nextInput !== null) {
        this.searchUrlSync.cancel();
        this.searchInput.set(synced.nextInput);
      }
      this.viewMode.set(synced.viewMode);
      if (synced.promotedBairro && this.isBrowser) {
        this.syncQueryParams({ q: '', bairro: synced.promotedBairro });
      }
    });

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

  onCardSelected = (slug: string): void => this.selectedLaunchSlug.set(slug);
  onLaunchHovered = (slug: string | null): void => this.hoveredLaunchSlug.set(slug);

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
    if (!this.isBrowser) return;
    this.searchUrlSync.schedule(
      () => this.syncQueryParams({ q: this.searchInput().trim() }),
      SEARCH_URL_SYNC_DEBOUNCE_MS,
    );
  }

  closeOtherMenus = (except?: h.ExplorerDropdownKey): void =>
    h.closeDropdownStates(this.menus, except);

  openMobileFilters(): void {
    this.closeOtherMenus();
    this.mobileFiltersOpen.set(true);
  }

  dismissActiveFilterChip(event: Event, key: h.ActiveFilterChipKey): void {
    const chips = this.activeFilterChips().map((ref) => ref.nativeElement);
    h.applyActiveFilterChipDismissal(key, this);
    this.pendingChipFocusIndex.set(h.findDismissedChipIndex(event, chips));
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
    this.syncQueryParams(
      h.applyExplorerSearchSubmitted(this.lancamentosService, this.searchInput, term),
    );

  onAutocompleteNeighborhoodSelected = (bairro: string): void =>
    this.syncQueryParams(
      h.applyExplorerAutocompleteNeighborhood(this.lancamentosService, this.searchInput, bairro),
    );

  onAutocompleteLaunchSelected = (launch: LaunchSuggestion): void =>
    this.syncQueryParams(
      h.applyExplorerAutocompleteLaunch(
        this.lancamentosService,
        this.searchInput,
        launch,
        this.bairroFilter(),
      ),
    );

  selectNeighborhood(bairro: string): void {
    const activeQuery = this.searchInput().trim() || this.searchQuery().trim();
    this.syncQueryParams(
      h.applyExplorerNeighborhoodSelection(
        this.lancamentosService,
        this.searchInput,
        bairro,
        activeQuery,
        this.knownNeighborhoodNames(),
        this.lancamentos(),
      ),
    );
  }

  clearBairro = (): void => this.syncQueryParams(h.clearExplorerBairro(this.lancamentosService));

  clearSearchQuery = (): void =>
    this.syncQueryParams(h.clearExplorerSearchQuery(this.lancamentosService, this.searchInput));

  selectTipologia = (tipologia: string): void =>
    this.syncQueryParams(h.applyExplorerTipologia(this.lancamentosService, tipologia));

  clearObjetivo = (): void =>
    this.syncQueryParams(h.clearExplorerObjetivo(this.lancamentosService));

  applyRelaxation = (key: h.FilterRelaxationKey): void =>
    h.applyExplorerRelaxation(key, this, () => this.lancamentosService.setActiveFilter('Todos'));

  retryLaunches = (): void => void this.lancamentosService.retryList?.();

  clearFilters(): void {
    this.closeOtherMenus();
    this.searchInput.set('');
    this.lancamentosService.setActiveFilter('Todos');
    h.applyExplorerParamsToService(this.lancamentosService, h.DEFAULT_EXPLORER_PARAMS);
    this.syncQueryParams(h.EMPTY_EXPLORER_QUERY_UPDATES);
    this.searchBarRef()?.focusInput();
  }

  private commitPresetOption(kind: h.ExplorerPresetOptionKind, value: string): void {
    this.closeOtherMenus();
    this.syncQueryParams(h.applyExplorerPresetOption(this.lancamentosService, kind, value));
  }

  private syncQueryParams(updates: h.ExplorerQueryParamUpdates): void {
    this.searchUrlSync.cancel();
    this.suppressInboundPromotion = true;
    void h
      .navigateExplorerQueryParams(
        this.router,
        this.route,
        this.snapshot(),
        this.searchInput(),
        this.viewMode(),
        updates,
        (q) => (this.pendingUrlSearchSync = q),
        () => this.pendingUrlSearchSync,
      )
      .finally(() => (this.suppressInboundPromotion = false));
  }
}
