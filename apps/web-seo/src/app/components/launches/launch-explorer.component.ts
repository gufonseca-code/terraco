import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  WritableSignal,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, map, switchMap, timer } from 'rxjs';
import {
  CATALOG_TIPOLOGIA_FILTERS,
  LAUNCH_SORT_OPTIONS,
  LancamentosService,
  BairrosService,
  type BairroListSummary,
  type LaunchSortOrder,
  OBJETIVO_OPTIONS,
  PRICE_TIER_OPTIONS,
  type PriceTierFilter,
  UtmService,
  findBairroGuide,
  getLaunchSortLabel,
  getPriceTierLabel,
  normalizeBairroKey,
  normalizeLaunchSortOrder,
  normalizeObjetivoFilter,
  normalizePriceTierFilter,
  normalizeSearchText,
  resolveCanonicalTipologiaFilter,
  resolveKnownTipologia,
} from '../../core';
import {
  M3FilterDropdownComponent,
  type M3FilterDropdownOption,
} from '../shared/m3-filter-dropdown.component';
import { M3SearchBarComponent } from '../shared/m3-search-bar.component';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  type NeighborhoodGuideNavItem,
  NeighborhoodGuidesNavComponent,
} from '../shared/neighborhood-guides-nav.component';
import { type JourneyDestination, NextJourneyComponent } from '../shared/next-journey.component';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

function resolveKnownNeighborhood(
  term: string,
  quickNeighborhoods: readonly string[],
  bairros: readonly BairroListSummary[],
): string | null {
  const normalizedKey = normalizeBairroKey(term);
  if (!normalizedKey || normalizedKey === 'todos') {
    return null;
  }

  const quickMatch = quickNeighborhoods.find((name) => normalizeBairroKey(name) === normalizedKey);
  if (quickMatch) {
    return quickMatch;
  }

  const guideMatch = findBairroGuide(bairros, term);
  if (guideMatch) {
    const canonicalQuick = quickNeighborhoods.find((name) => {
      const normName = normalizeBairroKey(name);
      return (
        normName === normalizeBairroKey(guideMatch.nome) ||
        guideMatch.matchBairros.some((match) => normalizeBairroKey(match) === normName)
      );
    });
    return canonicalQuick ?? guideMatch.nome;
  }

  return null;
}

type DropdownMenuKey = 'neighborhood' | 'tipologia' | 'priceTier' | 'objetivo' | 'sort';

@Component({
  selector: 'app-launch-explorer',
  imports: [
    RouterLink,
    LaunchCardComponent,
    LaunchCardSkeletonComponent,
    M3ButtonDirective,
    M3ChipDirective,
    M3FilterDropdownComponent,
    M3SearchBarComponent,
    NeighborhoodGuidesNavComponent,
    NextJourneyComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <section
      aria-labelledby="lancamentos-heading"
      class="bg-canvas pt-6 pb-12 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav aria-label="Navegação estrutural" class="mb-5">
          <ol class="flex flex-wrap items-center gap-2 text-ui-meta font-normal text-ink-muted">
            <li>
              <a
                routerLink="/"
                class="transition-colors duration-150 motion-reduce:transition-none hover:text-ink"
              >
                Início
              </a>
            </li>
            <li aria-hidden="true" class="text-ink-muted/60">/</li>
            <li aria-current="page" class="text-ink">Lançamentos</li>
          </ol>
        </nav>

        <div class="space-y-6">
          <header class="max-w-2xl space-y-3">
            <h1
              id="lancamentos-heading"
              class="terraco-reveal font-display text-[clamp(2rem,4vw,3rem)] font-medium not-italic leading-display tracking-display-xl text-ink"
            >
              Lançamentos em Belo Horizonte
            </h1>
            <p class="text-body-sm font-normal leading-body text-ink-muted sm:text-base">
              Compare tipologias, metragens e valores de referência em Belo Horizonte antes de falar
              com alguém. Salve seus favoritos ou tire dúvidas direto no WhatsApp.
            </p>
          </header>

          @if (!isLoading() || lancamentos().length > 0) {
            <div class="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:pb-7">
              <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
                <app-m3-search-bar
                  #searchBarRef
                  inputId="explorer-search"
                  ariaLabel="Filtrar lançamentos"
                  labelText="Filtrar por bairro, lançamento ou tipologia"
                  placeholder="Bairro, lançamento ou tipologia"
                  submitLabel="Buscar"
                  size="compact"
                  [value]="searchInput()"
                  (valueChange)="onSearchInputChange($event)"
                  (submitted)="onSearchSubmitted($event)"
                  (neighborhoodSelected)="selectNeighborhood($event)"
                  (launchSelected)="navigateToLaunch($event)"
                  (guideSelected)="navigateToGuide($event)"
                  (cleared)="clearSearch()"
                  class="w-full lg:w-[350px] lg:shrink-0"
                />

                <div #filtersContainerRef class="flex flex-wrap items-center gap-2">
                  @if (quickNeighborhoods().length > 0 || hasActiveNeighborhood()) {
                    <app-m3-filter-dropdown
                      listboxId="bairro-filter-listbox"
                      listboxAriaLabel="Filtrar por bairro"
                      [triggerLabel]="selectedNeighborhoodLabel()"
                      [options]="visibleNeighborhoodOptions()"
                      [selectedValue]="selectedNeighborhoodOptionValue()"
                      [active]="hasActiveNeighborhood()"
                      [open]="openMenu() === 'neighborhood'"
                      (openChange)="onMenuOpenChange('neighborhood', $event)"
                      (valueSelected)="selectNeighborhoodOption($event)"
                    />
                  }

                  <app-m3-filter-dropdown
                    listboxId="tipologia-filter-listbox"
                    listboxAriaLabel="Filtrar por tipologia"
                    [triggerLabel]="selectedTipologiaLabel()"
                    [options]="visibleTipologiaOptions()"
                    [selectedValue]="selectedTipologiaOptionValue()"
                    [active]="hasActiveTipologia()"
                    [open]="openMenu() === 'tipologia'"
                    (openChange)="onMenuOpenChange('tipologia', $event)"
                    (valueSelected)="selectTipologiaOption($event)"
                  />

                  <app-m3-filter-dropdown
                    listboxId="faixa-filter-listbox"
                    listboxAriaLabel="Filtrar por faixa de valor"
                    [triggerLabel]="selectedPriceTierLabel()"
                    [options]="priceTierOptions"
                    [selectedValue]="priceRangeFilter()"
                    [active]="hasActivePriceTier()"
                    [open]="openMenu() === 'priceTier'"
                    panelClass="min-w-[240px]"
                    (openChange)="onMenuOpenChange('priceTier', $event)"
                    (valueSelected)="selectPriceTierOption($event)"
                  />

                  <app-m3-filter-dropdown
                    listboxId="objetivo-filter-listbox"
                    listboxAriaLabel="Filtrar por objetivo"
                    [triggerLabel]="selectedObjetivoLabel()"
                    [options]="objetivoDropdownOptions"
                    [selectedValue]="selectedObjetivoOptionValue()"
                    [active]="hasActiveObjetivo()"
                    [open]="openMenu() === 'objetivo'"
                    (openChange)="onMenuOpenChange('objetivo', $event)"
                    (valueSelected)="selectObjetivoOption($event)"
                  />

                  @if (hasActiveFilters()) {
                    <button
                      type="button"
                      appM3Chip
                      tone="brand"
                      [active]="false"
                      (click)="clearFilters()"
                      class="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-1.5 text-ui-meta text-ink-muted hover:text-ink sm:min-h-[40px]"
                    >
                      <span>Limpar filtros</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  }
                </div>
              </div>

              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                  class="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1"
                >
                  <p
                    aria-live="polite"
                    class="text-ui-meta font-normal text-ink-muted tabular-nums"
                  >
                    @if (filteredLancamentos().length === 0) {
                      Nenhum lançamento encontrado com os filtros atuais
                    } @else if (filteredLancamentos().length === 1) {
                      1 lançamento disponível
                    } @else {
                      {{ filteredLancamentos().length }} lançamentos disponíveis
                    }
                  </p>

                  @if (matchedBairroGuide(); as bairroGuide) {
                    <p class="text-ui-meta font-normal text-ink-muted sm:text-ui-label">
                      Quer entender mobilidade, serviços e perfil do bairro?
                      <a
                        [routerLink]="['/bairros', bairroGuide.slug]"
                        class="terraco-link-editorial ml-1 inline-flex items-center gap-1 font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover"
                      >
                        <span>Ver guia completo do {{ bairroGuide.nome }}</span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.8"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          class="terraco-link-arrow h-3.5 w-3.5 shrink-0"
                        >
                          <path d="M4.5 10h11" />
                          <path d="m11 5.5 4.5 4.5-4.5 4.5" />
                        </svg>
                      </a>
                    </p>
                  }
                </div>

                <div #sortContainerRef class="self-start sm:self-auto">
                  <app-m3-filter-dropdown
                    listboxId="ordem-sort-listbox"
                    listboxAriaLabel="Ordenar lançamentos"
                    [triggerLabel]="selectedSortLabel()"
                    [options]="sortOptions"
                    [selectedValue]="sortOrder()"
                    [open]="openMenu() === 'sort'"
                    triggerVariant="sort"
                    panelClass="min-w-[230px]"
                    (openChange)="onMenuOpenChange('sort', $event)"
                    (valueSelected)="selectSortOption($event)"
                  />
                </div>
              </div>
            </div>
          }
        </div>

        @if (isLoading() && lancamentos().length === 0) {
          <div class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
            <app-launch-card-skeleton />
          </div>
        } @else if (filteredLancamentos().length > 0) {
          <div
            data-testid="lancamentos-grid"
            class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8"
          >
            @for (launch of filteredLancamentos(); track launch.slug) {
              <app-launch-card
                [launch]="launch"
                headingLevel="h2"
                [priority]="$index < 4"
                [cardId]="$first ? 'resultados-lancamentos' : null"
              />
            }
          </div>
        } @else if (!isLoading()) {
          <div
            id="resultados-lancamentos"
            animate.enter="terraco-reveal"
            class="mt-8 flex flex-col gap-6 rounded-lg border border-border-subtle bg-surface p-6 sm:p-8 md:flex-row md:items-center md:justify-between lg:p-10"
          >
            <div class="max-w-2xl space-y-3">
              <h2
                class="font-display text-[1.5rem] font-medium not-italic leading-title tracking-heading text-ink"
              >
                {{ emptyStateHeading() }}
              </h2>

              <p class="text-body-sm font-normal leading-body text-ink-muted sm:text-base">
                @if (activeEmptyStateChips().length > 0) {
                  Remova um filtro para ampliar a busca ou fale no WhatsApp para saber o que está
                  entrando na região.
                } @else {
                  Você pode limpar os filtros para ver todo o catálogo ou chamar direto no WhatsApp
                  para saber o que está entrando na região.
                }
              </p>

              @if (activeEmptyStateChips().length > 0) {
                <div
                  role="group"
                  aria-label="Filtros ativos"
                  class="flex flex-wrap items-center gap-2.5 pt-1"
                >
                  @for (chip of activeEmptyStateChips(); track chip.key) {
                    <button
                      type="button"
                      appM3Chip
                      tone="canvas"
                      [active]="false"
                      (click)="removeActiveFilterChip(chip.key)"
                      [attr.aria-label]="chip.removeAriaLabel"
                      class="inline-flex min-h-[44px] items-center gap-2 !border-border-subtle px-4 py-1.5 text-ui-meta font-medium text-ink hover:!border-border-strong sm:min-h-[40px]"
                    >
                      <span>{{ chip.label }}</span>
                      <span aria-hidden="true" class="text-body-sm leading-none text-ink-muted"
                        >×</span
                      >
                    </button>
                  }
                </div>
              }

              <div class="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  (click)="clearFilters()"
                  class="terraco-m3-chip inline-flex min-h-[44px] cursor-pointer items-center justify-center border border-ink bg-ink px-5 py-2 text-ui-meta font-medium text-ink-inverse hover:bg-ink/90"
                >
                  Ver todos os lançamentos
                </button>
                <a
                  [href]="whatsappConciergeHref()"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="terraco-link-editorial group inline-flex min-h-[44px] items-center gap-1.5 text-ui-label font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover sm:min-h-[40px]"
                >
                  <span>Perguntar no WhatsApp</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="terraco-link-arrow h-4 w-4 shrink-0"
                  >
                    <path d="M4.5 10h11" />
                    <path d="m11 5.5 4.5 4.5-4.5 4.5" />
                  </svg>
                </a>
              </div>
            </div>

            <svg
              aria-hidden="true"
              viewBox="0 0 180 140"
              fill="none"
              class="hidden h-32 w-40 shrink-0 md:block"
            >
              <path
                d="M36 128V68C36 38.177 60.177 14 90 14C119.823 14 144 38.177 144 68V128H36Z"
                fill="#F7C957"
                fill-opacity="0.35"
              />
              <path
                d="M52 128V70C52 49.013 69.013 32 90 32C110.987 32 128 49.013 128 70V128"
                stroke="#1F6F50"
                stroke-width="2"
              />
              <path d="M90 128V52" stroke="#1F6F50" stroke-width="2" stroke-linecap="round" />
              <path
                d="M90 92C72 90 60 78 60 64C76 64 88 74 90 92Z"
                fill="#1F6F50"
                fill-opacity="0.88"
              />
              <path
                d="M90 78C108 76 120 64 120 50C104 50 92 60 90 78Z"
                fill="#1F6F50"
                fill-opacity="0.72"
              />
              <circle cx="132" cy="36" r="10" fill="#F06A36" fill-opacity="0.85" />
              <rect
                x="24"
                y="126"
                width="132"
                height="2"
                rx="1"
                fill="#1C1B19"
                fill-opacity="0.18"
              />
            </svg>
          </div>
        }

        <app-neighborhood-guides-nav
          ariaLabel="Guias de bairros no catálogo"
          heading="Guias de bairros em BH"
          variant="catalog"
          [guides]="neighborhoodGuideLinks()"
        />
      </div>
    </section>

    <section
      aria-labelledby="catalogo-concierge-heading"
      class="bg-ink py-12 text-ink-inverse sm:py-16 lg:py-20"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12 xl:gap-16">
          <div class="space-y-3 lg:col-span-7">
            <h2
              id="catalogo-concierge-heading"
              class="max-w-xl font-display text-[clamp(1.625rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink-inverse"
            >
              Procurando outro bairro ou perfil em BH?
            </h2>
            <p
              class="max-w-[54ch] text-body-sm font-normal leading-body text-ink-inverse/80 sm:text-base"
            >
              Conte direto no WhatsApp qual região, metragem ou faixa de valor faz sentido para você
              — sem formulário nem ligações indesejadas.
            </p>
          </div>

          <div
            class="flex flex-col items-start gap-3 border-t border-ink-inverse/15 pt-6 lg:col-span-5 lg:items-end lg:border-t-0 lg:pt-0"
          >
            <a
              [href]="whatsappConciergeHref()"
              target="_blank"
              rel="noopener noreferrer"
              appM3Button
              variant="primary"
              class="inline-flex min-h-[46px] w-fit items-center justify-center px-6 py-2.5 text-ui-label leading-label"
            >
              Falar no WhatsApp sobre meu perfil
            </a>
            <p class="text-ui-meta font-normal text-ink-inverse/70">
              Atendimento direto em Belo Horizonte.
            </p>
          </div>
        </div>
      </div>
    </section>

    <app-next-journey
      heading="Continue sua busca em BH"
      subtitle="Se ainda está decidindo a região ou o perfil do imóvel, estes caminhos ajudam a afunilar."
      variant="editorial"
      [destinations]="catalogNextDestinations"
    />
  `,
})
export class LaunchExplorerComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  readonly lancamentos = this.lancamentosService.lancamentos;
  readonly filteredLancamentos = this.lancamentosService.filteredLancamentos;
  readonly quickNeighborhoods = this.lancamentosService.quickNeighborhoods;
  readonly searchQuery = this.lancamentosService.searchQuery;
  readonly bairroFilter = this.lancamentosService.bairroFilter;
  readonly activeFilter = this.lancamentosService.activeFilter;
  readonly tipologiaFilter = this.lancamentosService.tipologiaFilter;
  readonly objetivoFilter = this.lancamentosService.objetivoFilter;
  readonly priceRangeFilter = this.lancamentosService.priceRangeFilter;
  readonly sortOrder = this.lancamentosService.sortOrder;
  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly tipologiaFilters = CATALOG_TIPOLOGIA_FILTERS;
  readonly objetivoOptions = OBJETIVO_OPTIONS;
  readonly priceTierOptions = PRICE_TIER_OPTIONS;
  readonly sortOptions = LAUNCH_SORT_OPTIONS;
  readonly bairrosGuides = this.bairrosService.bairros;
  readonly neighborhoodGuideLinks = computed<readonly NeighborhoodGuideNavItem[]>(() =>
    this.bairrosGuides().map((guide) => ({
      label: guide.nome,
      route: `/bairros/${guide.slug}`,
    })),
  );
  readonly catalogNextDestinations: readonly JourneyDestination[] = [
    {
      title: 'Descobrir pelo seu momento',
      description:
        'Combine objetivo, tipologia e região de BH em 3 toques para ver o que mais encaixa.',
      actionLabel: 'Usar descoberta guiada',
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
  readonly openMenu = signal<DropdownMenuKey | null>(null);
  readonly neighborhoodMenuOpen = this.createMenuOpenSignal('neighborhood');
  readonly tipologiaMenuOpen = this.createMenuOpenSignal('tipologia');

  readonly objetivoDropdownOptions: readonly M3FilterDropdownOption[] = [
    { value: 'Todos', label: 'Todos os objetivos' },
    ...this.objetivoOptions.map((objetivo) => ({ value: objetivo, label: objetivo })),
  ];

  readonly hasActiveNeighborhood = computed(() => {
    const current = normalizeSearchText(this.bairroFilter());
    return current.length > 0 && current !== 'todos';
  });

  readonly hasActiveTipologia = computed(() => {
    const current = this.tipologiaFilter().trim();
    return current.length > 0 && current !== 'Todas';
  });

  readonly visibleNeighborhoodOptions = computed<readonly M3FilterDropdownOption[]>(() => {
    const quick = this.quickNeighborhoods();
    const options: M3FilterDropdownOption[] = [{ value: 'Todos', label: 'Todos os bairros' }];

    if (this.hasActiveNeighborhood()) {
      const activeQuick = quick.find((bairro) => this.isNeighborhoodActive(bairro));
      if (!activeQuick) {
        const pinned = this.bairroFilter().trim();
        if (pinned) {
          options.push({
            value: pinned,
            label: pinned,
            caption: 'Sem lançamentos',
            pinned: true,
          });
        }
      }
    }

    for (const bairro of quick) {
      options.push({ value: bairro, label: bairro });
    }

    return options;
  });

  readonly visibleTipologiaOptions = computed<readonly M3FilterDropdownOption[]>(() => {
    const options: M3FilterDropdownOption[] = [{ value: 'Todas', label: 'Todas as tipologias' }];

    const active = this.tipologiaFilter().trim();
    const normalizedActive = normalizeSearchText(active);
    const isStandardOption = CATALOG_TIPOLOGIA_FILTERS.some(
      (tipologia) => normalizeSearchText(tipologia) === normalizedActive,
    );

    if (active && normalizedActive !== 'todas' && !isStandardOption) {
      options.push({
        value: active,
        label: active,
        caption: 'Seleção guiada',
        pinned: true,
      });
    }

    for (const tipologia of CATALOG_TIPOLOGIA_FILTERS) {
      if (tipologia !== 'Todas') {
        options.push({ value: tipologia, label: tipologia });
      }
    }

    return options;
  });

  readonly hasActiveObjetivo = computed(() => this.objetivoFilter() !== null);
  readonly hasActivePriceTier = computed(() => this.priceRangeFilter() !== 'all');
  readonly hasActiveSort = computed(() => this.sortOrder() !== 'relevancia');

  readonly selectedNeighborhoodLabel = computed(() => {
    const active = this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro));
    if (active) {
      return `Bairro: ${active}`;
    }
    const raw = this.bairroFilter().trim();
    return raw && normalizeSearchText(raw) !== 'todos' ? `Bairro: ${raw}` : 'Bairro: Todos';
  });

  readonly selectedTipologiaLabel = computed(() => {
    const current = this.tipologiaFilter().trim();
    return current && current !== 'Todas' ? `Tipologia: ${current}` : 'Tipologia: Todas';
  });

  readonly selectedPriceTierLabel = computed(() => {
    const current = this.priceRangeFilter();
    return current === 'all'
      ? 'Faixa de valor: Qualquer'
      : `Faixa de valor: ${getPriceTierLabel(current)}`;
  });

  readonly selectedObjetivoLabel = computed(() => {
    const current = this.objetivoFilter();
    return current ? `Objetivo: ${current}` : 'Objetivo: Todos';
  });

  readonly selectedSortLabel = computed(() => `Ordenar: ${getLaunchSortLabel(this.sortOrder())}`);

  readonly searchedTerm = computed(() => {
    const parts = [
      this.searchQuery().trim(),
      this.hasActiveNeighborhood() ? this.bairroFilter().trim() : '',
      this.tipologiaFilter() !== 'Todas' ? this.tipologiaFilter() : '',
      this.hasActivePriceTier() ? getPriceTierLabel(this.priceRangeFilter()) : '',
      this.objetivoFilter() ?? '',
    ].filter((part) => part.length > 0);
    if (parts.length > 0) {
      return parts.join(' · ');
    }
    const filter = this.activeFilter().trim();
    return filter && filter !== 'Todos' ? filter : '';
  });

  readonly emptyStateHeading = computed(() => {
    const hasAttributeFilters =
      this.hasActiveTipologia() || this.hasActivePriceTier() || this.hasActiveObjetivo();
    if (hasAttributeFilters) {
      return 'Nenhum lançamento combina com esses filtros';
    }

    const locationParts = [
      this.searchQuery().trim(),
      this.hasActiveNeighborhood() ? this.bairroFilter().trim() : '',
    ].filter((part) => part.length > 0);
    if (locationParts.length > 0) {
      return `Ainda não temos lançamentos em "${locationParts.join(' · ')}" por aqui`;
    }

    const filter = this.activeFilter().trim();
    if (filter && filter !== 'Todos') {
      return `Ainda não temos lançamentos em "${filter}" por aqui`;
    }

    return 'Nenhum lançamento encontrado';
  });

  readonly activeEmptyStateChips = computed<
    readonly {
      readonly key: 'q' | 'bairro' | 'tipologia' | 'faixa' | 'objetivo';
      readonly label: string;
      readonly removeAriaLabel: string;
    }[]
  >(() => {
    const chips: {
      readonly key: 'q' | 'bairro' | 'tipologia' | 'faixa' | 'objetivo';
      readonly label: string;
      readonly removeAriaLabel: string;
    }[] = [];

    const query = this.searchQuery().trim();
    if (query.length > 0) {
      const label = `Busca: ${query}`;
      chips.push({ key: 'q', label, removeAriaLabel: `${label}, remover filtro` });
    }

    if (this.hasActiveNeighborhood()) {
      const label = this.selectedNeighborhoodLabel();
      chips.push({ key: 'bairro', label, removeAriaLabel: `${label}, remover filtro` });
    }

    if (this.hasActiveTipologia()) {
      const label = this.selectedTipologiaLabel();
      chips.push({ key: 'tipologia', label, removeAriaLabel: `${label}, remover filtro` });
    }

    if (this.hasActivePriceTier()) {
      const label = this.selectedPriceTierLabel();
      chips.push({ key: 'faixa', label, removeAriaLabel: `${label}, remover filtro` });
    }

    if (this.hasActiveObjetivo()) {
      const label = this.selectedObjetivoLabel();
      chips.push({ key: 'objetivo', label, removeAriaLabel: `${label}, remover filtro` });
    }

    return chips;
  });

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.hasActiveNeighborhood() ||
      this.activeFilter() !== 'Todos' ||
      this.tipologiaFilter() !== 'Todas' ||
      this.hasActivePriceTier() ||
      this.objetivoFilter() !== null ||
      this.hasActiveSort(),
  );

  readonly whatsappConciergeHref = computed(() => {
    const term = this.searchedTerm();
    const message = term
      ? `Olá! Estava explorando os lançamentos em BH (${term}) e gostaria de conversar sobre opções com esse perfil.`
      : 'Olá! Estava explorando o catálogo de lançamentos em BH e gostaria de ajuda para encontrar o perfil ideal para mim.';
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly matchedBairroGuide = computed<BairroListSummary | null>(() => {
    const candidates = [this.hasActiveNeighborhood() ? this.bairroFilter() : '', this.searchQuery()]
      .map((value) => normalizeSearchText(value))
      .filter((value) => value.length > 0 && value !== 'todos');

    const bairros = this.bairrosService.bairros();
    for (const candidate of candidates) {
      const match = findBairroGuide(bairros, candidate);
      if (match) {
        return match;
      }
    }

    return null;
  });

  private readonly searchUrlSync$ = new Subject<string | null>();
  private pendingTypedSearchQuery: string | null = null;
  private readonly searchBarRef = viewChild<M3SearchBarComponent>('searchBarRef');
  private readonly filtersContainerRef = viewChild<ElementRef<HTMLElement>>('filtersContainerRef');
  private readonly sortContainerRef = viewChild<ElementRef<HTMLElement>>('sortContainerRef');

  constructor() {
    // Sync query params on subscription (emits synchronously for SSR/prerendered HTML)
    // and on subsequent URL changes without using effects to propagate state.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((map) => {
      const q = (map.get('q') ?? '').trim();
      const bairro = (map.get('bairro') ?? '').trim() || 'Todos';
      const tipologia = resolveCanonicalTipologiaFilter(map.get('tipologia'));
      const objetivo = (map.get('objetivo') ?? '').trim() || null;
      const faixa = normalizePriceTierFilter(map.get('faixa'));
      const ordem = normalizeLaunchSortOrder(map.get('ordem'));

      const isFromTypingDebounce =
        this.pendingTypedSearchQuery !== null && q === this.pendingTypedSearchQuery;
      this.pendingTypedSearchQuery = null;

      const hasBairro = normalizeSearchText(bairro) !== 'todos';
      const resolvedFromQ = q ? this.resolveKnownNeighborhood(q) : null;

      if (resolvedFromQ && !hasBairro && !isFromTypingDebounce) {
        this.lancamentosService.setSearchQuery('');
        this.lancamentosService.setBairroFilter(resolvedFromQ);
        this.lancamentosService.setTipologiaFilter(tipologia);
        this.lancamentosService.setObjetivoFilter(objetivo);
        this.lancamentosService.setPriceRangeFilter(faixa);
        this.lancamentosService.setSortOrder(ordem);
        if (this.searchInput() !== '') {
          this.searchInput.set('');
        }
        this.syncQueryParams({ q: '', bairro: resolvedFromQ });
        return;
      }

      if (resolvedFromQ && hasBairro) {
        this.lancamentosService.setSearchQuery('');
        this.lancamentosService.setBairroFilter(bairro);
        this.lancamentosService.setTipologiaFilter(tipologia);
        this.lancamentosService.setObjetivoFilter(objetivo);
        this.lancamentosService.setPriceRangeFilter(faixa);
        this.lancamentosService.setSortOrder(ordem);
        if (this.searchInput() !== '') {
          this.searchInput.set('');
        }
        this.syncQueryParams({ q: '', bairro });
        return;
      }

      const hasTipologia = normalizeSearchText(tipologia) !== 'todas';
      const resolvedTipologiaFromQ = q ? resolveKnownTipologia(q) : null;

      if (resolvedTipologiaFromQ && !hasTipologia && !isFromTypingDebounce) {
        this.lancamentosService.setSearchQuery('');
        this.lancamentosService.setBairroFilter(bairro);
        this.lancamentosService.setTipologiaFilter(resolvedTipologiaFromQ);
        this.lancamentosService.setObjetivoFilter(objetivo);
        this.lancamentosService.setPriceRangeFilter(faixa);
        this.lancamentosService.setSortOrder(ordem);
        if (this.searchInput() !== '') {
          this.searchInput.set('');
        }
        this.syncQueryParams({ q: '', tipologia: resolvedTipologiaFromQ });
        return;
      }

      if (resolvedTipologiaFromQ && hasTipologia && !isFromTypingDebounce) {
        this.lancamentosService.setSearchQuery('');
        this.lancamentosService.setBairroFilter(bairro);
        this.lancamentosService.setTipologiaFilter(tipologia);
        this.lancamentosService.setObjetivoFilter(objetivo);
        this.lancamentosService.setPriceRangeFilter(faixa);
        this.lancamentosService.setSortOrder(ordem);
        if (this.searchInput() !== '') {
          this.searchInput.set('');
        }
        this.syncQueryParams({ q: '', tipologia });
        return;
      }

      this.lancamentosService.setSearchQuery(q);
      this.lancamentosService.setBairroFilter(bairro);
      this.lancamentosService.setTipologiaFilter(tipologia);
      this.lancamentosService.setObjetivoFilter(objetivo);
      this.lancamentosService.setPriceRangeFilter(faixa);
      this.lancamentosService.setSortOrder(ordem);
      if (this.searchInput().trim() !== q) {
        this.searchInput.set(q);
      }
    });

    this.searchUrlSync$
      .pipe(
        switchMap((term) => (term === null ? EMPTY : timer(200).pipe(map(() => term)))),
        takeUntilDestroyed(),
      )
      .subscribe((term) => {
        const trimmed = term.trim();
        const currentUrlQ = (this.route.snapshot.queryParamMap.get('q') ?? '').trim();
        if (trimmed !== currentUrlQ) {
          this.pendingTypedSearchQuery = trimmed;
          this.syncQueryParams({ q: trimmed });
        }
      });
  }

  onSearchInputChange(term: string): void {
    this.searchInput.set(term);
    this.lancamentosService.setSearchQuery(term);
    this.searchUrlSync$.next(term);
  }

  onMenuOpenChange(menu: DropdownMenuKey, open: boolean): void {
    if (open) {
      this.openMenu.set(menu);
    } else if (this.openMenu() === menu) {
      this.openMenu.set(null);
    }
  }

  closeMenus(): void {
    this.openMenu.set(null);
  }

  private createMenuOpenSignal(menu: DropdownMenuKey): WritableSignal<boolean> {
    const read = computed(() => this.openMenu() === menu);
    const set = (value: boolean): void => {
      this.onMenuOpenChange(menu, value);
    };
    const update = (updateFn: (value: boolean) => boolean): void => {
      set(updateFn(read()));
    };
    return Object.assign(read, {
      set,
      update,
      asReadonly: () => read,
    }) as WritableSignal<boolean>;
  }

  onDocumentClick(event: Event): void {
    const target = event.target as Node | null;
    if (!target) {
      return;
    }
    const filtersContainer = this.filtersContainerRef()?.nativeElement;
    const sortContainer = this.sortContainerRef()?.nativeElement;
    const insideFilters = filtersContainer ? filtersContainer.contains(target) : false;
    const insideSort = sortContainer ? sortContainer.contains(target) : false;
    if (!insideFilters && !insideSort) {
      this.closeMenus();
    }
  }

  readonly selectedNeighborhoodOptionValue = computed<string | null>(() => {
    if (!this.hasActiveNeighborhood()) {
      return 'Todos';
    }
    const active = this.quickNeighborhoods().find((bairro) => this.isNeighborhoodActive(bairro));
    if (active) {
      return active;
    }
    const pinned = this.bairroFilter().trim();
    return pinned || null;
  });

  readonly selectedTipologiaOptionValue = computed<string>(
    () => this.tipologiaFilter().trim() || 'Todas',
  );

  readonly selectedObjetivoOptionValue = computed<string>(() => this.objetivoFilter() ?? 'Todos');

  selectNeighborhoodOption(bairro: string): void {
    this.closeMenus();
    this.selectNeighborhood(bairro);
  }

  selectTipologiaOption(tipologia: string): void {
    this.closeMenus();
    this.selectTipologia(tipologia);
  }

  selectPriceTierOption(priceTier: string): void {
    this.closeMenus();
    this.selectPriceTier(priceTier);
  }

  selectObjetivoOption(objetivo: string): void {
    this.closeMenus();
    this.selectObjetivo(objetivo === 'Todos' ? null : objetivo);
  }

  selectSortOption(order: string): void {
    this.closeMenus();
    this.selectSortOrder(order);
  }

  navigateToLaunch(slug: string): void {
    const trimmed = slug.trim();
    if (!trimmed) return;
    void this.router.navigate(['/lancamentos', trimmed]);
  }

  navigateToGuide(slug: string): void {
    const trimmed = slug.trim();
    if (!trimmed) return;
    void this.router.navigate(['/bairros', trimmed]);
  }

  onSearchSubmitted(term: string): void {
    const trimmed = term.trim();
    const resolvedNeighborhood = this.resolveKnownNeighborhood(trimmed);
    if (resolvedNeighborhood) {
      this.searchInput.set('');
      this.lancamentosService.setSearchQuery('');
      this.selectNeighborhood(resolvedNeighborhood);
      return;
    }
    const resolvedTipologia = resolveKnownTipologia(trimmed);
    if (resolvedTipologia) {
      this.searchInput.set('');
      this.lancamentosService.setSearchQuery('');
      this.selectTipologia(resolvedTipologia);
      return;
    }
    this.searchInput.set(trimmed);
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setSearchQuery(trimmed);
    this.syncQueryParams({ q: trimmed });
  }

  clearSearch(): void {
    this.searchInput.set('');
    this.lancamentosService.setSearchQuery('');
    this.syncQueryParams({ q: '' });
  }

  selectNeighborhood(bairro: string): void {
    const trimmed = bairro.trim();
    const next = trimmed && normalizeSearchText(trimmed) !== 'todos' ? trimmed : 'Todos';
    const shouldClearSearch = this.resolveKnownNeighborhood(this.searchInput()) !== null;
    if (shouldClearSearch) {
      this.searchInput.set('');
      this.lancamentosService.setSearchQuery('');
    }
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setBairroFilter(next);
    this.syncQueryParams({
      ...(shouldClearSearch ? { q: '' } : {}),
      bairro: next === 'Todos' ? '' : next,
    });
  }

  private resolveKnownNeighborhood(term: string): string | null {
    return resolveKnownNeighborhood(term, this.quickNeighborhoods(), this.bairrosService.bairros());
  }

  selectTipologia(tipologia: string): void {
    const next = resolveCanonicalTipologiaFilter(tipologia);
    const shouldClearSearch = resolveKnownTipologia(this.searchInput()) !== null;
    if (shouldClearSearch) {
      this.searchInput.set('');
      this.lancamentosService.setSearchQuery('');
    }
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setTipologiaFilter(next);
    this.syncQueryParams({
      ...(shouldClearSearch ? { q: '' } : {}),
      tipologia: next === 'Todas' ? '' : next,
    });
  }

  selectPriceTier(priceTier: string | null): void {
    const next = normalizePriceTierFilter(priceTier);
    this.lancamentosService.setPriceRangeFilter(next);
    this.syncQueryParams({ faixa: next === 'all' ? '' : next });
  }

  selectObjetivo(objetivo: string | null): void {
    const next = normalizeObjetivoFilter(objetivo);
    this.lancamentosService.setObjetivoFilter(next);
    this.syncQueryParams({ objetivo: next ?? '' });
  }

  selectSortOrder(order: string | null): void {
    const next = normalizeLaunchSortOrder(order);
    this.lancamentosService.setSortOrder(next);
    this.syncQueryParams({ ordem: next === 'relevancia' ? '' : next });
  }

  clearObjetivo(): void {
    this.closeMenus();
    this.lancamentosService.setObjetivoFilter(null);
    this.syncQueryParams({ objetivo: '' });
  }

  removeActiveFilterChip(key: 'q' | 'bairro' | 'tipologia' | 'faixa' | 'objetivo'): void {
    this.closeMenus();
    switch (key) {
      case 'q':
        this.clearSearch();
        return;
      case 'bairro':
        this.selectNeighborhood('Todos');
        return;
      case 'tipologia':
        this.selectTipologia('Todas');
        return;
      case 'faixa':
        this.selectPriceTier('all');
        return;
      case 'objetivo':
        this.clearObjetivo();
        return;
    }
  }

  isNeighborhoodActive(bairro: string): boolean {
    const current = normalizeSearchText(this.bairroFilter()).replace(/-/g, ' ');
    if (!current || current === 'todos') {
      return false;
    }
    return current === normalizeSearchText(bairro).replace(/-/g, ' ');
  }

  isTipologiaActive(tipologia: string): boolean {
    return normalizeSearchText(this.tipologiaFilter()) === normalizeSearchText(tipologia);
  }

  isPriceTierActive(priceTier: PriceTierFilter): boolean {
    return this.priceRangeFilter() === priceTier;
  }

  isObjetivoActive(objetivo: string): boolean {
    const current = this.objetivoFilter();
    return current !== null && current.toLowerCase() === objetivo.trim().toLowerCase();
  }

  isSortActive(order: LaunchSortOrder): boolean {
    return this.sortOrder() === order;
  }

  clearFilters(): void {
    this.closeMenus();
    this.searchInput.set('');
    this.lancamentosService.setSearchQuery('');
    this.lancamentosService.setBairroFilter('Todos');
    this.lancamentosService.setActiveFilter('Todos');
    this.lancamentosService.setTipologiaFilter('Todas');
    this.lancamentosService.setPriceRangeFilter('all');
    this.lancamentosService.setObjetivoFilter(null);
    this.lancamentosService.setSortOrder('relevancia');
    this.syncQueryParams({
      q: '',
      bairro: '',
      tipologia: '',
      faixa: '',
      objetivo: '',
      ordem: '',
    });
    this.searchBarRef()?.focusInput();
  }

  private syncQueryParams(updates: {
    q?: string;
    bairro?: string;
    tipologia?: string;
    faixa?: string;
    objetivo?: string;
    ordem?: string;
  }): void {
    this.searchUrlSync$.next(null);

    const nextQ = 'q' in updates ? (updates.q ?? '').trim() : this.searchInput().trim();
    const queryParams: Record<string, string | null> = {
      q: nextQ || null,
    };

    if ('bairro' in updates) {
      queryParams['bairro'] = updates.bairro || null;
    }
    if ('tipologia' in updates) {
      queryParams['tipologia'] = updates.tipologia || null;
    }
    if ('faixa' in updates) {
      queryParams['faixa'] = updates.faixa || null;
    }
    if ('objetivo' in updates) {
      queryParams['objetivo'] = updates.objetivo || null;
    }
    if ('ordem' in updates) {
      queryParams['ordem'] = updates.ordem || null;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
