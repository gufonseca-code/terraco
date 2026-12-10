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
import { BairrosService, type BairroSummary, LancamentosService, UtmService } from '../../core';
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
  TIPOLOGIA_DROPDOWN_OPTIONS,
  TIPOLOGIA_FILTERS,
  buildExplorerQueryParamsPatch,
  parseExplorerQueryParams,
} from './launch-explorer.helpers';
import { LaunchMapListCardComponent } from './launch-map-list-card.component';
import { LaunchMapComponent } from './launch-map.component';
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
    this.bairrosGuides().map((guide) => ({
      label: guide.nome,
      route: `/bairros/${guide.slug}`,
    })),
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
    if (!slug) {
      return null;
    }
    return this.filteredLancamentos().some((item) => item.slug === slug) ? slug : null;
  });

  readonly neighborhoodOptions = computed<readonly FilterDropdownOption[]>(() => [
    { value: 'Todos', label: 'Todos os bairros' },
    ...this.quickNeighborhoods().map((bairro) => ({ value: bairro, label: bairro })),
  ]);

  readonly hasActiveNeighborhood = computed(() =>
    this.quickNeighborhoods().some((bairro) => this.isNeighborhoodActive(bairro)),
  );

  readonly selectedNeighborhoodValue = computed<string>(() => {
    const active = this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro));
    return active ?? 'Todos';
  });

  readonly selectedTipologiaValue = computed<string>(
    () => this.tipologiaFilter().trim() || 'Todas',
  );

  readonly selectedNeighborhoodLabel = computed(() => {
    const active = this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro));
    return active ? `Bairro: ${active}` : 'Bairro: Todos';
  });

  readonly selectedTipologiaLabel = computed(() => {
    const current = this.tipologiaFilter().trim();
    return current && current !== 'Todas' ? `Tipologia: ${current}` : 'Tipologia: Todas';
  });

  readonly searchedTerm = computed(() => {
    const parts = [
      this.searchQuery().trim(),
      this.bairroFilter().trim(),
      this.tipologiaFilter() !== 'Todas' ? this.tipologiaFilter() : '',
      this.objetivoFilter() ?? '',
    ].filter((part) => part.length > 0);
    if (parts.length > 0) {
      return parts.join(' · ');
    }
    const filter = this.activeFilter().trim();
    return filter && filter !== 'Todos' ? filter : '';
  });

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.bairroFilter().trim().length > 0 ||
      this.activeFilter() !== 'Todos' ||
      this.tipologiaFilter() !== 'Todas' ||
      this.objetivoFilter() !== null,
  );

  readonly whatsappConciergeHref = computed(() => {
    const term = this.searchedTerm();
    const message = term
      ? `Olá! Estava explorando os lançamentos em BH (${term}) e gostaria de conversar sobre opções com esse perfil.`
      : 'Olá! Estava explorando o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly matchedBairroGuide = computed<BairroSummary | null>(() => {
    const q = (this.bairroFilter().trim() || this.searchQuery().trim()).toLowerCase();
    if (!q) {
      return null;
    }
    return (
      this.bairrosService
        .bairros()
        .find(
          (bairro: BairroSummary) =>
            bairro.nome.toLowerCase() === q ||
            bairro.slug === q ||
            bairro.matchBairros.some((match: string) => match.toLowerCase() === q),
        ) ?? null
    );
  });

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
    if (this.viewMode() === mode) {
      return;
    }
    this.viewMode.set(mode);
    if (mode === 'lista') {
      this.selectedLaunchSlug.set(null);
      this.hoveredLaunchSlug.set(null);
    }
    this.syncQueryParams({ visao: mode === 'mapa' ? 'mapa' : '' });
  }

  onMapPinSelected(slug: string | null): void {
    this.selectedLaunchSlug.set(slug);
    if (!slug || !this.isBrowser) {
      return;
    }
    const card = this.document.querySelector<HTMLElement>(
      `[data-map-card-slug="${CSS.escape(slug)}"]`,
    );
    if (card && typeof card.scrollIntoView === 'function') {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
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
    if (bairro === 'Todos') {
      this.clearBairro();
    } else {
      this.selectNeighborhood(bairro);
    }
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
    const currentTipologia = this.tipologiaFilter().trim();
    const mergedUpdates: ExplorerQueryParamUpdates = {
      q: this.searchInput().trim(),
      bairro: this.bairroFilter().trim(),
      tipologia: currentTipologia && currentTipologia !== 'Todas' ? currentTipologia : '',
      objetivo: this.objetivoFilter() ?? '',
      visao: this.viewMode() === 'mapa' ? 'mapa' : '',
      ...updates,
    };
    const queryParams = buildExplorerQueryParamsPatch(mergedUpdates);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
