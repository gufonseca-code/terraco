import { NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type LancamentoSummary,
  type LaunchMediaItem,
  buildLaunchShareUrl,
  formatCurrencyBRL,
} from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { ShareButtonComponent } from '../shared/share-button.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  ViewTransitionDirective,
  ViewTransitionStateService,
} from '../shared/view-transition.directive';
import { FavoriteButtonComponent } from './favorite-button.component';

export const HOME_LEAD_IMAGE_SIZES =
  '(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 588px';

export interface LaunchThirdSpec {
  label: string;
  value: string;
  tabular?: boolean;
}

export function resolveLaunchThirdSpec(launch: LancamentoSummary): LaunchThirdSpec {
  if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
    return {
      label: 'A partir de',
      value: formatCurrencyBRL(launch.precoAPartirDe),
      tabular: true,
    };
  }
  if (launch.vagas.trim().length > 0) {
    return { label: 'Vagas', value: launch.vagas };
  }
  return {
    label: 'Tipologias',
    value: launch.tipologias || 'Ver detalhes na página',
  };
}

@Component({
  selector: 'app-launch-card',
  imports: [
    NgOptimizedImage,
    RouterLink,
    EditorialLinkComponent,
    ImageLoadedDirective,
    ViewTransitionDirective,
    FavoriteButtonComponent,
    ShareButtonComponent,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full @container',
    '(pointerdown)': 'activateTransition()',
    '(keydown.enter)': 'activateTransition()',
  },
  template: `
    @let item = launch();
    @let spec = thirdSpec();
    @let slide = activeSlide();
    @let totalSlides = slides().length;
    @let currentSlideIndex = activeSlideIndex();
    <article [attr.id]="cardId()" class="terraco-reveal-delay group flex h-full flex-col">
      <div class="relative aspect-[16/10] rounded-lg bg-surface">
        <a
          [routerLink]="['/lancamentos', item.slug]"
          class="relative z-[1] block h-full w-full rounded-lg"
          [attr.aria-label]="'Conhecer ' + item.nome"
        >
          <span
            [class.terraco-skeleton]="!coverImg.loaded()"
            class="relative block h-full w-full overflow-hidden rounded-lg"
          >
            <img
              #coverImg="appImageLoaded"
              appImageLoaded
              [appImageLoadedKey]="item.slug + ':' + slide.url"
              data-testid="lancamentos-cover-image"
              [attr.data-slug]="item.slug"
              [ngSrc]="slide.url"
              ngSrcset="400w, 640w, 800w, 1200w"
              [sizes]="sizes()"
              [alt]="slide.alt"
              fill
              [priority]="priority()"
              appViewTransition="launch-image"
              [vtSlug]="item.slug"
              class="terraco-media-zoom h-full w-full object-cover object-center group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
            />
          </span>
        </a>

        <div class="absolute top-3 right-3 z-10 flex items-center gap-2">
          <app-favorite-button [slug]="item.slug" [nome]="item.nome" />
        </div>

        @if (hasCarousel()) {
          <button
            type="button"
            data-testid="launch-card-carousel-prev"
            aria-label="Foto anterior"
            (pointerdown)="onControlPointerDown($event)"
            (keydown.enter)="onControlKeydown($event)"
            (click)="prevSlide($event)"
            class="absolute top-1/2 left-2.5 z-10 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-pill border border-border-subtle/70 bg-elevated/85 text-ink shadow-chip backdrop-blur-xs transition-colors duration-150 hover:bg-elevated focus-visible:bg-elevated motion-reduce:transition-none lg:h-9 lg:w-9"
          >
            <app-icon name="chevron-left" svgClass="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            data-testid="launch-card-carousel-next"
            aria-label="Próxima foto"
            (pointerdown)="onControlPointerDown($event)"
            (keydown.enter)="onControlKeydown($event)"
            (click)="nextSlide($event)"
            class="absolute top-1/2 right-2.5 z-10 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-pill border border-border-subtle/70 bg-elevated/85 text-ink shadow-chip backdrop-blur-xs transition-colors duration-150 hover:bg-elevated focus-visible:bg-elevated motion-reduce:transition-none lg:h-9 lg:w-9"
          >
            <app-icon name="chevron-right" svgClass="h-4 w-4 shrink-0" />
          </button>

          <div
            data-testid="launch-card-carousel-dots"
            class="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-pill bg-ink/55 px-2.5 py-1.5 backdrop-blur-xs"
          >
            @for (dotSlide of slides(); track dotSlide.url; let idx = $index) {
              <span
                aria-hidden="true"
                [attr.data-active]="idx === currentSlideIndex ? 'true' : 'false'"
                [class]="
                  idx === currentSlideIndex
                    ? 'h-2 w-2 rounded-pill bg-elevated'
                    : 'h-1.5 w-1.5 rounded-pill bg-elevated/55'
                "
              ></span>
            }
            <span class="sr-only" aria-live="polite" aria-atomic="true">
              Foto {{ currentSlideIndex + 1 }} de {{ totalSlides }}
            </span>
          </div>
        }
      </div>

      <div class="mt-3.5 flex flex-1 flex-col gap-3">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <p class="type-ui-meta text-ink-muted">{{ item.bairro }}, {{ item.cidade }}</p>
            @if (item.badge) {
              <span
                class="type-ui-micro inline-flex items-center rounded-pill bg-success-bg px-2.5 py-0.5 font-medium text-success-fg"
              >
                {{ item.badge }}
              </span>
            }
          </div>

          @if (headingLevel() === 'h3') {
            <h3
              appViewTransition="launch-title"
              [vtSlug]="item.slug"
              class="type-heading-md text-ink"
            >
              <a
                [routerLink]="['/lancamentos', item.slug]"
                class="transition-colors duration-150 motion-reduce:transition-none hover:text-brand"
              >
                {{ item.nome }}
              </a>
            </h3>
          } @else if (headingLevel() === 'h4') {
            <h4
              appViewTransition="launch-title"
              [vtSlug]="item.slug"
              class="type-heading-md text-ink"
            >
              <a
                [routerLink]="['/lancamentos', item.slug]"
                class="transition-colors duration-150 motion-reduce:transition-none hover:text-brand"
              >
                {{ item.nome }}
              </a>
            </h4>
          } @else {
            <h2
              appViewTransition="launch-title"
              [vtSlug]="item.slug"
              class="type-heading-md text-ink"
            >
              <a
                [routerLink]="['/lancamentos', item.slug]"
                class="transition-colors duration-150 motion-reduce:transition-none hover:text-brand"
              >
                {{ item.nome }}
              </a>
            </h2>
          }
        </div>

        <dl
          class="grid grid-cols-1 gap-x-5 gap-y-2.5 border-t border-border-subtle pt-3 @[260px]:grid-cols-2"
        >
          <div class="space-y-0.5">
            <dt class="type-ui-meta text-ink-muted">Dormitórios</dt>
            <dd class="type-ui-label type-numeric text-ink">
              {{ item.quartos }}
            </dd>
          </div>
          <div class="space-y-0.5">
            <dt class="type-ui-meta text-ink-muted">Metragem</dt>
            <dd class="type-ui-label type-numeric text-ink">
              {{ item.metragem }}
            </dd>
          </div>
          @let entrega = item.entrega?.trim();
          <div [class]="entrega ? 'space-y-0.5' : '@[260px]:col-span-2 space-y-0.5'">
            <dt class="type-ui-meta text-ink-muted">
              {{ spec.label }}
            </dt>
            <dd
              [class]="
                spec.tabular ? 'type-ui-label type-numeric text-ink' : 'type-ui-label text-ink'
              "
            >
              {{ spec.value }}
            </dd>
          </div>
          @if (entrega) {
            <div class="space-y-0.5">
              <dt class="type-ui-meta text-ink-muted">Entrega</dt>
              <dd class="type-ui-label type-numeric text-ink">
                {{ entrega }}
              </dd>
            </div>
          }
        </dl>

        <div class="mt-auto flex items-center justify-between gap-2 pt-1">
          <app-editorial-link
            [routerLink]="['/lancamentos', item.slug]"
            label="Ver detalhes"
            [contextSuffix]="item.nome"
            tone="brand"
            [groupHoverArrow]="true"
          />
          <app-share-button
            class="inline-flex shrink-0"
            [title]="item.nome + ' — Terraço'"
            [text]="item.resumo"
            [url]="shareUrl()"
            [ariaLabel]="'Compartilhar ' + item.nome"
          />
        </div>
      </div>
    </article>
  `,
})
export class LaunchCardComponent {
  private readonly viewTransitionState = inject(ViewTransitionStateService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly launch = input.required<LancamentoSummary>();
  readonly headingLevel = input<'h2' | 'h3' | 'h4'>('h2');
  readonly priority = input<boolean>(false);
  readonly sizes = input<string>(
    '(max-width: 405px) 82vw, (max-width: 767px) 332px, (max-width: 1023px) 50vw, 33vw',
  );
  readonly cardId = input<string | null>(null);

  readonly thirdSpec = computed(() => resolveLaunchThirdSpec(this.launch()));
  readonly shareUrl = computed(() => buildLaunchShareUrl(this.launch().slug, this.isBrowser));

  readonly slides = computed<readonly [LaunchMediaItem, ...LaunchMediaItem[]]>(() => {
    const item = this.launch();
    const cover: LaunchMediaItem = {
      url: item.imagem,
      alt: item.imagemAlt,
      width: item.imagemWidth,
      height: item.imagemHeight,
    };
    const previews = item.galeriaPreview;
    if (!previews || previews.length === 0) {
      return [cover];
    }

    const seenUrls = new Set<string>([item.imagem.trim()]);
    const result: [LaunchMediaItem, ...LaunchMediaItem[]] = [cover];
    for (const media of previews) {
      const url = media.url?.trim();
      if (!url || seenUrls.has(url)) {
        continue;
      }
      seenUrls.add(url);
      result.push(media);
    }
    return result;
  });

  readonly hasCarousel = computed(() => this.slides().length > 1);

  readonly activeSlideIndex = linkedSignal<string, number>({
    source: () => this.launch().slug,
    computation: () => 0,
  });

  readonly activeSlide = computed<LaunchMediaItem>(() => {
    const list = this.slides();
    const index = this.activeSlideIndex();
    return list[index] ?? list[0];
  });

  onControlPointerDown(event: Event): void {
    event.stopPropagation();
  }

  onControlKeydown(event: Event): void {
    event.stopPropagation();
  }

  prevSlide(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.slides().length;
    if (total <= 1) {
      return;
    }
    this.activeSlideIndex.update((idx) => (idx - 1 + total) % total);
  }

  nextSlide(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.slides().length;
    if (total <= 1) {
      return;
    }
    this.activeSlideIndex.update((idx) => (idx + 1) % total);
  }

  activateTransition(): void {
    this.viewTransitionState.activate(this.launch().slug);
  }
}
