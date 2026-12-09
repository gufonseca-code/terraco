import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatCurrencyBRL, type Lancamento, type LaunchMediaItem } from '../../core';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { FavoriteButtonComponent } from './favorite-button.component';

interface HeroMetricItem {
  readonly label: string;
  readonly value: string;
  readonly highlight?: boolean;
  readonly tabular?: boolean;
}

@Component({
  selector: 'app-launch-hero-header',
  imports: [
    NgOptimizedImage,
    RouterLink,
    M3ButtonDirective,
    ImageLoadedDirective,
    ViewTransitionDirective,
    FavoriteButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      aria-labelledby="launch-heading"
      class="bg-canvas pt-3 pb-6 sm:pt-7 sm:pb-10 lg:pt-10 lg:pb-12"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          class="terraco-reveal mb-2.5 flex flex-wrap items-center justify-between gap-3 sm:mb-5"
        >
          <nav aria-label="Navegação estrutural">
            <ol class="flex flex-wrap items-center gap-2 text-[13px] font-normal text-ink-muted">
              <li>
                <a
                  routerLink="/"
                  class="transition-colors duration-150 motion-reduce:transition-none hover:text-ink"
                >
                  Início
                </a>
              </li>
              <li aria-hidden="true" class="text-ink-muted/60">/</li>
              <li>
                <a
                  routerLink="/lancamentos"
                  class="transition-colors duration-150 motion-reduce:transition-none hover:text-ink"
                >
                  Lançamentos
                </a>
              </li>
              <li aria-hidden="true" class="text-ink-muted/60">/</li>
              <li aria-current="page" class="text-ink">
                {{ item().nome }}
              </li>
            </ol>
          </nav>

          @if (item().construtora) {
            <p class="hidden text-[13px] font-normal text-ink-muted sm:block">
              {{ item().construtora }}
            </p>
          }
        </div>

        <div
          class="terraco-reveal-delay grid gap-3.5 sm:gap-7 lg:grid-cols-12 lg:items-center lg:gap-10 xl:gap-12"
        >
          <!-- Mosaico fotográfico protagonista -->
          <div class="lg:col-span-7">
            <div class="grid gap-3 lg:grid-cols-12">
              <div
                [class.terraco-skeleton]="!heroImg.loaded()"
                [class]="
                  heroSecondaryImages().length > 0
                    ? 'group relative aspect-[2/1] w-full min-w-0 overflow-hidden rounded-[20px] bg-surface sm:aspect-[16/10] lg:col-span-9 lg:rounded-[24px]'
                    : 'group relative aspect-[2/1] w-full min-w-0 overflow-hidden rounded-[20px] bg-surface sm:aspect-[16/10] lg:col-span-12 lg:rounded-[24px]'
                "
              >
                <img
                  #heroImg="appImageLoaded"
                  appImageLoaded
                  [appImageLoadedKey]="item().slug"
                  data-testid="launch-hero-image"
                  [ngSrc]="item().imagem"
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  [alt]="item().imagemAlt"
                  fill
                  priority
                  appViewTransition="launch-image"
                  [vtSlug]="item().slug"
                  [vtActive]="true"
                  class="relative z-[1] h-full w-full rounded-[20px] object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100 lg:rounded-[24px]"
                />

                @if (galleryCount() > 0) {
                  <button
                    type="button"
                    (click)="openGallery.emit(0)"
                    [attr.aria-label]="'Abrir galeria de imagens de ' + item().nome"
                    class="absolute inset-0 z-[2] cursor-zoom-in focus-visible:outline-offset-[-2px]"
                  ></button>

                  <button
                    type="button"
                    appM3Button
                    variant="tonal"
                    (click)="openGallery.emit(0)"
                    class="absolute right-3 bottom-3 z-10 inline-flex min-h-[44px] items-center gap-1.5 border border-border-subtle bg-elevated/95 px-3.5 py-1 text-[13px] text-ink shadow-chip backdrop-blur-xs hover:border-border-strong hover:bg-elevated sm:min-h-[38px]"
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
                      <rect x="3" y="3" width="18" height="18" rx="3" />
                      <circle cx="9" cy="9" r="1.5" />
                      <path d="m21 15-4.5-4.5L7 20" />
                    </svg>
                    <span class="tabular-nums"> {{ galleryCount() }} fotos </span>
                  </button>
                }

                <div class="absolute top-3 right-3 z-10">
                  <app-favorite-button [slug]="item().slug" [nome]="item().nome" />
                </div>
              </div>

              @if (heroSecondaryImages().length > 0) {
                <div class="hidden lg:col-span-3 lg:flex lg:flex-col lg:gap-3">
                  @for (preview of heroSecondaryImages(); track preview.url) {
                    <button
                      type="button"
                      (click)="openMedia.emit(preview)"
                      [attr.aria-label]="'Ampliar foto: ' + preview.alt"
                      class="group relative flex-1 overflow-hidden rounded-[18px] bg-surface cursor-pointer transition-transform duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
                    >
                      <picture class="block h-full w-full">
                        <source media="(min-width: 1024px)" [attr.srcset]="preview.url" />
                        <img
                          src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                          [alt]="preview.alt"
                          [attr.width]="preview.width ?? null"
                          [attr.height]="preview.height ?? null"
                          loading="lazy"
                          fetchpriority="low"
                          decoding="async"
                          class="h-full w-full rounded-[18px] object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                        />
                      </picture>
                    </button>
                  }
                </div>
              }
            </div>
          </div>

          <!-- Painel editorial e CTA único em Terracota -->
          <div class="flex min-w-0 flex-col gap-2.5 sm:gap-4 lg:col-span-5">
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-[13px] font-normal text-ink-muted sm:text-[14px]">
                  @if (bairroGuideSlug(); as guideSlug) {
                    <a
                      [routerLink]="['/bairros', guideSlug]"
                      class="text-ink transition-colors duration-200 ease-[var(--ease-expressive-return)] hover:text-brand focus-visible:text-brand motion-reduce:transition-none"
                      >{{ item().bairro }}</a
                    >
                  } @else {
                    <span>{{ item().bairro }}</span>
                  }
                  <span>, {{ item().cidade }} - {{ item().uf }}</span>
                </p>
                @if (item().badge) {
                  <span
                    class="inline-flex items-center rounded-pill bg-[#E5F2EC] px-2.5 py-0.5 text-[12px] font-medium leading-[1.3] text-[#1F6F50]"
                  >
                    {{ item().badge }}
                  </span>
                }
              </div>

              <h1
                id="launch-heading"
                appViewTransition="launch-title"
                [vtSlug]="item().slug"
                [vtActive]="true"
                class="font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-medium not-italic leading-[1.08] tracking-[-0.025em] text-ink"
              >
                {{ item().nome }}
              </h1>

              <p class="text-[13px] font-normal text-ink-muted sm:text-[14px]">
                {{ item().endereco }}
              </p>
            </div>

            <!-- Ficha técnica dinâmica (somente campos disponíveis) -->
            <dl
              class="grid grid-cols-2 gap-x-3 gap-y-1.5 border-y border-border-subtle py-2 sm:gap-x-5 sm:gap-y-3 sm:py-3.5"
            >
              @for (metric of heroMetrics(); track metric.label) {
                <div class="sm:space-y-0.5">
                  <dt class="text-[11px] font-normal leading-[1.2] text-ink-muted sm:text-[13px]">
                    {{ metric.label }}
                  </dt>
                  <dd
                    [class]="
                      metric.highlight
                        ? 'text-[12px] font-medium leading-[1.25] text-brand sm:text-[14px] sm:leading-[1.3]'
                        : 'text-[12px] font-medium leading-[1.25] text-ink sm:text-[14px] sm:leading-[1.3]'
                    "
                    [class.tabular-nums]="metric.tabular"
                  >
                    {{ metric.value }}
                  </dd>
                </div>
              }
            </dl>

            <div class="space-y-2.5">
              <a
                href="#plantas"
                (click)="navigateToSection.emit({ event: $event, sectionId: 'plantas' })"
                appM3Button
                variant="primary"
                class="flex min-h-[46px] w-full items-center justify-center px-6 py-2.5 text-[14px] leading-[1.35] sm:min-h-[48px]"
              >
                Ver plantas e condições
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LaunchHeroHeaderComponent {
  readonly item = input.required<Lancamento>();
  readonly bairroGuideSlug = input<string | null>(null);
  readonly galleryCount = input<number>(0);
  readonly heroSecondaryImages = input<readonly LaunchMediaItem[]>([]);

  readonly openGallery = output<number>();
  readonly openMedia = output<LaunchMediaItem>();
  readonly navigateToSection = output<{ event: MouseEvent; sectionId: string }>();

  readonly formattedPrice = computed<string | null>(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && price > 0 ? formatCurrencyBRL(price) : null;
  });

  readonly heroMetrics = computed<readonly HeroMetricItem[]>(() => {
    const current = this.item();
    const metrics: HeroMetricItem[] = [];
    const tablePlaceholder = 'Conforme tabela da construtora';

    const rawQuartos = current.quartos.trim();
    if (rawQuartos) {
      metrics.push({
        label: 'Dormitórios',
        value:
          rawQuartos === '1 e 2 quartos com suíte'
            ? '1 e 2 quartos · suíte nos de 2 quartos'
            : rawQuartos,
      });
    }
    if (current.metragem.trim()) {
      metrics.push({
        label: 'Metragem',
        value: current.metragem,
        tabular: true,
      });
    }
    const price = this.formattedPrice();
    if (price) {
      metrics.push({
        label: 'A partir de',
        value: price,
        highlight: true,
        tabular: true,
      });
    }
    if (current.precoMetroQuadrado?.trim()) {
      metrics.push({
        label: 'Valor por m²',
        value: current.precoMetroQuadrado,
        tabular: true,
      });
    }
    if (typeof current.entradaMinima === 'number' && current.entradaMinima > 0) {
      const fluxo = current.fluxoDireto;
      metrics.push({
        label: fluxo
          ? `Sinal (${fluxo.sinalPercentual}% em ${fluxo.sinalParcelas}×)`
          : 'Entrada inicial',
        value: formatCurrencyBRL(current.entradaMinima),
        tabular: true,
      });
    }

    const entrega = current.entrega?.trim();
    const prazos = current.fluxoDireto?.prazosMeses;
    if (entrega) {
      metrics.push({
        label: 'Entrega',
        value: entrega,
        tabular: true,
      });
    } else if (prazos && prazos.length > 0) {
      metrics.push({
        label: 'Entrega',
        value: `Chaves no mês ${prazos.join(' ou ')}`,
        tabular: true,
      });
    }

    if (current.vagas.trim()) {
      metrics.push({ label: 'Vagas', value: current.vagas, tabular: true });
    }

    metrics.push(
      { label: 'Condomínio', value: tablePlaceholder },
      { label: 'ITBI', value: tablePlaceholder },
      { label: 'Cartório', value: tablePlaceholder },
    );

    if (!price && current.tipologias.trim() && metrics.length < 4) {
      metrics.push({ label: 'Tipologias', value: current.tipologias });
    }

    return metrics;
  });
}
