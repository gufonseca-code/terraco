import { Listbox, Option } from '@angular/aria/listbox';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import {
  UtmService,
  buildExpiredTableWhatsAppMessage,
  formatPriceOrConsult,
  resolveExpiredTableInfo,
  type ExpiredTableInfo,
  type Lancamento,
  type LaunchFloorPlan,
  type LaunchMediaItem,
} from '../../core';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3ConnectedGroupDirective,
  M3ConnectedGroupItemDirective,
} from '../shared/m3-tactile.directives';
import { WhatsAppHandoffComponent } from '../shared/whatsapp-handoff.component';
import { ExpiredTableNoticeComponent } from './expired-table-notice.component';
import { ImageLightboxComponent } from './image-lightbox.component';

type PlanIntentKey = 'tabela_planta' | 'condicoes_entrada' | 'agendar_visita';

interface PlanIntentOption {
  readonly key: PlanIntentKey;
  readonly label: string;
  readonly ctaLabel: string;
}

const PLAN_INTENT_OPTIONS: readonly PlanIntentOption[] = [
  {
    key: 'tabela_planta',
    label: 'Tabela e disponibilidade',
    ctaLabel: 'Perguntar sobre esta planta no WhatsApp',
  },
  {
    key: 'condicoes_entrada',
    label: 'Condições e entrada',
    ctaLabel: 'Consultar entrada desta planta no WhatsApp',
  },
  {
    key: 'agendar_visita',
    label: 'Agendar visita',
    ctaLabel: 'Agendar visita desta planta no WhatsApp',
  },
];

export function shouldDisplayPlanAreaBadge(
  plan: Pick<LaunchFloorPlan, 'titulo' | 'metragem'>,
): boolean {
  const area = plan.metragem.trim();
  if (!area) {
    return false;
  }
  return !plan.titulo.includes(area);
}

@Component({
  selector: 'app-launch-floor-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Listbox,
    Option,
    M3ButtonDirective,
    M3ChipDirective,
    M3ConnectedGroupDirective,
    M3ConnectedGroupItemDirective,
    WhatsAppHandoffComponent,
    ExpiredTableNoticeComponent,
    ImageLightboxComponent,
  ],
  host: { class: 'block' },
  template: `
    @if (hasPlans()) {
      <section aria-labelledby="floor-plans-heading">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div class="space-y-1.5">
            <h2
              id="floor-plans-heading"
              class="font-display text-[clamp(1.25rem,2vw,1.5rem)] font-medium not-italic leading-[1.2] tracking[-0.015em] text-ink"
            >
              Plantas e tipologias
            </h2>
            <p class="max-w-2xl text-sm font-normal leading-relaxed text-ink-muted">
              Explore as opções de {{ item().metragem }} sem cadastro. Selecione uma planta para
              ampliar os detalhes ou tirar dúvidas no WhatsApp.
            </p>
          </div>

          <p class="text-[13px] font-normal text-ink-muted tabular-nums">
            {{ plans().length }}
            {{ plans().length === 1 ? 'planta disponível' : 'plantas disponíveis' }}
          </p>
        </div>

        @if (expiredTableInfo(); as expired) {
          <div class="mt-3">
            <app-expired-table-notice
              [expired]="expired"
              [whatsappHref]="whatsappUpdatedTableHref()"
              variant="inline"
              messageSuffix="Valores exibidos como referência anterior"
              bannerTestId="floor-plans-expired-table-notice"
              linkTestId="floor-plans-expired-table-whatsapp"
            />
          </div>
        }

        @if (categories().length > 2) {
          <div
            appM3ConnectedGroup
            tone="canvas"
            aria-label="Filtrar plantas por tipologia"
            class="mt-5"
          >
            @for (category of categories(); track category.name) {
              @let active = selectedCategory() === category.name;
              <button
                type="button"
                appM3ConnectedGroupItem
                [active]="active"
                (click)="selectCategory(category.name)"
                class="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-4 py-1.5 text-[13px] font-medium sm:min-h-[38px]"
              >
                <span>{{ category.name }}</span>
                <span
                  [class]="
                    active
                      ? 'text-[12px] text-ink-inverse/75 tabular-nums'
                      : 'text-[12px] text-ink-muted tabular-nums'
                  "
                >
                  {{ category.count }}
                </span>
              </button>
            }
          </div>
        }

        <div class="mt-6 grid gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
          <!-- Unified responsive listbox: single-column across mobile, tablet, and desktop -->
          @for (activeCategory of listboxCategoryKey(); track activeCategory.key) {
            <div
              ngListbox
              [value]="activePlanSelection()"
              (valueChange)="onPlanSelectionChange($event)"
              orientation="vertical"
              [multi]="false"
              selectionMode="follow"
              [class]="
                shouldBoundMobileList()
                  ? 'block min-w-0 max-h-[320px] space-y-1.5 overflow-y-auto rounded-[24px] bg-canvas p-2.5 md:flex md:max-h-none md:flex-col md:gap-2 md:space-y-0 md:overflow-visible lg:col-span-5 lg:max-h-[560px] lg:overflow-y-auto'
                  : 'block min-w-0 space-y-1.5 rounded-[24px] bg-canvas p-2.5 md:flex md:flex-col md:gap-2 md:space-y-0 lg:col-span-5 lg:max-h-[560px] lg:overflow-y-auto'
              "
              aria-label="Lista de plantas"
            >
              @for (plan of filteredPlans(); track plan.id) {
                @let isSelected = activePlan()?.id === plan.id;
                <div
                  ngOption
                  [value]="plan.id"
                  [label]="plan.titulo"
                  [class]="
                    isSelected
                      ? 'terraco-m3-select-card group flex min-h-[44px] w-full min-w-0 cursor-pointer flex-col justify-between gap-2 border-[1.5px] border-ink bg-[#F3EFE6] p-3.5 text-left text-[#1C1B19] sm:p-4'
                      : 'terraco-m3-select-card group flex min-h-[44px] w-full min-w-0 cursor-pointer flex-col justify-between gap-2 border-[1.5px] border-transparent bg-transparent p-3.5 text-left text-[#1C1B19] hover:bg-[#F3EFE6]/55 sm:p-4'
                  "
                >
                  <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2">
                        @if (isSelected) {
                          <span
                            aria-hidden="true"
                            data-testid="floor-plan-selected-check"
                            class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-ink-inverse"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor" class="h-3 w-3">
                              <path
                                fill-rule="evenodd"
                                clip-rule="evenodd"
                                d="M16.704 5.29a1 1 0 010 1.42l-7.25 7.25a1 1 0 01-1.414 0l-3.25-3.25a1 1 0 011.414-1.42l2.543 2.544 6.543-6.544a1 1 0 011.414 0z"
                              />
                            </svg>
                          </span>
                        }
                        <p
                          [class]="
                            isSelected
                              ? 'terraco-wrap-text text-[14px] font-semibold leading-snug text-[#1C1B19]'
                              : 'terraco-wrap-text text-[14px] font-medium leading-snug text-[#1C1B19]'
                          "
                        >
                          {{ plan.titulo }}
                        </p>
                      </div>
                      <p class="terraco-wrap-text mt-0.5 text-[13px] font-normal text-ink-muted">
                        {{ plan.quartos }} · {{ plan.banhos }}
                      </p>
                    </div>
                    @if (showAreaBadge(plan)) {
                      <span
                        data-testid="plan-option-area"
                        [class]="
                          isSelected
                            ? 'shrink-0 text-[13px] font-semibold text-[#1C1B19] tabular-nums'
                            : 'shrink-0 text-[13px] font-medium text-[#1C1B19] tabular-nums'
                        "
                      >
                        {{ plan.metragem }}
                      </span>
                    }
                  </div>

                  <div
                    class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border-subtle/70 pt-2 text-[13px]"
                  >
                    @if (plan.precoAPartirDe) {
                      @if (expiredTableInfo()) {
                        <span
                          data-testid="floor-plan-card-price"
                          class="terraco-wrap-text font-medium text-ink-muted tabular-nums"
                        >
                          Ref. anterior: {{ formatPrice(plan.precoAPartirDe) }}
                        </span>
                      } @else {
                        <span
                          data-testid="floor-plan-card-price"
                          [class]="
                            isSelected
                              ? 'terraco-wrap-text font-semibold text-[#1C1B19] tabular-nums'
                              : 'terraco-wrap-text font-medium text-[#1C1B19] tabular-nums'
                          "
                        >
                          A partir de {{ formatPrice(plan.precoAPartirDe) }}
                        </span>
                      }
                    } @else {
                      <span class="terraco-wrap-text font-normal text-ink-muted">
                        Valor sob consulta
                      </span>
                    }
                    @if (plan.unidades) {
                      <span class="terraco-wrap-text text-ink-muted">
                        {{ plan.unidades }}
                      </span>
                    } @else if (!plan.precoAPartirDe && plan.destaque) {
                      <p
                        data-testid="plan-option-highlight"
                        class="line-clamp-1 min-w-0 basis-full text-[13px] font-normal text-ink-muted"
                      >
                        {{ plan.destaque }}
                      </p>
                    }
                  </div>
                </div>
              }
            </div>
          }

          <!-- Active floor plan stage -->
          @if (activePlan(); as plan) {
            <div class="min-w-0 rounded-md bg-canvas p-4 sm:p-6 lg:col-span-7">
              <p
                data-testid="active-floor-plan-status"
                aria-live="polite"
                aria-atomic="true"
                class="sr-only"
              >
                {{ activePlanAnnouncement() }}
              </p>
              <div
                data-testid="floor-plan-stage"
                class="group/stage relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-md border border-border-subtle bg-elevated p-3 pt-11 pb-14 sm:min-h-[380px] sm:p-5 sm:pt-12 sm:pb-16"
              >
                <span
                  aria-hidden="true"
                  class="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-pill border border-border-subtle bg-canvas/90 px-3 py-1 text-[12px] font-normal text-ink-muted transition-colors group-hover/stage:text-ink"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-3.5 w-3.5"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" x2="16.65" y1="21" y2="16.65" />
                    <line x1="11" x2="11" y1="8" y2="14" />
                    <line x1="8" x2="14" y1="11" y2="11" />
                  </svg>
                  <span>Clique na planta para ampliar</span>
                </span>

                <button
                  type="button"
                  (click)="openActivePlanLightbox()"
                  [attr.aria-label]="'Ampliar ' + plan.titulo + ' em tela cheia'"
                  class="flex h-full w-full cursor-zoom-in items-center justify-center rounded-md focus-visible:outline-offset-[-2px]"
                >
                  <img
                    data-testid="active-floor-plan-image"
                    [src]="plan.imagem"
                    [alt]="plan.alt"
                    [attr.width]="plan.width"
                    [attr.height]="plan.height"
                    decoding="async"
                    class="max-h-[340px] w-auto object-contain transition-transform duration-300 group-hover/stage:scale-[1.01] motion-reduce:transition-none motion-reduce:group-hover/stage:scale-100 sm:max-h-[400px]"
                  />
                </button>

                <button
                  type="button"
                  appM3Button
                  variant="tonal"
                  (click)="openActivePlanLightbox()"
                  aria-label="Ampliar planta em tela cheia"
                  class="absolute right-3 bottom-3 inline-flex min-h-[44px] items-center gap-1.5 border border-border-subtle bg-elevated/95 px-3.5 py-1.5 text-[13px] text-ink shadow-xs backdrop-blur-xs hover:border-ink/35 hover:bg-elevated sm:min-h-[38px]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="h-3.5 w-3.5"
                  >
                    <path d="M15 3h6v6" />
                    <path d="M9 21H3v-6" />
                    <path d="M21 3l-7 7" />
                    <path d="M3 21l7-7" />
                  </svg>
                  <span>Ampliar planta</span>
                </button>
              </div>

              <div class="mt-5 space-y-4">
                <div class="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                  <div>
                    <h3
                      class="font-display text-lg font-medium not-italic leading-snug tracking-[-0.01em] text-ink"
                    >
                      {{ plan.titulo }}
                    </h3>
                    @if (plan.destaque || plan.unidades) {
                      <p class="mt-0.5 text-[13px] font-normal text-ink-muted">
                        {{ plan.destaque }}
                        @if (plan.destaque && plan.unidades) {
                          <span> · </span>
                        }
                        @if (plan.unidades) {
                          <span>{{ plan.unidades }}</span>
                        }
                      </p>
                    }
                  </div>

                  @if (plan.precoAPartirDe) {
                    <div class="sm:text-right">
                      <p
                        data-testid="active-floor-plan-price-label"
                        class="text-[13px] font-normal text-ink-muted"
                      >
                        {{ expiredTableInfo() ? 'A partir de (ref. anterior)' : 'A partir de' }}
                      </p>
                      <p
                        [class]="
                          expiredTableInfo()
                            ? 'font-display text-xl font-medium leading-tight text-[#4A433B] tabular-nums'
                            : 'font-display text-xl font-medium leading-tight text-ink tabular-nums'
                        "
                      >
                        {{ formatPrice(plan.precoAPartirDe) }}
                      </p>
                    </div>
                  }
                </div>

                <!-- Transparent specs row -->
                <dl
                  class="grid grid-cols-2 gap-3 border-y border-border-subtle py-3.5 sm:grid-cols-3"
                >
                  <div>
                    <dt class="text-[13px] font-normal text-ink-muted">Área privativa</dt>
                    <dd class="mt-0.5 text-[14px] font-medium text-ink tabular-nums">
                      {{ plan.metragem }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[13px] font-normal text-ink-muted">Configuração</dt>
                    <dd class="mt-0.5 text-[14px] font-medium text-ink">
                      {{ plan.quartos }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[13px] font-normal text-ink-muted">Banhos</dt>
                    <dd class="mt-0.5 text-[14px] font-medium text-ink">
                      {{ plan.banhos }}
                    </dd>
                  </div>
                </dl>

                @if (plan.entradaExemplo || plan.parcelaExemplo) {
                  <div
                    class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface/75 px-3.5 py-2.5 text-[13px]"
                  >
                    <span class="font-normal text-ink-muted"> Referência de fluxo na obra: </span>
                    <span class="font-medium text-ink tabular-nums">
                      @if (plan.entradaExemplo) {
                        Entrada {{ formatPrice(plan.entradaExemplo) }}
                      }
                      @if (plan.entradaExemplo && plan.parcelaExemplo) {
                        <span> · </span>
                      }
                      @if (plan.parcelaExemplo) {
                        {{ plan.parcelaExemplo }}
                      }
                    </span>
                  </div>
                }

                <!-- Progressive intent + contextual WhatsApp CTA -->
                <div class="space-y-3 border-t border-border-subtle pt-4">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-[13px] font-normal text-ink-muted">
                      O que você precisa agora:
                    </span>
                    @for (intent of intentOptions; track intent.key) {
                      <button
                        type="button"
                        appM3Chip
                        tone="light"
                        [active]="selectedIntent() === intent.key"
                        (click)="selectIntent(intent.key)"
                        [attr.aria-pressed]="selectedIntent() === intent.key"
                        class="inline-flex min-h-[44px] items-center px-3.5 py-1.5 text-[13px] sm:min-h-[38px]"
                      >
                        {{ intent.label }}
                      </button>
                    }
                  </div>

                  <app-whatsapp-handoff
                    [message]="activePlanWhatsappMessage()"
                    [ctaLabel]="activeIntentOption().ctaLabel"
                    tone="light"
                    layout="band"
                    buttonVariant="tonal"
                    previewTestId="floor-plan-whatsapp-preview"
                  />

                  @if (item().plantasObservacao) {
                    <p class="pt-1 text-[13px] font-normal leading-[1.5] text-ink-muted">
                      {{ item().plantasObservacao }}
                    </p>
                  }
                </div>
              </div>
            </div>
          }
        </div>

        @if (item().tipologiasPorPavimento?.length || item().orientacaoSolarResumo) {
          <div class="mt-8 border-t border-border-subtle pt-6">
            @if (item().tipologiasPorPavimento; as grupos) {
              <dl class="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:gap-8">
                @for (grupo of grupos; track grupo.pavimento) {
                  <div
                    class="min-w-0 space-y-1 border-l-2 pl-4"
                    [class.border-brand]="grupo.destaque"
                    [class.border-border-subtle]="!grupo.destaque"
                  >
                    <dt class="text-[13px] font-medium text-ink">
                      {{ grupo.pavimento }}
                    </dt>
                    <dd
                      class="text-[14px] font-medium leading-[1.45] text-ink tabular-nums sm:text-[15px]"
                    >
                      {{ grupo.metragens }}
                    </dd>
                    <dd class="text-[13px] font-normal leading-[1.45] text-ink-muted">
                      {{ grupo.resumo }}
                      @if (grupo.orientacaoSolar) {
                        <span> · {{ grupo.orientacaoSolar }}</span>
                      }
                    </dd>
                  </div>
                }
              </dl>
            }

            @if (item().orientacaoSolarResumo) {
              <p class="mt-5 max-w-[72ch] text-[13px] font-normal leading-[1.55] text-ink-muted">
                <span class="font-medium text-ink">Orientação solar:</span>
                {{ item().orientacaoSolarResumo }}
              </p>
            }
          </div>
        }

        @if (item().plantasImplantacao?.length) {
          <div class="mt-8 border-t border-border-subtle pt-6">
            <h3
              class="font-display text-base font-medium not-italic leading-snug tracking-[-0.01em] text-ink"
            >
              Implantação por pavimento
            </h3>
            <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              @for (impl of item().plantasImplantacao ?? []; track impl.url) {
                <figure class="space-y-2">
                  <img
                    [src]="impl.url"
                    [alt]="impl.alt"
                    [attr.width]="impl.width ?? null"
                    [attr.height]="impl.height ?? null"
                    loading="lazy"
                    decoding="async"
                    class="w-full rounded-[16px] border border-border-subtle bg-elevated object-contain"
                  />
                  <figcaption class="text-[13px] font-normal text-ink-muted">
                    {{ impl.alt }}
                  </figcaption>
                </figure>
              }
            </div>
          </div>
        }
      </section>

      @defer (when lightboxOpen()) {
        <app-image-lightbox
          [images]="filteredPlanMedia()"
          [initialIndex]="lightboxIndex()"
          [isOpen]="lightboxOpen()"
          (indexChange)="onLightboxIndexChange($event)"
          (closed)="closeLightbox()"
        />
      }
    }
  `,
})
export class LaunchFloorPlansComponent {
  private readonly utmService = inject(UtmService);

  readonly item = input.required<Lancamento>();
  private readonly itemSlug = computed(() => this.item().slug);
  readonly intentOptions = PLAN_INTENT_OPTIONS;

  readonly selectedCategory = linkedSignal({
    source: this.itemSlug,
    computation: () => 'Todas',
  });
  readonly selectedPlanId = linkedSignal<string, string | null>({
    source: this.itemSlug,
    computation: () => null,
  });
  readonly selectedIntent = linkedSignal<string, PlanIntentKey>({
    source: this.itemSlug,
    computation: () => 'tabela_planta',
  });
  readonly lightboxOpen = linkedSignal({
    source: this.itemSlug,
    computation: () => false,
  });
  readonly lightboxIndex = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });

  readonly plans = computed<readonly LaunchFloorPlan[]>(() => this.item().plantas ?? []);

  readonly expiredTableInfo = computed<ExpiredTableInfo | null>(() =>
    resolveExpiredTableInfo(this.item()),
  );

  readonly whatsappUpdatedTableHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      buildExpiredTableWhatsAppMessage(this.item(), this.expiredTableInfo()),
    ),
  );

  readonly hasPlans = computed(() => this.plans().length > 0);

  readonly categories = computed(() => {
    const allPlans = this.plans();
    const counts = new Map<string, number>();
    for (const plan of allPlans) {
      counts.set(plan.categoria, (counts.get(plan.categoria) ?? 0) + 1);
    }
    return [
      { name: 'Todas', count: allPlans.length },
      ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
    ];
  });

  readonly filteredPlans = computed<readonly LaunchFloorPlan[]>(() => {
    const category = this.selectedCategory();
    const allPlans = this.plans();
    if (category === 'Todas') {
      return allPlans;
    }
    return allPlans.filter((plan) => plan.categoria === category);
  });

  readonly shouldBoundMobileList = computed(() => this.filteredPlans().length > 5);
  readonly listboxCategoryKey = computed(() => [{ key: this.selectedCategory() }]);

  readonly activePlan = computed<LaunchFloorPlan | null>(() => {
    const list = this.filteredPlans();
    if (list.length === 0) return null;
    const currentId = this.selectedPlanId();
    return list.find((plan) => plan.id === currentId) ?? list[0];
  });

  readonly activePlanSelection = computed<string[]>(() => {
    const current = this.activePlan();
    return current ? [current.id] : [];
  });

  readonly activePlanAnnouncement = computed(() => {
    const plan = this.activePlan();
    if (!plan) return '';
    const expired = this.expiredTableInfo();
    const priceText = plan.precoAPartirDe
      ? expired
        ? `referência anterior ${formatPriceOrConsult(plan.precoAPartirDe)}`
        : `a partir de ${formatPriceOrConsult(plan.precoAPartirDe)}`
      : 'valor sob consulta';
    return `Planta selecionada: ${plan.titulo}, ${plan.metragem}, ${priceText}.`;
  });

  readonly filteredPlanMedia = computed<readonly LaunchMediaItem[]>(() =>
    this.filteredPlans().map((plan) => ({
      url: plan.imagem,
      alt: plan.alt,
      width: plan.width,
      height: plan.height,
    })),
  );

  readonly activeIntentOption = computed(
    () =>
      PLAN_INTENT_OPTIONS.find((opt) => opt.key === this.selectedIntent()) ??
      PLAN_INTENT_OPTIONS[0],
  );

  readonly activePlanWhatsappMessage = computed(() => {
    const launch = this.item();
    const plan = this.activePlan();
    if (!plan) {
      return launch.whatsappMensagem;
    }

    const expired = this.expiredTableInfo();
    const priceText = plan.precoAPartirDe
      ? expired
        ? ` (ref. anterior ${formatPriceOrConsult(plan.precoAPartirDe)} da ${expired.label}, vencida em ${expired.formattedDate})`
        : ` (a partir de ${formatPriceOrConsult(plan.precoAPartirDe)})`
      : '';
    const unitsText = plan.unidades ? `, ${plan.unidades}` : '';
    const intent = this.selectedIntent();

    if (intent === 'condicoes_entrada') {
      if (expired) {
        return plan.precoAPartirDe
          ? `Oi! Quero consultar condições de entrada e fluxo de pagamento com a tabela vigente atualizada para a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`
          : `Oi! Vi que a ${expired.label} venceu em ${expired.formattedDate}. Quero consultar condições de entrada e fluxo de pagamento com a tabela vigente atualizada para a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro}).`;
      }
      return `Oi! Quero consultar condições de entrada e fluxo de pagamento para a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`;
    }

    if (intent === 'agendar_visita') {
      return `Oi! Gostaria de agendar uma visita para conhecer a planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro}).`;
    }

    if (expired) {
      return plan.precoAPartirDe
        ? `Oi! Quero receber a tabela vigente atualizada e disponibilidade da planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`
        : `Oi! Vi que a ${expired.label} venceu em ${expired.formattedDate}. Quero receber a tabela vigente atualizada e disponibilidade da planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro}).`;
    }

    return `Oi! Quero receber a tabela completa e disponibilidade da planta ${plan.titulo} (${plan.metragem}${unitsText}) do ${launch.nome} (${launch.bairro})${priceText}.`;
  });

  readonly activePlanWhatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.activePlanWhatsappMessage()),
  );

  formatPrice(value: number): string {
    return formatPriceOrConsult(value);
  }

  showAreaBadge(plan: LaunchFloorPlan): boolean {
    return shouldDisplayPlanAreaBadge(plan);
  }

  onPlanSelectionChange(values: readonly string[]): void {
    const nextId = values[0];
    if (nextId) {
      this.selectedPlanId.set(nextId);
    }
  }

  selectCategory(category: string): void {
    this.selectedCategory.set(category);
    const firstInCat = this.filteredPlans()[0];
    this.selectedPlanId.set(firstInCat ? firstInCat.id : null);
  }

  selectPlan(planId: string): void {
    this.selectedPlanId.set(planId);
  }

  selectIntent(intent: PlanIntentKey): void {
    this.selectedIntent.set(intent);
  }

  openActivePlanLightbox(): void {
    const current = this.activePlan();
    if (!current) return;
    const index = this.filteredPlans().findIndex((p) => p.id === current.id);
    this.lightboxIndex.set(index >= 0 ? index : 0);
    this.lightboxOpen.set(true);
  }

  onLightboxIndexChange(index: number): void {
    const targetPlan = this.filteredPlans()[index];
    if (targetPlan) {
      this.lightboxIndex.set(index);
      this.selectedPlanId.set(targetPlan.id);
    }
  }

  closeLightbox(): void {
    this.lightboxOpen.set(false);
  }
}
