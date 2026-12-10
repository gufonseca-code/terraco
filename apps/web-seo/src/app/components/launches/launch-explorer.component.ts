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
import {
  BairrosService,
  type GeoBounds,
  LancamentosService,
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
  readonly boundsFilter = computed(() => this.lancamentosService.boundsFilter?.() ?? null);
  readonly sortBy = this.lancamentosService.sortBy;
  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly listError = computed<boolean>(() => this.lancamentosService.listError?.() ?? false);
  readonly dropdownOptions = h.EXPLORER_DROPDOWN_OPTIONS;
  readonly neighborhoodGuideLinks = computed(() =>
    h.buildNeighborhoodGuideLinks(this.bairrosService.bairros()),
  );

  readonly searchInput = signal('');
  private readonly dropdownMenus = h.createExplorerDropdownMenus();
  readonly neighborhoodMenuOpen = this.dropdownMenus.neighborhood;
  readonly tipologiaMenuOpen = this.dropdownMenus.tipologia;
  readonly priceMenuOpen = this.dropdownMenus.price;
  readonly areaMenuOpen = this.dropdownMenus.area;
  readonly parkingMenuOpen = this.dropdownMenus.parking;
  readonly deliveryMenuOpen = this.dropdownMenus.delivery;
  readonly sortMenuOpen = this.dropdownMenus.sort;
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
  readonly dropdownLabels = computed(() =>
    h.buildExplorerDropdownLabels(this.selectedValues(), this.activePresets(), this.sortBy()),
  );
  readonly selectedNeighborhoodLabel = () => this.dropdownLabels().neighborhood;
  readonly selectedTipologiaLabel = () => this.dropdownLabels().tipologia;
  readonly selectedPriceLabel = () => this.dropdownLabels().price;
  readonly selectedAreaLabel = () => this.dropdownLabels().area;
  readonly selectedParkingLabel = () => this.dropdownLabels().parking;
  readonly selectedDeliveryLabel = () => this.dropdownLabels().delivery;
  readonly selectedSortLabel = () => this.dropdownLabels().sort;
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
  private readonly emptyRecovery = computed(() =>
    h.buildExplorerEmptyRecovery(
      this.filteredLancamentos().length === 0 && !this.isLoading() && !this.listError(),
      () => h.computeFilterRelaxationOptions({ items: this.lancamentos(), ...this.snapshot() }),
      (relaxationOptionCount) =>
        h.resolveNearbyRecoveryLaunches({
          matchedBairro: this.matchedBairroGuide(),
          bairros: this.bairrosService.bairros(),
          allLaunches: this.lancamentos(),
          objetivoFilter: this.objetivoFilter(),
          relaxationOptionCount,
        }),
    ),
  );
  readonly relaxationOptions = () => this.emptyRecovery().relaxation;
  readonly nearbyRecoveryLaunches = () => this.emptyRecovery().nearby;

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

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const synced = h.syncInboundExplorerRouteParams(map, this.lancamentosService, {
        currentInput: this.searchInput(),
        pendingSyncedQ: this.pendingUrlSearchSync,
        searchUrlSync: this.searchUrlSync,
        suppressInboundPromotion: this.suppressInboundPromotion,
        knownNeighborhoodNames: this.knownNeighborhoodNames(),
        promote: h.promoteNeighborhoodQueryParam,
      });
      this.pendingUrlSearchSync = synced.nextPendingSyncedQ;
      this.searchInput.set(synced.searchInput);
      this.viewMode.set(synced.viewMode);
      if (synced.promotedBairro && this.isBrowser) {
        this.syncQueryParams({ q: '', bairro: synced.promotedBairro });
      }
    });

    afterRenderEffect(() =>
      h.flushPendingChipFocus(
        this.pendingChipFocusIndex,
        this.isBrowser,
        this.document,
        this.activeFilterChips(),
        this.mobileFiltersTriggerRef()?.nativeElement,
      ),
    );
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

  onMapBoundsChanged = (bounds: GeoBounds): void =>
    this.lancamentosService.setBoundsFilter?.(bounds);
  clearBoundsFilter = (): void => this.lancamentosService.setBoundsFilter?.(null);
  onCardSelected = (slug: string): void => this.selectedLaunchSlug.set(slug);
  onLaunchHovered = (slug: string | null): void => this.hoveredLaunchSlug.set(slug);

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
    if (this.isBrowser) {
      this.searchUrlSync.schedule(
        () => this.syncQueryParams({ q: this.searchInput().trim() }),
        SEARCH_URL_SYNC_DEBOUNCE_MS,
      );
    }
  }

  closeOtherMenus = (except?: DropdownKey): void =>
    h.closeDropdownStates(this.dropdownMenus, except);

  openMobileFilters = (): void => {
    this.closeOtherMenus();
    this.mobileFiltersOpen.set(true);
  };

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

  selectPriceOption = (value: string): void => this.commitPresetOption('price', value);
  selectAreaOption = (value: string): void => this.commitPresetOption('area', value);
  selectParkingOption = (value: string): void => this.commitPresetOption('parking', value);
  selectDeliveryOption = (value: string): void => this.commitPresetOption('delivery', value);
  selectSortOption = (value: string): void => this.commitPresetOption('sort', value);
  onSearchSubmitted = (term: string): void => this.runSearchAction({ type: 'submit', term });
  onAutocompleteNeighborhoodSelected = (bairro: string): void =>
    this.runSearchAction({ type: 'autocompleteNeighborhood', bairro });
  onAutocompleteLaunchSelected = (launch: LaunchSuggestion): void =>
    this.runSearchAction({
      type: 'autocompleteLaunch',
      name: launch.name,
      clearBairro: h.doesLaunchConflictWithBairro(this.bairroFilter(), launch.bairro),
    });

  selectNeighborhood(bairro: string): void {
    const trimmed = bairro.trim();
    const activeQuery = this.searchInput().trim() || this.searchQuery().trim();
    this.runSearchAction({
      type: 'selectNeighborhood',
      bairro: trimmed,
      clearQuery: h.doesQueryConflictWithBairro(
        activeQuery,
        trimmed,
        this.knownNeighborhoodNames(),
        this.lancamentos(),
      ),
    });
  }

  private runSearchAction(action: Parameters<typeof h.applyExplorerSearchAction>[3]): void {
    h.applyExplorerSearchAction(
      this.lancamentosService,
      (v) => this.searchInput.set(v),
      (u) => this.syncQueryParams(u),
      action,
    );
  }

  clearBairro = (): void => this.runSearchAction({ type: 'clearBairro' });
  clearSearchQuery = (): void => this.runSearchAction({ type: 'clearSearch' });
  selectTipologia = (tipologia: string): void =>
    this.runSearchAction({ type: 'tipologia', tipologia });
  clearObjetivo = (): void => this.runSearchAction({ type: 'clearObjetivo' });
  applyRelaxation = (key: h.FilterRelaxationKey): void =>
    h.applyExplorerRelaxation(key, this, () => this.lancamentosService.setActiveFilter('Todos'));
  retryLaunches = (): void => void this.lancamentosService.retryList?.();

  clearFilters(): void {
    this.closeOtherMenus();
    this.searchInput.set('');
    h.resetExplorerServiceFilters(this.lancamentosService, h.DEFAULT_EXPLORER_PARAMS);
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
    h.navigateExplorerQueryParams(
      this.router,
      this.route,
      this.snapshot(),
      this.searchInput(),
      this.viewMode(),
      updates,
      (q) => (this.pendingUrlSearchSync = q),
      () => this.pendingUrlSearchSync,
    );
    queueMicrotask(() => (this.suppressInboundPromotion = false));
  }
}
