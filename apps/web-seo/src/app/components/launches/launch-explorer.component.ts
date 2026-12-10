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
import { ActivatedRoute, Router } from '@angular/router';
import {
  BairrosService,
  type LancamentoAmenitySlug,
  LancamentosService,
  QUICK_NEIGHBORHOODS,
  UtmService,
} from '../../core';
import { type BreadcrumbItem } from '../shared/breadcrumb.component';
import { type FilterDropdownComponent } from '../shared/filter-dropdown.component';
import { type M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { type LaunchSuggestion } from '../shared/m3-search-bar.helpers';
import * as h from './launch-explorer.helpers';
import { LAUNCH_EXPLORER_IMPORTS } from './launch-explorer.imports';
import { scrollMapCardIntoView } from './launch-map.helpers';

const SEARCH_URL_SYNC_DEBOUNCE_MS = 280;

type DropdownKey = 'neighborhood' | 'tipologia' | 'stage' | 'price' | 'sort';

@Component({
  selector: 'app-launch-explorer',
  imports: [...LAUNCH_EXPLORER_IMPORTS],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-explorer.component.html',
})
export class LaunchExplorerComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly svc = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);
  private readonly searchUrlSync = h.createDebouncedTask();
  private pendingUrlSearchSync: string | null = null;

  readonly lancamentos = this.svc.lancamentos;
  readonly breadcrumbs: readonly BreadcrumbItem[] = h.EXPLORER_BREADCRUMBS;
  readonly filteredLancamentos = this.svc.filteredLancamentos;
  readonly quickNeighborhoods = this.svc.quickNeighborhoods;
  readonly searchQuery = this.svc.searchQuery;
  readonly bairroFilter = this.svc.bairroFilter;
  readonly activeFilter = this.svc.activeFilter;
  readonly tipologiaFilter = this.svc.tipologiaFilter;
  readonly objetivoFilter = this.svc.objetivoFilter;
  readonly stageFilter = computed(() => this.svc.stageFilter?.() ?? null);
  readonly minPriceFilter = computed(() => this.svc.minPriceFilter?.() ?? null);
  readonly maxPriceFilter = this.svc.maxPriceFilter;
  readonly minAreaFilter = this.svc.minAreaFilter;
  readonly minSuitesFilter = computed(() => this.svc.minSuitesFilter?.() ?? null);
  readonly minBathroomsFilter = computed(() => this.svc.minBathroomsFilter?.() ?? null);
  readonly amenitiesFilter = computed(() => this.svc.amenitiesFilter?.() ?? []);
  readonly parkingFilter = this.svc.parkingFilter;
  readonly deliveryYearFilter = this.svc.deliveryYearFilter;
  readonly sortBy = this.svc.sortBy;
  readonly isLoading = this.svc.isLoadingList;
  readonly listError = computed<boolean>(() => this.svc.listError?.() ?? false);
  readonly dropdownOptions = h.EXPLORER_DROPDOWN_OPTIONS;
  readonly neighborhoodGuideLinks = computed(() =>
    h.buildNeighborhoodGuideLinks(this.bairrosService.bairros()),
  );

  readonly searchInput = signal('');
  readonly neighborhoodMenuOpen = signal(false);
  readonly tipologiaMenuOpen = signal(false);
  readonly stageMenuOpen = signal(false);
  readonly priceMenuOpen = signal(false);
  readonly sortMenuOpen = signal(false);
  readonly mobileFiltersOpen = signal(false);
  readonly drawerOpenerElement = signal<HTMLElement | null>(null);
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
  private readonly snapshot = computed(() => h.readExplorerFilterSnapshot(this.svc));
  readonly hasActiveNeighborhood = computed(() => this.bairroFilter().trim().length > 0);
  readonly hasActivePriceRange = computed(
    () => this.minPriceFilter() !== null || this.maxPriceFilter() !== null,
  );
  readonly selectedValues = computed(() =>
    h.buildExplorerSelectedValues(this.quickNeighborhoods(), this.snapshot()),
  );
  readonly activePresets = computed(() => h.buildExplorerActivePresets(this.snapshot()));
  readonly selectedNeighborhoodLabel = computed(
    () => `Bairro: ${this.selectedValues().neighborhood}`,
  );
  readonly selectedTipologiaLabel = computed(() => `Tipologia: ${this.selectedValues().tipologia}`);
  readonly selectedStageLabel = computed(
    () => `Estágio: ${this.activePresets().stage?.shortLabel ?? 'Todos'}`,
  );
  readonly selectedPriceLabel = computed(
    () => `Preço: ${this.activePresets().priceRange ?? 'Todos'}`,
  );
  readonly selectedSortLabel = computed(() => `Ordenar: ${h.getSortOptionLabel(this.sortBy())}`);
  readonly searchedTerm = computed(() => h.formatExplorerSearchedTerm(this.snapshot()));
  readonly emptyStateHeading = computed(() => h.formatExplorerEmptyStateHeading(this.snapshot()));
  readonly hasActiveFilters = computed(() => h.hasActiveExplorerFilters(this.snapshot()));
  readonly hasActiveFilterChips = computed(() => h.hasActiveFilterChips(this.snapshot()));
  readonly activeSheetFilterCount = computed(() => h.countActiveSheetFilters(this.snapshot()));
  readonly activeSecondaryFilterCount = computed(() =>
    h.countActiveSecondaryFilters(this.snapshot()),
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
  private readonly stageDropdownRef = viewChild<FilterDropdownComponent>('stageDropdownRef');
  readonly mobileFiltersTriggerRef =
    viewChild<ElementRef<HTMLButtonElement>>('mobileFiltersTriggerRef');
  readonly desktopFiltersTriggerRef = viewChild<ElementRef<HTMLButtonElement>>(
    'desktopFiltersTriggerRef',
  );
  private readonly activeFilterChips =
    viewChildren<ElementRef<HTMLButtonElement>>('activeFilterChip');
  private readonly pendingChipFocusIndex = signal<number | null>(null);
  private suppressInboundPromotion = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.searchUrlSync.cancel());

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const result = h.syncExplorerRouteQueryParams(map, this.svc, {
        currentInput: this.searchInput(),
        pendingSyncedQ: this.pendingUrlSearchSync,
        hasPendingDebounce: this.searchUrlSync.isPending(),
        suppressInboundPromotion: this.suppressInboundPromotion,
        knownNeighborhoodNames: this.knownNeighborhoodNames(),
      });
      this.pendingUrlSearchSync = result.nextPendingSyncedQ;
      if (result.shouldOverwriteInput) {
        this.searchUrlSync.cancel();
        this.searchInput.set(result.parsed.q);
      }
      this.viewMode.set(result.parsed.visao);
      if (result.promoted && this.isBrowser) {
        this.syncQueryParams({ q: '', bairro: result.parsed.bairro });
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
    this.svc.setSearchQuery(term);
    if (this.isBrowser) {
      this.searchUrlSync.schedule(
        () => this.syncQueryParams({ q: this.searchInput().trim() }),
        SEARCH_URL_SYNC_DEBOUNCE_MS,
      );
    }
  }

  closeOtherMenus(except?: DropdownKey): void {
    h.closeDropdownStates(
      {
        neighborhood: this.neighborhoodMenuOpen,
        tipologia: this.tipologiaMenuOpen,
        stage: this.stageMenuOpen,
        price: this.priceMenuOpen,
        sort: this.sortMenuOpen,
      },
      except,
    );
  }

  openMobileFilters(opener?: HTMLElement | null): void {
    this.closeOtherMenus();
    this.drawerOpenerElement.set(opener ?? this.mobileFiltersTriggerRef()?.nativeElement ?? null);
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

  selectStageOption(value: string, focusTrigger = false): void {
    this.commitPresetOption('stage', value);
    if (focusTrigger) this.stageDropdownRef()?.focusTrigger();
  }

  selectObjetivoOption = (v: string): void => this.commitDirect('objetivo', v);
  selectMinPriceOption = (value: string): void => this.commitPresetOption('minPrice', value, false);
  selectPriceOption = (value: string): void => this.commitPresetOption('price', value, false);
  clearPriceRange = (): void => this.commitDirect('clearPriceRange');
  selectAreaOption = (value: string): void => this.commitPresetOption('area', value);
  selectSuitesOption = (value: string): void => this.commitPresetOption('suites', value);
  selectBathroomsOption = (value: string): void => this.commitPresetOption('bathrooms', value);
  selectParkingOption = (value: string): void => this.commitPresetOption('parking', value);
  selectDeliveryOption = (value: string): void => this.commitPresetOption('delivery', value);
  selectSortOption = (value: string): void => this.commitPresetOption('sort', value);
  toggleAmenity(slug: LancamentoAmenitySlug): void {
    const next = h.toggleCanonicalAmenity(this.amenitiesFilter(), slug);
    this.svc.setAmenitiesFilter?.(next);
    this.syncQueryParams({ comodidades: next });
  }
  onSearchSubmitted = (term: string): void =>
    this.syncQueryParams(h.applySearchSubmittedAction(this.svc, this.searchInput, term));
  onAutocompleteNeighborhoodSelected = (bairro: string): void =>
    this.syncQueryParams(h.applyAutocompleteNeighborhoodAction(this.svc, this.searchInput, bairro));
  onAutocompleteLaunchSelected = (launch: LaunchSuggestion): void =>
    this.syncQueryParams(
      h.applyAutocompleteLaunchAction(
        this.svc,
        this.searchInput,
        this.bairroFilter(),
        launch.name,
        launch.bairro,
        h.doesLaunchConflictWithBairro,
      ),
    );
  selectNeighborhood = (bairro: string): void =>
    this.syncQueryParams(
      h.applyNeighborhoodSelectionAction(
        this.svc,
        this.searchInput,
        this.searchInput().trim() || this.searchQuery().trim(),
        bairro,
        this.knownNeighborhoodNames(),
        this.lancamentos(),
      ),
    );
  clearBairro = (): void => this.commitDirect('clearBairro');
  clearSearchQuery = (): void => this.commitDirect('clearSearch');
  selectTipologia = (tipologia: string): void => this.commitDirect('tipologia', tipologia);
  clearObjetivo = (): void => this.commitDirect('clearObjetivo');
  dismissAmenityFilterChip = (event: MouseEvent, slug: LancamentoAmenitySlug): void =>
    this.dismissActiveFilterChip(event, `amenity:${slug}`);
  applyRelaxation = (key: h.FilterRelaxationKey): void =>
    h.applyExplorerRelaxation(key, this, () => this.svc.setActiveFilter('Todos'));
  retryLaunches = (): void => void this.svc.retryList?.();
  clearFilters(): void {
    this.closeOtherMenus();
    this.searchInput.set('');
    this.svc.setActiveFilter('Todos');
    h.applyExplorerParamsToService(this.svc, h.DEFAULT_EXPLORER_PARAMS);
    this.syncQueryParams(h.EMPTY_EXPLORER_QUERY_UPDATES);
    this.searchBarRef()?.focusInput();
  }
  private commitDirect(kind: Parameters<typeof h.applyExplorerDirectFilter>[2], value = ''): void {
    this.syncQueryParams(h.applyExplorerDirectFilter(this.svc, this.searchInput, kind, value));
  }
  private commitPresetOption(kind: h.ExplorerPresetOptionKind, value: string, closeMenus = true) {
    if (closeMenus) this.closeOtherMenus();
    this.syncQueryParams(h.applyExplorerPresetOption(this.svc, kind, value));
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
      () => (this.suppressInboundPromotion = false),
    );
  }
}
