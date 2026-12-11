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
  private suppressInboundPromotion = false;

  // Shared interaction state passed to the search/filter helpers in
  // launch-explorer.helpers.ts, so the handler bodies live there and this
  // component keeps one-line delegations.
  private readonly search: h.ExplorerSearchInteraction = {
    service: this.lancamentosService,
    searchInput: this.searchInput,
    searchQuery: this.searchQuery,
    bairroFilter: this.bairroFilter,
    lancamentos: this.lancamentos,
    knownNeighborhoodNames: this.knownNeighborhoodNames,
    viewMode: this.viewMode,
    selectedLaunchSlug: this.selectedLaunchSlug,
    hoveredLaunchSlug: this.hoveredLaunchSlug,
    isBrowser: this.isBrowser,
    syncQueryParams: (updates) => this.syncQueryParams(updates),
    scheduleSearchSync: (task) => this.searchUrlSync.schedule(task, SEARCH_URL_SYNC_DEBOUNCE_MS),
    closeOtherMenus: () => this.closeOtherMenus(),
    focusSearchInput: () => this.searchBarRef()?.focusInput(),
  };

  constructor() {
    this.destroyRef.onDestroy(() => this.searchUrlSync.cancel());

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const result = h.applyExplorerQueryParamSync(map, this.lancamentosService, {
        currentInput: this.searchInput(),
        pendingSyncedQ: this.pendingUrlSearchSync,
        hasPendingDebounce: this.searchUrlSync.isPending(),
      });
      this.pendingUrlSearchSync = result.nextPendingSyncedQ;
      if (result.shouldOverwriteInput) {
        this.searchUrlSync.cancel();
        this.searchInput.set(result.parsed.q);
      }
      this.viewMode.set(result.parsed.visao);
      const rawParsed = h.parseExplorerQueryParams(map);
      const { params: parsed, promoted } = this.suppressInboundPromotion
        ? { params: rawParsed, promoted: false }
        : h.promoteNeighborhoodQueryParam(rawParsed, this.knownNeighborhoodNames());
      // The promotion applies its own params; otherwise the input only follows
      // the URL when the guard above allowed the overwrite. An unconditional
      // set here would strip a trailing space (or continued typing) that an
      // echoed URL update just preserved.
      if (promoted) {
        h.applyExplorerParamsToService(this.lancamentosService, parsed);
        this.searchInput.set(parsed.q);
      } else if (result.shouldOverwriteInput) {
        this.searchInput.set(parsed.q);
      }
      this.viewMode.set(parsed.visao);
      if (promoted && this.isBrowser) {
        this.syncQueryParams({ q: '', bairro: parsed.bairro });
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

  setViewMode = (mode: h.ExplorerViewMode): void => h.setExplorerViewMode(this.search, mode);

  onMapPinSelected(slug: string | null): void {
    this.selectedLaunchSlug.set(slug);
    if (slug && this.isBrowser) scrollMapCardIntoView(this.document, slug);
  }

  onCardSelected = (slug: string): void => this.selectedLaunchSlug.set(slug);
  onLaunchHovered = (slug: string | null): void => this.hoveredLaunchSlug.set(slug);

  onSearchInputChange = (term: string): void => h.changeExplorerSearchInput(this.search, term);

  closeOtherMenus(except?: DropdownKey): void {
    h.closeDropdownStates(
      {
        neighborhood: this.neighborhoodMenuOpen,
        tipologia: this.tipologiaMenuOpen,
        price: this.priceMenuOpen,
        area: this.areaMenuOpen,
        parking: this.parkingMenuOpen,
        delivery: this.deliveryMenuOpen,
        sort: this.sortMenuOpen,
      },
      except,
    );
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

  selectPriceOption = (value: string): void => this.commitPresetOption('price', value);
  selectAreaOption = (value: string): void => this.commitPresetOption('area', value);
  selectParkingOption = (value: string): void => this.commitPresetOption('parking', value);
  selectDeliveryOption = (value: string): void => this.commitPresetOption('delivery', value);
  selectSortOption = (value: string): void => this.commitPresetOption('sort', value);

  onSearchSubmitted = (term: string): void => h.submitExplorerSearch(this.search, term);

  onAutocompleteNeighborhoodSelected = (bairro: string): void =>
    h.selectAutocompleteNeighborhood(this.search, bairro);

  onAutocompleteLaunchSelected = (launch: LaunchSuggestion): void =>
    h.selectAutocompleteLaunch(this.search, launch);

  selectNeighborhood = (bairro: string): void => h.selectExplorerNeighborhood(this.search, bairro);

  clearBairro = (): void => h.clearExplorerBairro(this.search);

  clearSearchQuery = (): void => h.clearExplorerSearchQuery(this.search);

  selectTipologia = (tipologia: string): void => h.selectExplorerTipologia(this.search, tipologia);

  clearObjetivo = (): void => h.clearExplorerObjetivo(this.search);

  applyRelaxation(key: h.FilterRelaxationKey): void {
    h.applyExplorerRelaxation(key, this, () => this.lancamentosService.setActiveFilter('Todos'));
  }

  retryLaunches = (): void => {
    void this.lancamentosService.retryList?.();
  };

  clearFilters = (): void => h.clearExplorerFilters(this.search);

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
      .finally(() => {
        this.suppressInboundPromotion = false;
      });
  }
}
