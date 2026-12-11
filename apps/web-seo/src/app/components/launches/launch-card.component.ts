import { NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LAUNCH_CARD_DEFAULT_SIZES, terracoImageSrcset } from '../../app.config';
import { type LancamentoSummary, buildLaunchShareUrl, formatCurrencyBRL } from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { ShareButtonComponent } from '../shared/share-button.component';
import {
  ViewTransitionDirective,
  ViewTransitionStateService,
} from '../shared/view-transition.directive';
import { FavoriteButtonComponent } from './favorite-button.component';

export const HOME_LEAD_IMAGE_SIZES =
  '(max-width: 639px) 320px, (max-width: 1023px) calc(100vw - 48px), 588px';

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
    <article [attr.id]="cardId()" class="terraco-reveal-delay group flex h-full flex-col">
      <div class="relative aspect-[16/10] rounded-lg bg-surface">
        <a
          [routerLink]="['/lancamentos', item.slug]"
          class="relative z-[1] block h-full w-full rounded-lg"
          [attr.aria-label]="'Conhecer ' + item.nome"
        >
          @if (renderImage()) {
            @let srcset = coverSrcset();
            <span
              [class.terraco-skeleton]="!coverImg.loaded()"
              class="relative block h-full w-full overflow-hidden rounded-lg"
            >
              <img
                #coverImg="appImageLoaded"
                appImageLoaded
                [appImageLoadedKey]="item.slug"
                data-testid="lancamentos-cover-image"
                [attr.data-slug]="item.slug"
                [ngSrc]="item.imagem"
                [ngSrcset]="srcset!"
                [disableOptimizedSrcset]="!srcset"
                [sizes]="sizes()"
                [alt]="item.imagemAlt"
                fill
                [priority]="priority()"
                appViewTransition="launch-image"
                [vtSlug]="item.slug"
                class="terraco-media-zoom h-full w-full object-cover object-center group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
              />
            </span>
          } @else {
            <span
              class="terraco-skeleton relative block h-full w-full overflow-hidden rounded-lg"
              aria-hidden="true"
            ></span>
          }
        </a>

        <div class="absolute top-3 right-3 z-10 flex items-center gap-2">
          <app-favorite-button [slug]="item.slug" [nome]="item.nome" />
        </div>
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
  readonly renderImage = input<boolean>(true);
  readonly sizes = input<string>(LAUNCH_CARD_DEFAULT_SIZES);
  readonly cardId = input<string | null>(null);

  readonly coverSrcset = computed(() => terracoImageSrcset(this.launch().imagem));
  readonly thirdSpec = computed(() => resolveLaunchThirdSpec(this.launch()));
  readonly shareUrl = computed(() => buildLaunchShareUrl(this.launch().slug, this.isBrowser));

  activateTransition(): void {
    this.viewTransitionState.activate(this.launch().slug);
  }
}
