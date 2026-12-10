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
import {
  type ExplorerQueryParamUpdates,
  buildExplorerQueryParamsPatch,
  parseExplorerQueryParams,
} from './launch-explorer.helpers';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

const TIPOLOGIA_FILTERS = [
  'Todas',
  'Studio',
  '1 quarto',
  '2 quartos',
  'Garden',
  'Cobertura',
] as const;

const TIPOLOGIA_DROPDOWN_OPTIONS: readonly FilterDropdownOption[] = TIPOLOGIA_FILTERS.map(
  (tipologia) => ({
    value: tipologia,
    label: tipologia === 'Todas' ? 'Todas as tipologias' : tipologia,
  }),
);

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

  readonly catalogNextDestinations: readonly JourneyDestination[] = [
    {
      title: 'Explorar por objetivo ou bairro',
      description:
        'Escolha seu objetivo em um clique para ordenar o catálogo ou abra os guias de bairros em BH.',
      actionLabel: 'Escolher por objetivo',
      route: '/',
      fragment: 'descoberta-guiada',
    },
    {
      title: 'Guias de bairros em BH',
      description:
        'Compare mobilidade, serviços de rotina e perfil dos lançamentos em Estoril, Prado, Santa Efigênia, Serrano e Buritis.',
      actionLabel: 'Explorar bairros',
      route: '/bairros',
    },
    {
      title: 'Guia do bairro Estoril',
      description:
        'Mobilidade pela Av. Barão Homem de Melo, proximidade ao Buritis e lançamentos na região.',
      actionLabel: 'Explorar Estoril',
      route: ['/bairros', 'estoril'],
    },
  ];

  readonly searchInput = signal<string>('');
  readonly neighborhoodMenuOpen = signal<boolean>(false);
  readonly tipologiaMenuOpen = signal<boolean>(false);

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
    });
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
