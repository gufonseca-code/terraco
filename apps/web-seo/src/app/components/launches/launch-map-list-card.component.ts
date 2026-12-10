import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type LancamentoSummary, formatCurrencyBRL } from '../../core';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { FavoriteButtonComponent } from './favorite-button.component';

@Component({
  selector: 'app-launch-map-list-card',
  imports: [RouterLink, FavoriteButtonComponent, TerracoIconComponent],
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
      class="group flex flex-col gap-4 rounded-lg bg-surface-container-lowest p-3.5 shadow-card transition-colors duration-150 motion-reduce:transition-none sm:flex-row"
      [class]="
        selected()
          ? 'border-2 border-action'
          : highlighted()
            ? 'border border-action/60'
            : 'border border-border-subtle hover:border-border-strong'
      "
    >
      <div
        class="relative h-44 w-full shrink-0 overflow-hidden rounded-md bg-surface sm:h-auto sm:w-44"
      >
        <a
          [routerLink]="['/lancamentos', item.slug]"
          [attr.aria-label]="'Conhecer ' + item.nome"
          class="block h-full w-full"
        >
          <img
            [src]="item.imagem"
            [alt]="item.imagemAlt"
            [width]="item.imagemWidth"
            [height]="item.imagemHeight"
            loading="lazy"
            class="h-full w-full object-cover object-center transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
        </a>
        <div class="absolute top-2.5 right-2.5 z-10">
          <app-favorite-button [slug]="item.slug" [nome]="item.nome" />
        </div>
      </div>

      <div class="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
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
          class="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border-subtle pt-3"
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

          <div class="flex items-center gap-3">
            @if (item.geo) {
              <button
                type="button"
                (click)="selectedOnMap.emit(item.slug)"
                [attr.aria-pressed]="selected()"
                [attr.aria-label]="'Destacar ' + item.nome + ' no mapa'"
                class="type-ui-meta inline-flex min-h-[44px] items-center gap-1 rounded-pill px-2.5 font-medium text-ink-muted transition-colors duration-150 motion-reduce:transition-none hover:bg-surface hover:text-ink lg:min-h-[32px]"
              >
                <app-icon name="map-pin" svgClass="h-3.5 w-3.5" />
                <span>No mapa</span>
              </button>
            }

            <a
              [routerLink]="['/lancamentos', item.slug]"
              class="type-ui-meta inline-flex min-h-[44px] items-center gap-1 font-medium transition-colors duration-150 motion-reduce:transition-none hover:underline lg:min-h-[32px]"
              [class]="selected() ? 'text-action' : 'text-ink-muted group-hover:text-ink'"
            >
              Ver detalhes
              <app-icon name="arrow-right" svgClass="h-3.5 w-3.5" />
            </a>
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
