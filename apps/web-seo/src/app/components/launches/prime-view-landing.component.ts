import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BairrosService,
  LancamentosService,
  UtmService,
  type BairroSummary,
  type Lancamento,
  type LancamentoSummary,
  type LaunchMediaItem,
} from '../../core';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { type JourneyDestination, NextJourneyComponent } from '../shared/next-journey.component';
import { ImageLightboxComponent } from './image-lightbox.component';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';
import { LaunchHeroHeaderComponent } from './launch-hero-header.component';
import { LaunchJourneyComponent } from './launch-journey.component';
import { LaunchPaymentConditionsComponent } from './launch-payment-conditions.component';
import { LaunchPillarsSurroundComponent } from './launch-pillars-surround.component';
import { LaunchSectionNavComponent } from './launch-section-nav.component';
import { LaunchSimulatorComponent } from './launch-simulator.component';
import { LaunchWhatsappIntentStripComponent } from './launch-whatsapp-intent-strip.component';

export type { LaunchIntentKey } from './launch-whatsapp-intent-strip.component';

@Component({
  selector: 'app-prime-view-landing',
  imports: [
    RouterLink,
    M3ButtonDirective,
    ImageLightboxComponent,
    LaunchCardComponent,
    LaunchFloorPlansComponent,
    LaunchHeroHeaderComponent,
    LaunchJourneyComponent,
    LaunchPaymentConditionsComponent,
    LaunchPillarsSurroundComponent,
    LaunchSectionNavComponent,
    LaunchSimulatorComponent,
    LaunchWhatsappIntentStripComponent,
    NextJourneyComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-1 flex-col bg-canvas">
      <!-- Primeira dobra limpa e protagonista sobre #FAF8F4 -->
      <app-launch-hero-header
        [item]="item()"
        [bairroGuideSlug]="bairroGuideSlug()"
        [galleryCount]="galleryImages().length"
        [heroSecondaryImages]="heroSecondaryImages()"
        (openGallery)="openLightbox($event)"
        (openMedia)="openLightboxForMedia($event)"
        (navigateToSection)="scrollToSection($event.event, $event.sectionId)"
      />

      <!-- M3E Pill Bar sticky no escopo da página -->
      <app-launch-section-nav
        #sectionNav
        [itemSlug]="itemSlug()"
        [hasPilares]="hasPilares()"
        [hasEntorno]="hasEntorno()"
        [hasPlantas]="hasPlantas()"
        [hasPrice]="hasPrice()"
        [hasGallery]="hasGallery()"
        [hasOtherLaunches]="otherLaunches().length > 0"
      />

      <!-- Sobre, Pilares (Abas/Chips M3E) e Entorno sobre #FAF8F4 -->
      <section
        aria-label="Detalhes, pilares e entorno"
        class="bg-canvas pt-10 pb-12 sm:pt-12 sm:pb-16 lg:pb-20"
      >
        <div class="mx-auto w-full max-w-7xl space-y-12 px-4 sm:px-6 sm:space-y-14 lg:px-8">
          <!-- Sobre & Ficha Estrutural -->
          <section id="sobre" aria-labelledby="about-heading" class="scroll-mt-28">
            <div class="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-12">
              <div class="space-y-2 lg:col-span-4">
                <h2
                  id="about-heading"
                  class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
                >
                  Sobre o empreendimento
                </h2>
                @if (item().tagline) {
                  <p class="text-[14px] font-normal text-ink-muted">
                    {{ item().tagline }}
                  </p>
                }
              </div>

              <div class="space-y-5 lg:col-span-8">
                <p
                  class="max-w-[64ch] text-[15px] font-normal leading-[1.65] text-ink sm:text-base"
                >
                  {{ item().resumo }}
                </p>

                <dl class="grid gap-4 border-t border-border-subtle pt-5 sm:grid-cols-2">
                  @if (item().estrutura) {
                    <div class="space-y-1">
                      <dt class="text-[13px] font-normal text-ink-muted">
                        Estrutura e implantação
                      </dt>
                      <dd
                        class="text-[14px] font-medium leading-[1.5] text-ink tabular-nums sm:text-[15px]"
                      >
                        {{ item().estrutura }}
                      </dd>
                    </div>
                  }

                  @if (item().projetos) {
                    <div class="space-y-1">
                      <dt class="text-[13px] font-normal text-ink-muted">Projetos assinados</dt>
                      <dd class="text-[14px] font-medium leading-[1.5] text-ink sm:text-[15px]">
                        {{ item().projetos }}
                      </dd>
                    </div>
                  }

                  @if (item().registro) {
                    <div class="space-y-1 sm:col-span-2">
                      <dt class="text-[13px] font-normal text-ink-muted">
                        Incorporação e registro
                      </dt>
                      <dd class="text-[13px] font-normal leading-[1.5] text-ink-muted tabular-nums">
                        {{ item().registro }}
                      </dd>
                    </div>
                  }
                </dl>
              </div>
            </div>
          </section>

          @if (hasPilares() || hasEntorno()) {
            <app-launch-pillars-surround [item]="item()" />
          }
        </div>
      </section>

      <!-- Faixa tonal Areia Clara (#F3EFE6): Plantas e Condições / Simulador -->
      <section
        aria-label="Plantas e simulação financeira"
        class="border-y border-border-subtle bg-surface py-12 sm:py-16 lg:py-20"
      >
        <div class="mx-auto w-full max-w-7xl space-y-12 px-4 sm:px-6 sm:space-y-16 lg:px-8">
          @defer (on immediate; hydrate on viewport; hydrate on interaction) {
            <app-launch-floor-plans [item]="item()" />
          }

          @if (hasPrice()) {
            <div id="condicoes" class="space-y-10 border-t border-border-subtle pt-12 scroll-mt-28">
              @if (item().condicoesEspeciais?.length || item().comparativoMercado?.length) {
                <app-launch-payment-conditions [item]="item()" />
              }

              @defer (on immediate; hydrate on viewport; hydrate on interaction) {
                <app-launch-simulator [item]="item()" />
              }

              @if (item().avisosLegais?.length) {
                <div
                  class="space-y-1.5 border-t border-border-subtle pt-5 text-[13px] font-normal leading-[1.55] text-ink-muted"
                >
                  @for (aviso of item().avisosLegais ?? []; track aviso) {
                    <p>{{ aviso }}</p>
                  }
                </div>
              }
            </div>
          } @else {
            <section
              id="condicoes"
              aria-labelledby="table-invite-heading"
              class="border-t border-border-subtle pt-12 scroll-mt-28"
            >
              <div class="grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-12">
                <div class="space-y-2 lg:col-span-7">
                  <h2
                    id="table-invite-heading"
                    class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
                  >
                    Tabela atualizada e condições sob consulta
                  </h2>
                  <p
                    class="max-w-[58ch] text-[15px] font-normal leading-[1.55] text-ink-muted sm:text-base"
                  >
                    Os valores do {{ item().nome }} variam conforme tipologia, andar e posição.
                    Receba a tabela vigente direto no WhatsApp, sem cadastro nem compromisso.
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-4 lg:col-span-5 lg:justify-end">
                  <a
                    [href]="specialConditionsWhatsappHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    appM3Button
                    variant="tonal"
                    class="inline-flex min-h-[44px] items-center justify-center border border-border-strong/40 bg-canvas px-6 py-2.5 text-[14px] hover:bg-elevated"
                  >
                    Solicitar tabela atualizada no WhatsApp
                  </a>
                </div>
              </div>
            </section>
          }
        </div>
      </section>

      <!-- Galeria Curada e Comparação sobre #FAF8F4 -->
      @if (hasGallery() || otherLaunches().length > 0) {
        <section
          aria-label="Galeria e outros lançamentos"
          class="bg-canvas py-12 sm:py-16 lg:py-20"
        >
          <div class="mx-auto w-full max-w-7xl space-y-14 px-4 sm:px-6 lg:space-y-16 lg:px-8">
            @if (hasGallery()) {
              <section id="galeria" aria-labelledby="gallery-heading" class="scroll-mt-28">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div class="space-y-1">
                    <h2
                      id="gallery-heading"
                      class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
                    >
                      Galeria do empreendimento
                    </h2>
                    <p class="text-[14px] font-normal text-ink-muted">
                      Destaques das áreas comuns, apartamentos e implantação.
                    </p>
                  </div>

                  <button
                    type="button"
                    appM3Button
                    variant="outline"
                    (click)="openLightbox(0)"
                    class="inline-flex min-h-[44px] w-fit shrink-0 items-center gap-2 px-4 py-1.5 text-[13px] tabular-nums sm:min-h-[40px]"
                  >
                    Ver todas as {{ galleryImages().length }} fotos
                  </button>
                </div>

                <!-- Carrossel horizontal fluido no mobile; grade curada de 6 fotos no desktop -->
                <div
                  class="terraco-no-scrollbar -mx-4 mt-6 flex snap-x snap-mandatory scroll-px-4 gap-3.5 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0"
                >
                  @for (media of featuredGalleryImages(); track media.url; let i = $index) {
                    <button
                      type="button"
                      (click)="openLightbox(i)"
                      [attr.aria-label]="'Ampliar imagem ' + (i + 1) + ': ' + media.alt"
                      class="group relative aspect-[4/3] w-[82vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-[20px] bg-surface text-left cursor-pointer transition-transform duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 md:w-auto md:max-w-none"
                    >
                      <img
                        [src]="media.url"
                        [alt]="media.alt"
                        [attr.width]="media.width ?? null"
                        [attr.height]="media.height ?? null"
                        loading="lazy"
                        decoding="async"
                        class="h-full w-full rounded-[20px] object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
                      />
                    </button>
                  }
                </div>
              </section>
            }

            @if (otherLaunches().length > 0) {
              <section
                id="outros-lancamentos"
                aria-labelledby="other-launches-heading"
                [class]="
                  hasGallery() ? 'border-t border-border-subtle pt-12 scroll-mt-28' : 'scroll-mt-28'
                "
              >
                <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div class="space-y-1">
                    <h2
                      id="other-launches-heading"
                      class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
                    >
                      Outros lançamentos em BH para comparar
                    </h2>
                    <p class="text-[14px] font-normal text-ink-muted">
                      Compare plantas, bairros e condições antes de decidir.
                    </p>
                  </div>

                  <a
                    routerLink="/lancamentos"
                    class="terraco-link-editorial inline-flex min-h-[44px] w-fit items-center gap-1.5 text-[14px] font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover sm:min-h-[40px]"
                  >
                    <span>Ver catálogo completo</span>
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

                <div class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
                  @for (other of otherLaunches(); track other.slug) {
                    <app-launch-card [launch]="other" headingLevel="h3" />
                  }
                </div>
              </section>
            }
          </div>
        </section>
      }

      <app-launch-journey [slug]="item().slug" [whatsappHref]="primaryWhatsappHref()" />

      <!-- Faixa de contraste Grafite Quente (#1C1B19) com chips em 1 toque -->
      <app-launch-whatsapp-intent-strip [item]="item()" />

      <app-next-journey
        heading="Continue sua pesquisa"
        subtitle="Explore o guia do bairro, compare outros empreendimentos ou filtre pelo seu momento."
        variant="editorial"
        [destinations]="nextDestinations()"
      />

      @defer (when lightboxOpen()) {
        <app-image-lightbox
          [images]="galleryImages()"
          [initialIndex]="lightboxIndex()"
          [isOpen]="lightboxOpen()"
          (closed)="closeLightbox()"
        />
      }
    </div>
  `,
})
export class PrimeViewLandingComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  private readonly sectionNav = viewChild<LaunchSectionNavComponent>('sectionNav');

  readonly item = input.required<Lancamento>();
  readonly itemSlug = computed(() => this.item().slug);

  readonly otherLaunches = computed<readonly LancamentoSummary[]>(() =>
    this.lancamentosService.lancamentos().filter((launch) => launch.slug !== this.item().slug),
  );

  readonly hasPrice = computed(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && price > 0;
  });

  readonly hasPilares = computed(
    () => Boolean(this.item().pilares?.length) || this.item().diferenciais.length > 0,
  );

  readonly hasEntorno = computed(() => Boolean(this.item().entorno?.length));

  readonly hasPlantas = computed(() => Boolean(this.item().plantas?.length));

  readonly galleryImages = computed<readonly LaunchMediaItem[]>(() => this.item().galeria ?? []);

  readonly featuredGalleryImages = computed<readonly LaunchMediaItem[]>(() =>
    this.galleryImages().slice(0, 6),
  );

  readonly heroSecondaryImages = computed<readonly LaunchMediaItem[]>(() => {
    const coverUrl = this.item().imagem;
    return this.galleryImages()
      .filter((media) => media.url !== coverUrl)
      .slice(0, 2);
  });

  readonly hasGallery = computed(() => this.galleryImages().length > 0);

  readonly bairroGuideSlug = computed<string | null>(() => {
    const currentBairro = this.item().bairro;
    const match = this.bairrosService
      .bairros()
      .find((guide: BairroSummary) => guide.matchBairros.includes(currentBairro));
    return match?.slug ?? null;
  });

  readonly nextDestinations = computed<readonly JourneyDestination[]>(() => {
    const current = this.item();
    const guideSlug = this.bairroGuideSlug();
    const list: JourneyDestination[] = [];

    if (guideSlug) {
      list.push({
        title: `Guia do bairro ${current.bairro}`,
        description: `Mobilidade, serviços e perguntas frequentes sobre morar no ${current.bairro}.`,
        actionLabel: `Conhecer ${current.bairro}`,
        route: ['/bairros', guideSlug],
      });
    }

    list.push(
      {
        title: 'Todos os lançamentos em BH',
        description:
          'Filtre por bairro, tipologia e salve seus preferidos para comparar lado a lado.',
        actionLabel: 'Abrir catálogo',
        route: '/lancamentos',
      },
      {
        title: 'Descobrir pelo seu momento',
        description:
          'Combine objetivo, tamanho e região sem cadastro para encontrar o imóvel ideal.',
        actionLabel: 'Usar descoberta guiada',
        route: '/',
        fragment: 'descoberta-guiada',
      },
    );

    return list;
  });

  readonly lightboxOpen = linkedSignal({
    source: this.itemSlug,
    computation: () => false,
  });
  readonly lightboxIndex = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });

  readonly primaryWhatsappHref = computed(() => {
    const currentItem = this.item();
    return this.utmService.buildWhatsAppUrl(
      currentItem.whatsappMensagem ||
        `Oi! Gostaria de receber mais informações sobre o ${currentItem.nome} (${currentItem.bairro}).`,
    );
  });

  readonly specialConditionsWhatsappHref = computed(() => {
    const currentItem = this.item();
    return this.utmService.buildWhatsAppUrl(
      `Oi! Quero receber a tabela atualizada e condições de pagamento do ${currentItem.nome} (${currentItem.bairro}).`,
    );
  });

  openLightbox(index: number): void {
    if (!this.hasGallery()) return;
    this.lightboxIndex.set(index);
    this.lightboxOpen.set(true);
  }

  openLightboxForMedia(media: LaunchMediaItem): void {
    const idx = this.galleryImages().findIndex((item) => item.url === media.url);
    this.openLightbox(idx >= 0 ? idx : 0);
  }

  closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  scrollToSection(event: MouseEvent, sectionId: string): void {
    this.sectionNav()?.scrollToSection(event, sectionId);
  }
}
