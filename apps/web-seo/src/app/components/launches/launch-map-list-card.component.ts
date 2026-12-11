import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type LancamentoSummary, formatCurrencyBRL } from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { FavoriteButtonComponent } from './favorite-button.component';

@Component({
  selector: 'app-launch-map-list-card',
  imports: [
    NgOptimizedImage,
    RouterLink,
    EditorialLinkComponent,
    FavoriteButtonComponent,
    M3ButtonDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    @let item = launch();
    <article
      [attr.data-map-card-slug]="item.slug"
      [attr.data-selected]="selected() ? 'true' : null"
      (mouseenter)="hovered.emit(item.slug)"
      (mouseleave)="hovered.emit(null)"
      (focusin)="hovered.emit(item.slug)"
      (focusout)="hovered.emit(null)"
      class="group flex h-full flex-col gap-2.5 rounded-lg p-3 transition-colors duration-150 motion-reduce:transition-none lg:flex-row lg:gap-4 lg:p-3.5"
      [class]="
        selected()
          ? 'bg-action-soft/35 ring-2 ring-inset ring-action'
          : highlighted()
            ? 'bg-surface/60 ring-1 ring-inset ring-action/60'
            : 'bg-transparent ring-1 ring-inset ring-border-subtle hover:bg-surface/40 hover:ring-border-strong'
      "
    >
      <div
        class="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-md bg-surface lg:aspect-auto lg:h-auto lg:w-44"
      >
        <a
          [routerLink]="['/lancamentos', item.slug]"
          [attr.aria-label]="'Conhecer ' + item.nome"
          class="relative block h-full w-full"
        >
          <img
            [ngSrc]="item.imagem"
            ngSrcset="400w, 640w"
            sizes="(max-width: 1023px) calc(100vw - 48px), 176px"
            [alt]="item.imagemAlt"
            fill
            class="terraco-media-zoom h-full w-full object-cover object-center group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
          />
        </a>
        <div class="absolute top-2.5 right-2.5 z-10">
          <app-favorite-button [slug]="item.slug" [nome]="item.nome" />
        </div>
      </div>

      <div class="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="type-ui-meta text-ink-muted">{{ item.bairro }}, {{ item.cidade }}</span>
            @if (item.badge) {
              <span
                class="type-ui-micro inline-flex items-center rounded-pill bg-success-bg px-2.5 py-0.5 font-medium text-success-fg"
              >
                {{ item.badge }}
              </span>
            }
          </div>

          <h2 class="type-heading-md text-ink">
            <a
              [routerLink]="['/lancamentos', item.slug]"
              class="transition-colors duration-150 motion-reduce:transition-none hover:text-brand"
            >
              {{ item.nome }}
            </a>
          </h2>

          <p class="type-ui-meta text-ink-muted">
            {{ item.metragem }}
          </p>
        </div>

        <div
          class="mt-2.5 flex flex-wrap items-end justify-between gap-2 border-t border-border-subtle pt-2.5 lg:mt-4 lg:gap-3 lg:pt-3"
        >
          <div>
            @if (item.precoAPartirDe) {
              <span class="type-ui-micro block uppercase tracking-wider text-ink-muted">
                A partir de
              </span>
              <span class="type-ui-label type-numeric font-bold text-ink">
                {{ formatPrice(item.precoAPartirDe) }}
              </span>
            } @else {
              <span class="type-ui-label text-ink">Sob consulta</span>
            }
          </div>

          <div class="flex items-center gap-2">
            @if (item.geo) {
              <button
                type="button"
                appM3Button
                variant="ghost"
                [active]="selected()"
                (click)="selectedOnMap.emit(item.slug)"
                [attr.aria-pressed]="selected()"
                [attr.aria-label]="'Destacar ' + item.nome + ' no mapa'"
                class="type-ui-meta inline-flex min-h-[44px] items-center gap-1.5 rounded-pill px-3 py-1 lg:min-h-[36px]"
              >
                <app-icon name="map-pin" svgClass="h-3.5 w-3.5 shrink-0" />
                <span>No mapa</span>
              </button>
            }

            <app-editorial-link
              [routerLink]="['/lancamentos', item.slug]"
              label="Ver detalhes"
              [contextSuffix]="item.nome"
              tone="brand"
              size="sm"
              [groupHoverArrow]="true"
            />
          </div>
        </div>
      </div>
    </article>
  `,
})
export class LaunchMapListCardComponent {
  readonly launch = input.required<LancamentoSummary>();
  readonly selected = input<boolean>(false);
  readonly highlighted = input<boolean>(false);

  readonly selectedOnMap = output<string>();
  readonly hovered = output<string | null>();

  formatPrice(value: number): string {
    return formatCurrencyBRL(value);
  }
}
