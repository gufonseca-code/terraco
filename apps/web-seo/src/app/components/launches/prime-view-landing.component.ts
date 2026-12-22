import { DOCUMENT, NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AnchorNavigationService,
  BairrosService,
  LancamentosService,
  UtmService,
  buildExpiredTableWhatsAppMessage,
  buildLaunchShareUrl,
  findBairroGuide,
  formatCurrencyBRL,
  resolveExpiredTableInfo,
  type ExpiredTableInfo,
  type Lancamento,
  type LancamentoListSummary,
  type LaunchEntornoItem,
  type LaunchMediaItem,
  type LaunchPilarGroup,
} from '../../core';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { type JourneyDestination, NextJourneyComponent } from '../shared/next-journey.component';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { WhatsAppHandoffComponent } from '../shared/whatsapp-handoff.component';
import { ExpiredTableNoticeComponent } from './expired-table-notice.component';
import { FavoriteButtonComponent } from './favorite-button.component';
import { ImageLightboxComponent } from './image-lightbox.component';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';
import { LaunchJourneyComponent } from './launch-journey.component';
import { ShareButtonComponent } from './share-button.component';

export type LaunchIntentKey =
  'tabela_condicoes' | 'agendar_visita' | 'duvida_plantas' | 'conhecer_bairro';

interface LaunchIntentOption {
  readonly key: LaunchIntentKey;
  readonly label: string;
  readonly buildMessage: (item: Lancamento) => string;
}

interface HeroMetricItem {
  readonly label: string;
  readonly value: string;
  readonly highlight?: boolean;
  readonly muted?: boolean;
  readonly tabular?: boolean;
  readonly note?: string;
}

interface HeroRentabilitySummary {
  readonly yieldLabel: string;
  readonly baseLabel: string;
  readonly baseMonthly: string;
  readonly parkingLabel?: string;
  readonly parkingMonthly?: string;
  readonly referencePrice: string;
  readonly disclaimer: string;
}

const YIELD_PCT_FORMATTER = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const LAUNCH_INTENT_OPTIONS: readonly LaunchIntentOption[] = [
  {
    key: 'tabela_condicoes',
    label: 'Tabela e disponibilidade',
    buildMessage: (item) =>
      `Oi! Quero receber a tabela atualizada e as condições do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'agendar_visita',
    label: 'Agendar visita',
    buildMessage: (item) =>
      `Oi! Quero agendar uma visita para conhecer o ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'duvida_plantas',
    label: 'Dúvida sobre plantas',
    buildMessage: (item) =>
      `Oi! Tenho uma dúvida sobre as plantas e disponibilidades do ${item.nome} (${item.bairro}).`,
  },
  {
    key: 'conhecer_bairro',
    label: 'Conhecer o bairro',
    buildMessage: (item) =>
      `Oi! Gostaria de saber mais sobre a localização e o entorno do ${item.nome} no bairro ${item.bairro}.`,
  },
];

const TRACKED_SECTION_IDS = [
  'sobre',
  'pilares',
  'entorno',
  'plantas',
  'galeria',
  'outros-lancamentos',
] as const;

const SCROLL_OFFSET_BREATHING_ROOM_PX = 16;
const DEFAULT_STICKY_SCROLL_OFFSET_PX = 144;
const SCROLL_ALIGN_TOLERANCE_PX = 4;
const SCROLL_SETTLE_QUIET_MS = 120;
const SCROLL_SETTLE_MAX_WAIT_MS = 1400;

@Component({
  selector: 'app-prime-view-landing',
  imports: [
    NgOptimizedImage,
    RouterLink,
    M3ButtonDirective,
    M3ChipDirective,
    ImageLoadedDirective,
    ViewTransitionDirective,
    WhatsAppHandoffComponent,
    ExpiredTableNoticeComponent,
    FavoriteButtonComponent,
    ImageLightboxComponent,
    LaunchCardComponent,
    LaunchFloorPlansComponent,
    LaunchJourneyComponent,
    NextJourneyComponent,
    ShareButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .terraco-no-scrollbar {
        -ms-overflow-style: none;
        scrollbar-width: none;
      }
      .terraco-no-scrollbar::-webkit-scrollbar {
        display: none;
      }
    `,
  ],
  template: `
    <div #landingRoot class="flex flex-1 flex-col bg-canvas">
      <!-- Primeira dobra limpa e protagonista sobre #FAF8F4 -->
      <section
        aria-labelledby="launch-heading"
        class="bg-canvas pt-2 pb-6 sm:pt-7 sm:pb-10 lg:pt-10 lg:pb-12"
      >
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            class="terraco-reveal mb-1.5 flex flex-wrap items-center justify-between gap-3 sm:mb-5"
          >
            <nav aria-label="Navegação estrutural">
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
              <p class="hidden text-ui-meta font-normal text-ink-muted sm:block">
                {{ item().construtora }}
              </p>
            }
          </div>

          <div
            [class]="
              heroRentability()
                ? 'terraco-reveal-delay grid gap-2 sm:gap-7 lg:grid-cols-12 lg:items-start lg:gap-10 xl:gap-12'
                : 'terraco-reveal-delay grid gap-2.5 sm:gap-7 lg:grid-cols-12 lg:items-center lg:gap-10 xl:gap-12'
            "
          >
            <!-- Mosaico fotográfico protagonista -->
            <div class="lg:col-span-7">
              @if (heroRentability()) {
                <div class="relative lg:hidden">
                  <div
                    class="terraco-no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto"
                    data-testid="hero-mobile-gallery"
                  >
                    <div
                      [class.terraco-skeleton]="!heroMobileImg.loaded()"
                      class="relative h-[142px] w-[84%] shrink-0 snap-start overflow-hidden rounded-card bg-surface sm:h-auto sm:aspect-[4/3]"
                    >
                      <button
                        type="button"
                        (click)="openLightbox(0)"
                        [attr.aria-label]="'Abrir galeria de imagens de ' + item().nome"
                        class="block h-full w-full cursor-zoom-in rounded-card focus-visible:outline-offset-[-2px]"
                      >
                        <img
                          #heroMobileImg="appImageLoaded"
                          appImageLoaded
                          [appImageLoadedKey]="item().slug + '-mobile'"
                          [src]="item().imagem"
                          [attr.width]="item().imagemWidth ?? null"
                          [attr.height]="item().imagemHeight ?? null"
                          [alt]="item().imagemAlt"
                          fetchpriority="high"
                          class="h-full w-full rounded-card object-cover object-center"
                        />
                      </button>
                    </div>

                    @for (preview of heroSecondaryImages(); track preview.url) {
                      <div
                        class="relative h-[142px] w-[84%] shrink-0 snap-start overflow-hidden rounded-card bg-surface sm:h-auto sm:aspect-[4/3]"
                      >
                        <button
                          type="button"
                          (click)="openLightboxForMedia(preview)"
                          [attr.aria-label]="'Ampliar foto: ' + preview.alt"
                          class="block h-full w-full cursor-zoom-in rounded-card focus-visible:outline-offset-[-2px]"
                        >
                          <img
                            [src]="preview.url"
                            [alt]="preview.alt"
                            [attr.width]="preview.width ?? null"
                            [attr.height]="preview.height ?? null"
                            decoding="async"
                            class="h-full w-full rounded-card object-cover object-center"
                          />
                        </button>
                      </div>
                    }
                  </div>

                  <div class="absolute top-3 right-3 z-10 flex items-center gap-2">
                    <app-share-button
                      data-testid="hero-mobile-share"
                      [title]="item().nome"
                      [url]="launchShareUrl()"
                      [text]="item().nome + ' em ' + item().bairro + ', ' + item().cidade"
                    />
                    <app-favorite-button [slug]="item().slug" [nome]="item().nome" />
                  </div>

                  @if (hasGallery()) {
                    <button
                      type="button"
                      (click)="openLightbox(0)"
                      [attr.aria-label]="
                        'Ver todas as ' + galleryImages().length + ' fotos de ' + item().nome
                      "
                      class="terraco-m3-tonal-btn absolute right-3 bottom-3 z-10 inline-flex min-h-[40px] items-center gap-1.5 border border-border-subtle bg-elevated/95 px-3.5 py-1 text-ui-meta font-medium text-ink shadow-chip backdrop-blur-xs hover:border-border-strong hover:bg-elevated"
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
                      <span class="tabular-nums">{{ galleryImages().length }} fotos</span>
                    </button>
                  }
                </div>
              }

              <div
                [class]="
                  heroRentability()
                    ? 'hidden lg:grid lg:grid-cols-12 lg:gap-3'
                    : 'grid gap-3 lg:grid-cols-12'
                "
              >
                <div
                  [class.terraco-skeleton]="!heroImg.loaded()"
                  [class]="
                    heroSecondaryImages().length > 0
                      ? heroRentability()
                        ? 'group relative aspect-[4/3] w-full min-w-0 overflow-hidden rounded-card bg-surface lg:col-span-8 lg:aspect-auto lg:h-full lg:min-h-[380px] lg:rounded-lg'
                        : 'group relative aspect-[2/1] w-full min-w-0 overflow-hidden rounded-card bg-surface sm:aspect-[16/10] lg:col-span-9 lg:rounded-lg'
                      : 'group relative aspect-[2/1] w-full min-w-0 overflow-hidden rounded-card bg-surface sm:aspect-[16/10] lg:col-span-12 lg:rounded-lg'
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
                    class="relative z-[1] h-full w-full rounded-card object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100 lg:rounded-lg"
                  />

                  @if (hasGallery()) {
                    <button
                      type="button"
                      (click)="openLightbox(0)"
                      [attr.aria-label]="heroGalleryAriaLabel()"
                      class="group/hero-cta absolute inset-0 z-[2] cursor-zoom-in rounded-card focus-visible:outline-offset-[-2px] lg:rounded-lg"
                    >
                      <span
                        aria-hidden="true"
                        class="terraco-m3-tonal-btn absolute right-3 bottom-3 inline-flex min-h-[44px] items-center gap-1.5 border border-border-subtle bg-elevated/95 px-3.5 py-1 text-ui-meta font-medium text-ink shadow-chip backdrop-blur-xs group-hover/hero-cta:border-border-strong group-hover/hero-cta:bg-elevated sm:min-h-[38px]"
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
                        <span class="tabular-nums">{{ heroGalleryCountLabel() }}</span>
                      </span>
                    </button>
                  }

                  <div class="absolute top-3 right-3 z-10 flex items-center gap-2">
                    <app-share-button
                      data-testid="hero-desktop-share"
                      [title]="item().nome"
                      [url]="launchShareUrl()"
                      [text]="item().nome + ' em ' + item().bairro + ', ' + item().cidade"
                    />
                    <app-favorite-button [slug]="item().slug" [nome]="item().nome" />
                  </div>
                </div>

                @if (heroSecondaryImages().length > 0) {
                  <div
                    [class]="
                      heroRentability()
                        ? 'hidden lg:col-span-4 lg:flex lg:flex-col lg:gap-3'
                        : 'hidden lg:col-span-3 lg:flex lg:flex-col lg:gap-3'
                    "
                  >
                    @for (preview of heroSecondaryImages(); track preview.url) {
                      <button
                        type="button"
                        (click)="openLightboxForMedia(preview)"
                        [attr.aria-label]="'Ampliar foto: ' + preview.alt"
                        [class]="
                          heroRentability()
                            ? 'group relative aspect-[4/3] w-full flex-1 overflow-hidden rounded-surface bg-surface cursor-pointer transition-transform duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100'
                            : 'group relative flex-1 overflow-hidden rounded-surface bg-surface cursor-pointer transition-transform duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100'
                        "
                      >
                        <img
                          [src]="preview.url"
                          [alt]="preview.alt"
                          [attr.width]="preview.width ?? null"
                          [attr.height]="preview.height ?? null"
                          decoding="async"
                          class="h-full w-full rounded-surface object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                        />
                      </button>
                    }
                  </div>
                }
              </div>
            </div>

            <!-- Painel editorial e CTA único em Terracota -->
            <div
              [class]="
                heroRentability()
                  ? 'flex min-w-0 flex-col gap-2 sm:gap-4 lg:col-span-5'
                  : 'flex min-w-0 flex-col gap-2.5 sm:gap-4 lg:col-span-5'
              "
            >
              <div [class]="heroRentability() ? 'space-y-0.5 sm:space-y-1.5' : 'space-y-1.5'">
                <div
                  [class]="
                    heroRentability()
                      ? 'flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:gap-2'
                      : 'flex flex-wrap items-center gap-2'
                  "
                >
                  <p class="text-ui-caption font-normal text-ink-muted sm:text-ui-label">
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
                      class="inline-flex items-center rounded-pill bg-leaf-soft px-2 py-0.5 text-ui-xs font-medium leading-title text-brand sm:px-2.5 sm:text-ui-caption sm:leading-ui"
                    >
                      {{ item().badge }}
                    </span>
                  }
                  @if (item().secondaryBadge) {
                    <span
                      class="inline-flex items-center rounded-pill border border-border-subtle bg-surface px-2 py-0.5 text-ui-xs font-medium leading-title text-ink sm:px-2.5 sm:text-ui-caption sm:leading-ui"
                    >
                      {{ item().secondaryBadge }}
                    </span>
                  }
                </div>

                <h1
                  id="launch-heading"
                  appViewTransition="launch-title"
                  [vtSlug]="item().slug"
                  [vtActive]="true"
                  [class]="
                    heroRentability()
                      ? 'font-display text-[clamp(1.5rem,3.4vw,2.625rem)] font-medium not-italic leading-display tracking-display-lg text-ink sm:leading-display'
                      : 'font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-medium not-italic leading-display tracking-display-lg text-ink'
                  "
                >
                  {{ item().nome }}
                </h1>

                <p
                  class="text-ui-caption font-normal leading-compact text-ink-muted sm:text-ui-label"
                >
                  {{ item().endereco }}
                </p>
              </div>

              <!-- Ficha técnica dinâmica (somente campos disponíveis) -->
              <dl
                class="grid grid-cols-2 gap-x-3 gap-y-1 border-y border-border-subtle py-1.5 sm:gap-x-5 sm:gap-y-3 sm:py-3.5"
              >
                @for (metric of heroMetrics(); track metric.label) {
                  <div class="sm:space-y-0.5">
                    <dt class="text-ui-xs font-normal leading-title text-ink-muted sm:text-ui-meta">
                      {{ metric.label }}
                    </dt>
                    <dd
                      [class]="
                        metric.highlight
                          ? 'text-ui-caption font-medium leading-compact text-brand sm:text-ui-label sm:leading-ui'
                          : metric.muted
                            ? 'text-ui-caption font-semibold leading-compact text-ink-secondary sm:text-ui-label sm:leading-ui'
                            : 'text-ui-caption font-medium leading-compact text-ink sm:text-ui-label sm:leading-ui'
                      "
                      [class.tabular-nums]="metric.tabular"
                    >
                      {{ metric.value }}
                    </dd>
                    @if (metric.note) {
                      <dd
                        class="mt-0.5 text-ui-2xs font-normal leading-title text-ink-muted sm:text-ui-xs sm:leading-compact"
                      >
                        {{ metric.note }}
                      </dd>
                    }
                  </div>
                }
              </dl>

              @if (heroRentability(); as rentability) {
                <div
                  class="flex flex-col gap-1.5 rounded-morph-active bg-surface p-2.5 sm:gap-2.5 sm:rounded-md sm:p-4"
                  aria-labelledby="yield-heading"
                  data-testid="hero-rentability-card"
                >
                  <div class="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                    <h2
                      id="yield-heading"
                      class="text-ui-meta font-medium leading-ui text-ink sm:text-ui-label"
                    >
                      Rentabilidade estimada
                    </h2>
                    <span
                      class="inline-flex items-center rounded-pill border border-brand/20 bg-success-bg px-2 py-0.5 text-ui-xs font-medium leading-title text-brand tabular-nums sm:px-2.5 sm:text-ui-caption sm:leading-ui"
                    >
                      {{ rentability.yieldLabel }}
                    </span>
                  </div>

                  <dl
                    class="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border-subtle pt-1.5 sm:gap-x-4 sm:gap-y-2 sm:pt-2.5"
                  >
                    <div class="flex flex-col gap-0.5">
                      <dt
                        class="text-ui-xs font-normal leading-title text-ink-muted sm:text-ui-caption sm:leading-label"
                      >
                        {{ rentability.baseLabel }}
                      </dt>
                      <dd
                        class="text-ui-caption font-medium leading-title text-ink tabular-nums sm:text-ui-label sm:leading-label"
                      >
                        {{ rentability.baseMonthly }}
                      </dd>
                    </div>

                    @if (rentability.parkingMonthly && rentability.parkingLabel) {
                      <div class="flex flex-col gap-0.5">
                        <dt
                          class="text-ui-xs font-normal leading-title text-ink-muted sm:text-ui-caption sm:leading-label"
                        >
                          {{ rentability.parkingLabel }}
                        </dt>
                        <dd
                          class="text-ui-caption font-medium leading-title text-ink tabular-nums sm:text-ui-label sm:leading-label"
                        >
                          {{ rentability.parkingMonthly }}
                        </dd>
                      </div>
                    }
                  </dl>

                  <div class="flex flex-col gap-0.5 border-t border-border-subtle pt-1.5 sm:pt-2">
                    <p
                      class="text-ui-2xs font-normal leading-title text-ink-muted tabular-nums sm:text-ui-caption sm:leading-meta"
                    >
                      Sobre o valor a partir de {{ rentability.referencePrice }}, bruto
                    </p>
                    <p
                      class="text-ui-2xs font-normal leading-title text-ink-muted text-pretty sm:text-ui-caption sm:leading-meta"
                    >
                      {{ rentability.disclaimer }}
                    </p>
                  </div>
                </div>
              }

              @if (expiredTableInfo(); as expired) {
                <app-expired-table-notice
                  [expired]="expired"
                  [whatsappHref]="whatsappUpdatedTableHref()"
                  variant="compact"
                  messageSuffix="Valores de referência anterior."
                  bannerTestId="hero-expired-table-notice"
                  linkTestId="hero-expired-table-whatsapp"
                />
              }

              <app-whatsapp-handoff
                [message]="primaryWhatsappMessage()"
                ctaLabel="Receber plantas e condições no WhatsApp"
                tone="light"
                layout="compact-below"
                buttonVariant="primary"
                ctaTestId="hero-whatsapp-cta"
                previewTestId="hero-whatsapp-preview"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- M3E Pill Bar em fluxo no mobile e sticky a partir de md -->
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 md:sticky md:top-[76px] md:z-20 lg:px-8">
        <nav
          #sectionNav
          aria-label="Seções do empreendimento"
          class="terraco-reflow-bar justify-center gap-1.5 rounded-2xl border border-border-subtle bg-elevated/95 p-2 shadow-chip backdrop-blur-md md:w-fit md:max-w-full md:justify-start md:rounded-pill md:p-1.5"
        >
          <a
            #sectionNavLink
            data-section-id="sobre"
            href="#sobre"
            appM3Chip
            tone="nav"
            [active]="activeSection() === 'sobre'"
            (click)="scrollToSection($event, 'sobre')"
            [attr.aria-current]="activeSection() === 'sobre' ? 'true' : null"
            class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
          >
            Sobre
          </a>
          @if (pilaresList().length > 0) {
            <a
              #sectionNavLink
              data-section-id="pilares"
              href="#pilares"
              appM3Chip
              tone="nav"
              [active]="activeSection() === 'pilares'"
              (click)="scrollToSection($event, 'pilares')"
              [attr.aria-current]="activeSection() === 'pilares' ? 'true' : null"
              class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
            >
              Estrutura &amp; Lazer
            </a>
          }
          @if (entornoItems().length > 0) {
            <a
              #sectionNavLink
              data-section-id="entorno"
              href="#entorno"
              appM3Chip
              tone="nav"
              [active]="activeSection() === 'entorno'"
              (click)="scrollToSection($event, 'entorno')"
              [attr.aria-current]="activeSection() === 'entorno' ? 'true' : null"
              class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
            >
              Entorno
            </a>
          }
          @if (item().plantas?.length) {
            <a
              #sectionNavLink
              data-section-id="plantas"
              href="#plantas"
              appM3Chip
              tone="nav"
              [active]="activeSection() === 'plantas'"
              (click)="scrollToSection($event, 'plantas')"
              [attr.aria-current]="activeSection() === 'plantas' ? 'true' : null"
              class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
            >
              Plantas
            </a>
          }
          @if (hasGallery()) {
            <a
              #sectionNavLink
              data-section-id="galeria"
              href="#galeria"
              appM3Chip
              tone="nav"
              [active]="activeSection() === 'galeria'"
              (click)="scrollToSection($event, 'galeria')"
              [attr.aria-current]="activeSection() === 'galeria' ? 'true' : null"
              class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
            >
              Galeria
            </a>
          }
          @if (otherLaunches().length > 0) {
            <a
              #sectionNavLink
              data-section-id="outros-lancamentos"
              href="#outros-lancamentos"
              appM3Chip
              tone="nav"
              [active]="activeSection() === 'outros-lancamentos'"
              (click)="scrollToSection($event, 'outros-lancamentos')"
              [attr.aria-current]="activeSection() === 'outros-lancamentos' ? 'true' : null"
              class="terraco-wrap-text inline-flex min-h-[44px] items-center px-3.5 py-1 text-center text-ui-meta sm:min-h-[38px]"
            >
              Comparar em BH
            </a>
          }
          <span aria-hidden="true" class="mx-0.5 hidden h-5 w-px bg-border-subtle sm:block"></span>
          <app-share-button
            data-testid="sticky-bar-share"
            variant="chip"
            [title]="item().nome"
            [url]="launchShareUrl()"
            [text]="item().nome + ' em ' + item().bairro + ', ' + item().cidade"
          />
        </nav>
      </div>

      <!-- Sobre, Pilares (Abas/Chips M3E) e Entorno sobre #FAF8F4 -->
      <section
        aria-label="Detalhes, pilares e entorno"
        class="bg-canvas pt-10 pb-12 sm:pt-12 sm:pb-16 lg:pb-20"
      >
        <div class="mx-auto w-full max-w-7xl space-y-12 px-4 sm:px-6 sm:space-y-14 lg:px-8">
          <!-- Sobre & Ficha Estrutural -->
          <section id="sobre" aria-labelledby="about-heading" class="scroll-mt-36">
            <div class="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-12">
              <div class="space-y-2 lg:col-span-4">
                <h2
                  id="about-heading"
                  class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                >
                  Sobre o empreendimento
                </h2>
                @if (item().tagline) {
                  <p class="text-ui-label font-normal text-ink-muted">
                    {{ item().tagline }}
                  </p>
                }
              </div>

              <div class="space-y-5 lg:col-span-8">
                <p
                  class="max-w-[64ch] text-body-sm font-normal leading-editorial text-ink sm:text-base"
                >
                  {{ item().resumo }}
                </p>

                <dl class="grid gap-4 border-t border-border-subtle pt-5 sm:grid-cols-2">
                  @if (item().estrutura) {
                    <div class="space-y-1">
                      <dt class="text-ui-meta font-normal text-ink-muted">
                        Estrutura e implantação
                      </dt>
                      <dd
                        class="text-ui-label font-medium leading-prose text-ink tabular-nums sm:text-body-sm"
                      >
                        {{ item().estrutura }}
                      </dd>
                    </div>
                  }

                  @if (item().disponibilidade; as disp) {
                    <div class="space-y-1">
                      <dt class="text-ui-meta font-normal text-ink-muted">Disponibilidade</dt>
                      <dd
                        class="text-ui-label font-medium leading-prose text-ink tabular-nums sm:text-body-sm"
                      >
                        {{ disp.disponiveis }} de {{ disp.total }} unidades disponíveis
                        @if (
                          disp.vendidas !== undefined ||
                          disp.reservadas !== undefined ||
                          disp.permuta !== undefined
                        ) {
                          <span class="block text-ui-meta font-normal text-ink-muted">
                            @if (disp.vendidas !== undefined) {
                              {{ disp.vendidas }} vendidas
                            }
                            @if (disp.reservadas !== undefined) {
                              · {{ disp.reservadas }} reservadas
                            }
                            @if (disp.permuta !== undefined) {
                              · {{ disp.permuta }} permuta
                            }
                          </span>
                        }
                      </dd>
                    </div>
                  }

                  @if (item().projetos) {
                    <div class="space-y-1">
                      <dt class="text-ui-meta font-normal text-ink-muted">Projetos assinados</dt>
                      <dd class="text-ui-label font-medium leading-prose text-ink sm:text-body-sm">
                        {{ item().projetos }}
                      </dd>
                    </div>
                  }

                  @if (item().registro) {
                    <div class="space-y-1 sm:col-span-2">
                      <dt class="text-ui-meta font-normal text-ink-muted">
                        Incorporação e registro
                      </dt>
                      <dd
                        class="text-ui-meta font-normal leading-prose text-ink-muted tabular-nums"
                      >
                        {{ item().registro }}
                      </dd>
                    </div>
                  }
                </dl>
              </div>
            </div>
          </section>

          <!-- Contexto de demanda do bairro e perfis potenciais -->
          @if (item().contextoBairro; as ctx) {
            <section
              id="demanda"
              aria-labelledby="demanda-heading"
              class="border-t border-border-subtle pt-12 scroll-mt-36"
            >
              <div class="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
                <h2
                  id="demanda-heading"
                  class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                >
                  {{ ctx.titulo }}
                </h2>
                <p class="text-ui-caption font-normal text-ink-muted">
                  {{ ctx.fonte }}
                </p>
              </div>

              <dl
                class="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border-subtle py-5 sm:grid-cols-4"
              >
                @for (stat of ctx.indicadores; track stat.rotulo) {
                  <div class="flex flex-col-reverse justify-end gap-1">
                    <dt class="text-ui-meta font-normal leading-meta text-ink-muted">
                      {{ stat.rotulo }}
                    </dt>
                    <dd
                      class="font-display text-[clamp(1.25rem,2.2vw,1.625rem)] font-medium leading-heading tracking-heading text-ink tabular-nums"
                    >
                      {{ stat.valor }}
                    </dd>
                  </div>
                }
              </dl>

              <p
                class="mt-4 max-w-[70ch] text-ui-label font-normal leading-editorial text-ink-muted"
              >
                {{ ctx.resumoDemanda }}
              </p>

              @if (ctx.perfisDemanda; as perfis) {
                <div
                  id="quem-procura"
                  data-testid="quem-procura-section"
                  aria-labelledby="quem-procura-heading"
                  class="mt-8 border-t border-border-subtle pt-8 scroll-mt-36"
                >
                  <div class="space-y-1.5">
                    <h3
                      id="quem-procura-heading"
                      class="font-display text-[1.25rem] font-medium not-italic leading-compact tracking-title text-ink"
                    >
                      {{ perfis.titulo }}
                    </h3>
                    @if (perfis.nota) {
                      <p
                        class="max-w-[70ch] text-ui-meta font-normal leading-prose text-ink-muted sm:text-ui-label"
                      >
                        {{ perfis.nota }}
                      </p>
                    }
                  </div>

                  <ul class="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 md:grid-cols-3">
                    @for (perfil of perfis.itens; track perfil) {
                      <li
                        class="flex items-start gap-2.5 text-ui-label font-normal leading-prose text-ink sm:text-body-sm"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 20 20"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          class="mt-1 h-4 w-4 shrink-0 text-brand"
                        >
                          <path d="M4.5 10.5 8 14l7.5-8" />
                        </svg>
                        <span>{{ perfil }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }
            </section>
          }

          <!-- Pilares do Empreendimento por Abas/Chips M3E -->
          @if (pilaresList().length > 0) {
            <section
              id="pilares"
              aria-labelledby="pilares-heading"
              class="border-t border-border-subtle pt-12 scroll-mt-36"
            >
              <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div class="max-w-xl space-y-1.5">
                  <h2
                    id="pilares-heading"
                    class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                  >
                    O que o condomínio e o apartamento oferecem
                  </h2>
                  <p class="text-ui-label font-normal text-ink-muted sm:text-body-sm">
                    Explore por dimensão para ver os itens completos sem poluir a tela.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Dimensões do empreendimento"
                  class="flex flex-wrap items-center gap-2"
                >
                  @for (pilar of pilaresList(); track pilar.id) {
                    @let active = activePilar()?.id === pilar.id;
                    <button
                      type="button"
                      appM3Chip
                      tone="light"
                      [active]="active"
                      (click)="selectPilar(pilar.id)"
                      [attr.aria-pressed]="active"
                      class="inline-flex min-h-[44px] items-center gap-2 px-4 py-1.5 text-ui-meta sm:min-h-[40px] sm:text-ui-label"
                    >
                      <span>{{ pilar.label }}</span>
                    </button>
                  }
                </div>
              </div>

              @if (activePilar(); as pilar) {
                <div class="mt-7 border-t border-border-subtle pt-6">
                  @if (pilar.subgrupos?.length) {
                    <div class="grid gap-8 md:grid-cols-2">
                      @for (sub of pilar.subgrupos ?? []; track sub.titulo) {
                        <div class="space-y-3">
                          <h3
                            class="font-display text-[1.125rem] font-medium not-italic leading-compact tracking-title text-ink"
                          >
                            {{ sub.titulo }}
                          </h3>
                          <ul class="space-y-2.5">
                            @for (entry of sub.itens; track entry) {
                              <li
                                class="flex items-start gap-2.5 text-body-sm font-normal leading-prose text-ink"
                              >
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 20 20"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="2"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  class="mt-1 h-4 w-4 shrink-0 text-brand"
                                >
                                  <path d="M4.5 10.5 8 14l7.5-8" />
                                </svg>
                                <span>{{ entry }}</span>
                              </li>
                            }
                          </ul>
                        </div>
                      }
                    </div>
                  } @else {
                    <ul class="grid grid-cols-1 gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                      @for (entry of pilar.itens; track entry) {
                        <li
                          class="flex items-start gap-2.5 text-body-sm font-normal leading-prose text-ink"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            class="mt-1 h-4 w-4 shrink-0 text-brand"
                          >
                            <path d="M4.5 10.5 8 14l7.5-8" />
                          </svg>
                          <span>{{ entry }}</span>
                        </li>
                      }
                    </ul>
                  }
                </div>
              }
            </section>
          }

          <!-- Entorno & Deslocamentos (sem iframe) -->
          @if (entornoItems().length > 0) {
            <section
              id="entorno"
              aria-labelledby="entorno-heading"
              class="border-t border-border-subtle pt-12 scroll-mt-36"
            >
              <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div class="space-y-2">
                  <h2
                    id="entorno-heading"
                    class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                  >
                    Entorno &amp; Deslocamentos
                  </h2>
                  <p class="text-ui-label font-normal text-ink-muted sm:text-body-sm">
                    {{ item().endereco }} · {{ item().bairro }}, {{ item().cidade }} -
                    {{ item().uf }}
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-3">
                  @if (hasEntornoModes()) {
                    <div
                      role="group"
                      aria-label="Modo de deslocamento"
                      class="flex items-center gap-2"
                    >
                      <button
                        type="button"
                        appM3Chip
                        tone="light"
                        [active]="entornoMode() === 'a-pe'"
                        (click)="setEntornoMode('a-pe')"
                        [attr.aria-pressed]="entornoMode() === 'a-pe'"
                        class="inline-flex min-h-[44px] items-center px-4 py-1.5 text-ui-meta sm:min-h-[38px]"
                      >
                        A pé
                      </button>
                      <button
                        type="button"
                        appM3Chip
                        tone="light"
                        [active]="entornoMode() === 'carro'"
                        (click)="setEntornoMode('carro')"
                        [attr.aria-pressed]="entornoMode() === 'carro'"
                        class="inline-flex min-h-[44px] items-center px-4 py-1.5 text-ui-meta sm:min-h-[38px]"
                      >
                        De carro
                      </button>
                    </div>
                  }

                  <a
                    [href]="googleMapsHref()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="terraco-link-editorial inline-flex min-h-[44px] items-center gap-1 text-ui-label font-medium text-brand hover:text-brand-hover sm:min-h-[38px]"
                  >
                    <span>Abrir rotas no Google Maps</span>
                    <span aria-hidden="true" class="terraco-link-arrow">↗</span>
                  </a>
                </div>
              </div>

              <ul
                class="mt-6 grid grid-cols-1 gap-x-10 divide-y divide-border-subtle border-y border-border-subtle sm:grid-cols-2 lg:grid-cols-3"
              >
                @for (place of visibleEntornoItems(); track place.local + place.tempo) {
                  <li
                    class="flex items-baseline justify-between gap-4 py-3.5 text-ui-label sm:text-body-sm"
                  >
                    <span class="font-normal text-ink">{{ place.local }}</span>
                    <span class="shrink-0 font-medium text-brand tabular-nums">
                      {{ place.tempo }}
                    </span>
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      </section>

      <!-- Faixa tonal Areia Clara (#F3EFE6): Plantas -->
      <section
        aria-label="Plantas"
        class="border-y border-border-subtle bg-surface py-12 sm:py-16 lg:py-20"
      >
        <div class="mx-auto w-full max-w-7xl space-y-12 px-4 sm:px-6 sm:space-y-16 lg:px-8">
          <div id="plantas" class="scroll-mt-36">
            @defer (
              on immediate;
              hydrate on viewport;
              hydrate on interaction;
              hydrate when forceHydrateFloorPlans();
              prefetch on idle
            ) {
              <app-launch-floor-plans [item]="item()" />
            } @placeholder {
              @if (item().plantas?.length) {
                <section
                  aria-labelledby="floor-plans-placeholder-heading"
                  class="min-h-[1120px] lg:min-h-[930px]"
                >
                  <h2
                    id="floor-plans-placeholder-heading"
                    class="font-display text-[clamp(1.25rem,2vw,1.5rem)] font-medium not-italic leading-title tracking[-0.015em] text-ink"
                  >
                    Plantas e tipologias
                  </h2>
                </section>
              }
            }
          </div>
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
              <section id="galeria" aria-labelledby="gallery-heading" class="scroll-mt-36">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div class="space-y-1">
                    <h2
                      id="gallery-heading"
                      class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                    >
                      Galeria do empreendimento
                    </h2>
                    <p class="text-ui-label font-normal text-ink-muted">
                      Destaques das áreas comuns, apartamentos e implantação.
                    </p>
                  </div>

                  <button
                    type="button"
                    appM3Button
                    variant="outline"
                    (click)="openLightbox(0)"
                    class="inline-flex min-h-[44px] w-fit shrink-0 items-center gap-2 px-4 py-1.5 text-ui-meta tabular-nums sm:min-h-[40px]"
                  >
                    Ver todas as {{ galleryImages().length }} fotos
                  </button>
                </div>

                <!-- Grade responsiva de miniaturas: 2 colunas no mobile, 3 no desktop -->
                <div class="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
                  @for (media of featuredGalleryImages(); track media.url; let i = $index) {
                    <button
                      type="button"
                      (click)="openLightbox(i)"
                      [attr.aria-label]="'Ampliar imagem ' + (i + 1) + ': ' + media.alt"
                      class="group relative aspect-[4/3] w-full overflow-hidden rounded-card bg-surface text-left cursor-pointer transition-transform duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
                    >
                      <img
                        [src]="media.url"
                        [alt]="media.alt"
                        [attr.width]="media.width ?? null"
                        [attr.height]="media.height ?? null"
                        loading="lazy"
                        decoding="async"
                        class="h-full w-full rounded-card object-cover object-center transition-transform duration-300 ease-out motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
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
                  hasGallery() ? 'border-t border-border-subtle pt-12 scroll-mt-36' : 'scroll-mt-36'
                "
              >
                <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div class="space-y-1">
                    <h2
                      id="other-launches-heading"
                      class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-subhead tracking-heading text-ink"
                    >
                      Outros lançamentos em BH para comparar
                    </h2>
                    <p class="text-ui-label font-normal text-ink-muted">
                      Compare plantas, bairros e valores de referência antes de decidir.
                    </p>
                  </div>

                  <a
                    routerLink="/lancamentos"
                    class="terraco-link-editorial inline-flex min-h-[44px] w-fit items-center gap-1.5 text-ui-label font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover sm:min-h-[40px]"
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

      @if (hasConditionsOrDisclaimers()) {
        <section
          aria-label="Condições e avisos"
          data-testid="launch-conditions-disclaimers"
          class="border-t border-border-subtle bg-canvas py-12 sm:py-16"
        >
          <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
              @if (specialConditions().length > 0) {
                <div
                  [class]="
                    legalNotices().length > 0
                      ? 'rounded-2xl border border-border-subtle bg-elevated p-6 shadow-card md:p-8 lg:col-span-7'
                      : 'rounded-2xl border border-border-subtle bg-elevated p-6 shadow-card md:p-8 lg:col-span-12'
                  "
                >
                  <h2
                    id="special-conditions-heading"
                    class="mb-5 font-display text-xl font-medium not-italic leading-title tracking-title text-ink"
                  >
                    Condições comerciais
                  </h2>
                  <ul class="space-y-3.5 text-sm leading-relaxed text-ink-muted">
                    @for (condition of specialConditions(); track condition) {
                      <li class="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warning-fg"
                        ></span>
                        <span>{{ condition }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }

              @if (legalNotices().length > 0) {
                <div
                  [class]="
                    specialConditions().length > 0
                      ? 'rounded-2xl border border-border-subtle bg-surface/80 p-6 md:p-8 lg:col-span-5'
                      : 'rounded-2xl border border-border-subtle bg-surface/80 p-6 md:p-8 lg:col-span-12'
                  "
                >
                  <h2
                    id="legal-notices-heading"
                    class="mb-4 font-display text-lg font-medium not-italic leading-title tracking-title text-ink"
                  >
                    Avisos legais
                  </h2>
                  <ul class="space-y-3 text-xs leading-relaxed text-ink-muted">
                    @for (notice of legalNotices(); track notice) {
                      <li>{{ notice }}</li>
                    }
                  </ul>
                </div>
              }
            </div>
          </div>
        </section>
      }

      <!-- Faixa de contraste Grafite Quente (#1C1B19) com chips em 1 toque -->
      <section
        aria-labelledby="launch-whatsapp-band-heading"
        class="bg-ink py-12 text-ink-inverse sm:py-16 lg:py-20"
      >
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16">
            <div class="space-y-3 lg:col-span-5">
              <span
                class="inline-flex items-center rounded-pill bg-accent px-3 py-1 text-ui-caption font-medium leading-ui text-ink"
              >
                Atendimento humano em BH
              </span>
              <h2
                id="launch-whatsapp-band-heading"
                class="max-w-md font-display text-[clamp(1.625rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink-inverse"
              >
                Converse direto sobre o {{ item().nome }}
              </h2>
              <p
                class="max-w-[46ch] text-body-sm font-normal leading-body text-ink-inverse/80 sm:text-base"
              >
                Escolha o assunto em 1 toque para abrir o WhatsApp com a mensagem pronta.
                Atendimento humano em BH, sem robô, sem formulário e sem repasse do seu número.
              </p>
            </div>

            <div
              class="border-t border-ink-inverse/15 pt-7 lg:col-span-7 lg:border-t-0 lg:border-l lg:border-ink-inverse/15 lg:pt-0 lg:pl-12 xl:pl-16"
            >
              <div
                role="group"
                aria-label="Assunto para conversa no WhatsApp"
                class="flex flex-wrap gap-2.5"
              >
                @for (option of intentOptions; track option.key) {
                  @let active = selectedIntent() === option.key;
                  <button
                    type="button"
                    appM3Chip
                    tone="dark"
                    [active]="active"
                    (click)="selectIntent(option.key)"
                    [attr.aria-pressed]="active"
                    class="inline-flex min-h-[44px] w-auto items-center px-4 py-2 text-left text-ui-meta leading-ui sm:min-h-[42px] sm:text-ui-label"
                  >
                    <span>{{ option.label }}</span>
                  </button>
                }
              </div>

              <div class="mt-6 border-t border-ink-inverse/15 pt-5 sm:mt-7 sm:pt-6">
                <app-whatsapp-handoff
                  [message]="selectedIntentMessage()"
                  ctaLabel="Abrir WhatsApp com esta mensagem"
                  tone="dark"
                  layout="band"
                  buttonVariant="primary"
                  previewTestId="launch-whatsapp-preview"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
        <app-next-journey
          heading="Continue sua pesquisa"
          subtitle="Explore o guia do bairro, compare outros empreendimentos ou filtre pelo seu momento."
          variant="editorial"
          [destinations]="nextDestinations()"
        />
      } @placeholder {
        <section
          aria-labelledby="launch-next-journey-placeholder-heading"
          class="min-h-[260px] border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-24"
        >
          <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2
              id="launch-next-journey-placeholder-heading"
              class="max-w-md font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink"
            >
              Continue sua pesquisa
            </h2>
          </div>
        </section>
      }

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
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly anchorNavigation = inject(AnchorNavigationService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  readonly item = input.required<Lancamento>();
  private readonly itemSlug = computed(() => this.item().slug);

  readonly launchShareUrl = computed(() => {
    const origin = isPlatformBrowser(this.platformId) ? window.location.origin : undefined;
    return buildLaunchShareUrl(this.item().slug, origin);
  });

  readonly activeSection = linkedSignal<string, string>({
    source: this.itemSlug,
    computation: () => 'sobre',
  });

  readonly selectedPilarId = linkedSignal<string, string>({
    source: this.itemSlug,
    computation: () => 'lazer',
  });

  readonly entornoMode = linkedSignal<string, 'a-pe' | 'carro'>({
    source: this.itemSlug,
    computation: () => 'a-pe',
  });

  readonly otherLaunches = computed<readonly LancamentoListSummary[]>(() =>
    this.lancamentosService.lancamentos().filter((launch) => launch.slug !== this.item().slug),
  );

  readonly formattedPrice = computed<string | null>(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && price > 0 ? formatCurrencyBRL(price) : null;
  });

  readonly expiredTableInfo = computed<ExpiredTableInfo | null>(() =>
    resolveExpiredTableInfo(this.item()),
  );

  readonly whatsappUpdatedTableHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      buildExpiredTableWhatsAppMessage(this.item(), this.expiredTableInfo()),
    ),
  );

  readonly heroMetrics = computed<readonly HeroMetricItem[]>(() => {
    const current = this.item();
    const metrics: HeroMetricItem[] = [];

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
    const precoObservacao = current.precoObservacao?.trim();
    const hasPricePerSqm = Boolean(current.precoMetroQuadrado?.trim());
    if (price) {
      const isExpired = this.expiredTableInfo() !== null;
      metrics.push({
        label: isExpired ? 'A partir de (ref. anterior)' : 'A partir de',
        value: price,
        highlight: !isExpired,
        muted: isExpired,
        tabular: true,
        ...(!hasPricePerSqm && precoObservacao ? { note: precoObservacao } : {}),
      });
    }
    if (current.precoMetroQuadrado?.trim()) {
      metrics.push({
        label: 'Valor por m²',
        value: current.precoMetroQuadrado,
        tabular: true,
        ...(precoObservacao ? { note: precoObservacao } : {}),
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
    } else if (current.slug === 'brumadinho-165') {
      metrics.push({
        label: 'Compra direta com a incorporadora',
        value: 'sinal de 20% ou 30% · saldo em até 40 meses',
        tabular: true,
      });
    } else if (prazos && prazos.length > 0) {
      metrics.push({
        label: 'Entrega',
        value: `Chaves no mês ${prazos.join(' ou ')}`,
        tabular: true,
      });
    }

    if (!price && current.tipologias.trim() && metrics.length < 4) {
      metrics.push({ label: 'Tipologias', value: current.tipologias });
    }

    return metrics;
  });

  readonly heroRentability = computed<HeroRentabilitySummary | null>(() => {
    const current = this.item();
    if (this.expiredTableInfo() !== null) {
      return null;
    }
    const price = current.precoAPartirDe;
    const options = current.potencialLocacao?.longaDuracao;
    if (typeof price !== 'number' || price <= 0 || !options?.length) {
      return null;
    }

    const baseOption = options[0];
    const parkingOption = options.find((opt) => /carro/i.test(opt.configuracao));
    const annualYieldPct = (baseOption.anualBruto / price) * 100;

    return {
      yieldLabel: `≈${YIELD_PCT_FORMATTER.format(annualYieldPct)}% ao ano bruto`,
      baseLabel: 'Locação tradicional, studio base',
      baseMonthly: `${formatCurrencyBRL(baseOption.mensalBruto)}/mês`,
      ...(parkingOption
        ? {
            parkingLabel: 'Com vaga de carro',
            parkingMonthly: `${formatCurrencyBRL(parkingOption.mensalBruto)}/mês`,
          }
        : {}),
      referencePrice: formatCurrencyBRL(price),
      disclaimer:
        'Estimativa do estudo de novembro de 2026, sem garantia de rentabilidade e antes de condomínio, IPTU, vacância e impostos.',
    };
  });

  readonly specialConditions = computed<readonly string[]>(() =>
    (this.item().condicoesEspeciais ?? []).map((entry) => entry.trim()).filter(Boolean),
  );

  readonly legalNotices = computed<readonly string[]>(() =>
    (this.item().avisosLegais ?? []).map((entry) => entry.trim()).filter(Boolean),
  );

  readonly hasConditionsOrDisclaimers = computed(
    () => this.specialConditions().length > 0 || this.legalNotices().length > 0,
  );

  readonly pilaresList = computed<readonly LaunchPilarGroup[]>(() => {
    const current = this.item();
    if (current.pilares?.length) {
      return current.pilares;
    }
    if (current.diferenciais.length > 0) {
      return [
        {
          id: 'lazer',
          label: 'Diferenciais',
          itens: current.diferenciais,
        },
      ];
    }
    return [];
  });

  readonly activePilar = computed<LaunchPilarGroup | null>(() => {
    const list = this.pilaresList();
    if (list.length === 0) return null;
    const id = this.selectedPilarId();
    return list.find((p) => p.id === id) ?? list[0];
  });

  readonly entornoItems = computed<readonly LaunchEntornoItem[]>(() => this.item().entorno ?? []);

  readonly hasEntornoModes = computed(
    () =>
      this.entornoItems().some((item) => item.modo === 'a-pe') &&
      this.entornoItems().some((item) => item.modo === 'carro'),
  );

  readonly visibleEntornoItems = computed<readonly LaunchEntornoItem[]>(() => {
    const items = this.entornoItems();
    if (!this.hasEntornoModes()) {
      return items;
    }
    const mode = this.entornoMode();
    return items.filter((item) => item.modo === mode);
  });

  readonly googleMapsHref = computed(() => {
    const current = this.item();
    const q = `${current.endereco}, ${current.bairro}, ${current.cidade} - ${current.uf}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  });

  readonly galleryImages = computed<readonly LaunchMediaItem[]>(() => {
    const current = this.item();
    const rawGallery = current.galeria ?? [];
    const coverUrl = current.imagem?.trim();

    const items: LaunchMediaItem[] = [];
    const seenUrls = new Set<string>();

    if (coverUrl) {
      const existingCover = rawGallery.find((media) => media.url === coverUrl);
      items.push(
        existingCover ?? {
          url: coverUrl,
          alt: current.imagemAlt,
          width: current.imagemWidth,
          height: current.imagemHeight,
        },
      );
      seenUrls.add(coverUrl);
    }

    for (const media of rawGallery) {
      if (!seenUrls.has(media.url)) {
        seenUrls.add(media.url);
        items.push(media);
      }
    }

    return items;
  });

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

  readonly heroGalleryCountLabel = computed(() => {
    const count = this.galleryImages().length;
    return `${count} ${count === 1 ? 'foto' : 'fotos'}`;
  });

  readonly heroGalleryAriaLabel = computed(
    () => `${this.heroGalleryCountLabel()}, abrir galeria de imagens de ${this.item().nome}`,
  );
  private readonly hasPilares = computed(() => this.pilaresList().length > 0);
  private readonly hasEntorno = computed(() => this.entornoItems().length > 0);
  private readonly hasOtherLaunches = computed(() => this.otherLaunches().length > 0);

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

  readonly selectedIntent = linkedSignal<string, LaunchIntentKey>({
    source: this.itemSlug,
    computation: () => 'tabela_condicoes',
  });
  readonly lightboxOpen = linkedSignal({
    source: this.itemSlug,
    computation: () => false,
  });
  readonly lightboxIndex = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });

  readonly forceHydrateFloorPlans = linkedSignal<string, boolean>({
    source: this.itemSlug,
    computation: () => false,
  });

  readonly intentOptions = LAUNCH_INTENT_OPTIONS;

  private readonly landingRoot = viewChild<ElementRef<HTMLElement>>('landingRoot');
  private readonly sectionNav = viewChild<ElementRef<HTMLElement>>('sectionNav');
  private readonly sectionNavLinks = viewChildren<ElementRef<HTMLAnchorElement>>('sectionNavLink');

  private sectionObserver: IntersectionObserver | null = null;
  private readonly intersectingSections = new Set<string>();
  private ignoreScrollSpyUntil = 0;
  private pendingScrollSettleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingScrollAlignRaf: number | null = null;
  private cancelUserScrollListeners: (() => void) | null = null;

  readonly bairroGuideSlug = computed<string | null>(
    () => findBairroGuide(this.bairrosService.bairros(), this.item().bairro)?.slug ?? null,
  );

  readonly selectedIntentOption = computed<LaunchIntentOption>(() => {
    const currentKey = this.selectedIntent();
    return (
      LAUNCH_INTENT_OPTIONS.find((item) => item.key === currentKey) ?? LAUNCH_INTENT_OPTIONS[0]
    );
  });

  readonly selectedIntentMessage = computed(() =>
    this.selectedIntentOption().buildMessage(this.item()),
  );

  readonly primaryWhatsappMessage = computed(() => {
    const currentItem = this.item();
    return (
      currentItem.whatsappMensagem ||
      `Oi! Gostaria de receber mais informações sobre o ${currentItem.nome} (${currentItem.bairro}).`
    );
  });

  readonly primaryWhatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.primaryWhatsappMessage()),
  );

  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.selectedIntentMessage()),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.disconnectSectionObservers();
      this.clearPendingScrollAlignment();
    });

    afterRenderEffect(() => {
      this.itemSlug();
      this.hasPilares();
      this.hasEntorno();
      this.hasGallery();
      this.hasOtherLaunches();
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }

      const hash = this.document.defaultView?.location?.hash;
      if (hash === '#plantas') {
        this.forceHydrateFloorPlans.set(true);
      }

      this.bindSectionObserver();
    });

    afterRenderEffect({
      earlyRead: () => {
        if (!isPlatformBrowser(this.platformId)) {
          return null;
        }
        const currentSection = this.activeSection();
        const navEl = this.sectionNav()?.nativeElement;
        const activeEl = this.sectionNavLinks().find(
          (ref) => ref.nativeElement.dataset['sectionId'] === currentSection,
        )?.nativeElement;
        if (!navEl || !activeEl) {
          return null;
        }
        const reducedMotion = Boolean(
          this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
        );
        const targetLeft = activeEl.offsetLeft - navEl.clientWidth / 2 + activeEl.offsetWidth / 2;
        return {
          navEl,
          left: Math.max(0, targetLeft),
          behavior: (reducedMotion ? 'auto' : 'smooth') as ScrollBehavior,
        };
      },
      write: (scrollTarget) => {
        const target = scrollTarget();
        if (!target) {
          return;
        }
        target.navEl.scrollTo({
          left: target.left,
          behavior: target.behavior,
        });
      },
    });
  }

  selectPilar(id: string): void {
    this.selectedPilarId.set(id);
  }

  setEntornoMode(mode: 'a-pe' | 'carro'): void {
    this.entornoMode.set(mode);
  }

  selectIntent(intent: LaunchIntentKey): void {
    this.selectedIntent.set(intent);
  }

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
    event.preventDefault();
    this.activeSection.set(sectionId);
    if (sectionId === 'plantas') {
      this.forceHydrateFloorPlans.set(true);
    }
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const target = this.getTrackedSectionElement(sectionId);
    if (!target) {
      return;
    }

    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this.ignoreScrollSpyUntil = now() + SCROLL_SETTLE_MAX_WAIT_MS;

    const win = this.document.defaultView;

    const scrollToTarget = (smooth: boolean, focus: boolean): number => {
      const stickyOffset = this.getStickyScrollOffset();
      this.anchorNavigation.scrollToAnchor(sectionId, {
        root: this.landingRoot()?.nativeElement,
        offsetPx: stickyOffset,
        behavior: smooth ? undefined : 'auto',
        focus,
      });
      return stickyOffset;
    };

    scrollToTarget(true, true);
    this.clearPendingScrollAlignment();

    if (!win) {
      return;
    }

    const expectsFloorPlansHydration =
      sectionId === 'plantas' && Boolean(this.item().plantas?.length);
    const startTime = now();
    let lastScrollY = win.scrollY;
    let lastTargetDocTop = target.getBoundingClientRect().top + win.scrollY;
    let stableSince = startTime;

    const onUserScroll = () => {
      this.ignoreScrollSpyUntil = 0;
      this.clearPendingScrollAlignment();
    };
    win.addEventListener('wheel', onUserScroll, { passive: true, once: true });
    win.addEventListener('touchstart', onUserScroll, { passive: true, once: true });
    this.cancelUserScrollListeners = () => {
      win.removeEventListener('wheel', onUserScroll);
      win.removeEventListener('touchstart', onUserScroll);
    };

    const checkStability = () => {
      this.pendingScrollSettleTimer = null;
      this.pendingScrollAlignRaf = null;

      const freshTarget = this.getTrackedSectionElement(sectionId);
      if (!freshTarget) {
        this.clearPendingScrollAlignment();
        return;
      }

      const currentTime = now();
      const currentScrollY = win.scrollY;
      const currentTargetDocTop = freshTarget.getBoundingClientRect().top + currentScrollY;
      const floorPlansHydrated =
        !expectsFloorPlansHydration ||
        Boolean(this.getTrackedSectionElement('floor-plans-heading'));

      const layoutChanged =
        Math.abs(currentTargetDocTop - lastTargetDocTop) > 1 ||
        Math.abs(currentScrollY - lastScrollY) > 1;

      if (layoutChanged || !floorPlansHydrated) {
        lastScrollY = currentScrollY;
        lastTargetDocTop = currentTargetDocTop;
        stableSince = currentTime;
      }

      const elapsed = currentTime - startTime;
      const quietFor = currentTime - stableSince;

      if (
        (floorPlansHydrated && quietFor >= SCROLL_SETTLE_QUIET_MS) ||
        elapsed >= SCROLL_SETTLE_MAX_WAIT_MS
      ) {
        const stickyOffset = this.getStickyScrollOffset();
        const currentTop = freshTarget.getBoundingClientRect().top;
        if (Math.abs(currentTop - stickyOffset) > SCROLL_ALIGN_TOLERANCE_PX) {
          this.ignoreScrollSpyUntil = now() + 80;
          scrollToTarget(false, false);
        } else {
          this.ignoreScrollSpyUntil = 0;
        }
        this.clearPendingScrollAlignment();
        return;
      }

      this.pendingScrollSettleTimer = setTimeout(() => {
        if (typeof win.requestAnimationFrame === 'function') {
          this.pendingScrollAlignRaf = win.requestAnimationFrame(checkStability);
        } else {
          checkStability();
        }
      }, 48);
    };

    this.pendingScrollSettleTimer = setTimeout(() => {
      if (typeof win.requestAnimationFrame === 'function') {
        this.pendingScrollAlignRaf = win.requestAnimationFrame(checkStability);
      } else {
        checkStability();
      }
    }, 64);
  }

  private getTrackedSectionElement(id: string): HTMLElement | null {
    const rootEl = this.landingRoot()?.nativeElement;
    if (rootEl) {
      const scoped = rootEl.querySelector<HTMLElement>(`#${id}`);
      if (scoped) {
        return scoped;
      }
    }
    return this.document.getElementById(id);
  }

  private getStickyScrollOffset(): number {
    const navEl = this.sectionNav()?.nativeElement;
    if (!navEl) {
      return DEFAULT_STICKY_SCROLL_OFFSET_PX;
    }

    const navRect = navEl.getBoundingClientRect();
    const win = this.document.defaultView;
    const stickyWrapper = navEl.parentElement;
    const stickyStyle = stickyWrapper && win ? win.getComputedStyle(stickyWrapper) : null;
    if (stickyStyle?.position === 'static') {
      return DEFAULT_STICKY_SCROLL_OFFSET_PX;
    }

    const computedStickyTop = stickyStyle ? Number.parseFloat(stickyStyle.top) : Number.NaN;

    let stickyBottom = navRect.bottom;
    if (Number.isFinite(computedStickyTop) && navRect.height > 0) {
      stickyBottom = Math.min(navRect.bottom, computedStickyTop + navRect.height);
    }

    if (stickyBottom > 0) {
      return Math.ceil(stickyBottom + SCROLL_OFFSET_BREATHING_ROOM_PX);
    }
    return DEFAULT_STICKY_SCROLL_OFFSET_PX;
  }

  private bindSectionObserver(): void {
    this.sectionObserver?.disconnect();
    this.sectionObserver = null;
    this.intersectingSections.clear();

    if (!isPlatformBrowser(this.platformId) || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const targets = TRACKED_SECTION_IDS.map((id) => this.getTrackedSectionElement(id)).filter(
      (node): node is HTMLElement => Boolean(node),
    );

    if (targets.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          if (!id) continue;
          if (entry.isIntersecting) {
            this.intersectingSections.add(id);
          } else {
            this.intersectingSections.delete(id);
          }
        }

        if (typeof performance !== 'undefined' && performance.now() < this.ignoreScrollSpyUntil) {
          return;
        }

        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          this.activeSection.set(visible[0].target.id);
          return;
        }

        if (this.intersectingSections.size > 0) {
          const fallback = TRACKED_SECTION_IDS.find((id) => this.intersectingSections.has(id));
          if (fallback) {
            this.activeSection.set(fallback);
          }
        }
      },
      { rootMargin: '-18% 0px -62% 0px', threshold: 0 },
    );

    for (const target of targets) {
      observer.observe(target);
    }

    this.sectionObserver = observer;
  }

  private disconnectSectionObservers(): void {
    this.sectionObserver?.disconnect();
    this.sectionObserver = null;
    this.intersectingSections.clear();
  }

  private clearPendingScrollAlignment(): void {
    if (this.pendingScrollSettleTimer !== null) {
      clearTimeout(this.pendingScrollSettleTimer);
      this.pendingScrollSettleTimer = null;
    }
    if (this.pendingScrollAlignRaf !== null) {
      this.document.defaultView?.cancelAnimationFrame?.(this.pendingScrollAlignRaf);
      this.pendingScrollAlignRaf = null;
    }
    if (this.cancelUserScrollListeners !== null) {
      this.cancelUserScrollListeners();
      this.cancelUserScrollListeners = null;
    }
  }
}
