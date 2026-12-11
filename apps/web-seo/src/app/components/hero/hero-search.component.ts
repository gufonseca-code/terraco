import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { terracoImageSrcset } from '../../app.config';
import { BairrosService, LancamentosService, QUICK_NEIGHBORHOODS } from '../../core';
import { normalizeSearchText } from '../../core/format.utils';
import { FavoriteButtonComponent } from '../launches/favorite-button.component';
import { HOME_LEAD_IMAGE_SIZES, resolveLaunchThirdSpec } from '../launches/launch-card.component';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { M3ChipDirective } from '../shared/m3-tactile.directives';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { HeroSearchFormComponent } from './hero-search-form.component';

@Component({
  selector: 'app-hero-search',
  imports: [
    NgOptimizedImage,
    RouterLink,
    EditorialLinkComponent,
    ImageLoadedDirective,
    M3ChipDirective,
    ViewTransitionDirective,
    HeroSearchFormComponent,
    FavoriteButtonComponent,
  ],
  host: {
    class: 'block',
  },
  template: `
    <section
      aria-labelledby="hero-heading"
      class="bg-canvas pt-5 pb-6 sm:pt-8 sm:pb-10 lg:pt-10 lg:pb-14 xl:pt-12 xl:pb-16"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-10 xl:gap-12">
          <div class="space-y-4 sm:space-y-5 lg:col-span-6 lg:space-y-6">
            <div class="terraco-reveal space-y-3 sm:space-y-4">
              <h1
                id="hero-heading"
                appViewTransition="page-heading"
                class="max-w-[29rem] type-display-xl text-ink"
              >
                Seu próximo canto, sem burocracia.
              </h1>

              <p class="max-w-[44ch] type-body-md text-ink-muted">
                Plantas, valores e bairros de BH abertos para você comparar com calma.
              </p>
            </div>

            <div class="terraco-reveal-delay space-y-3">
              <app-hero-search-form />

              <nav
                aria-label="Atalhos de busca em BH"
                class="flex max-w-lg flex-wrap items-center gap-2"
              >
                @for (chip of quickNeighborhoodChips(); track chip.label) {
                  <a
                    appM3Chip
                    tone="light"
                    [routerLink]="chip.routerLink"
                    [queryParams]="chip.queryParams"
                    [attr.rel]="chip.rel"
                    [attr.aria-label]="'Buscar lançamentos em ' + chip.label"
                    class="inline-flex min-h-[44px] items-center px-3.5 py-1.5 type-ui-meta"
                  >
                    {{ chip.label }}
                  </a>
                }
                <a
                  appM3Chip
                  tone="light"
                  [routerLink]="['/lancamentos']"
                  [queryParams]="{ tipologia: '2 quartos' }"
                  rel="nofollow"
                  class="inline-flex min-h-[44px] items-center px-3.5 py-1.5 type-ui-meta"
                >
                  2 quartos
                </a>
                <span class="hidden px-1.5 sm:inline-flex">
                  <app-editorial-link
                    label="Ver lançamentos"
                    sectionJump="lancamentos-selecionados"
                    [sectionJumpFallback]="['/lancamentos']"
                    tone="ink"
                    size="sm"
                  />
                </span>
              </nav>
            </div>
          </div>

          @if (leadLaunch(); as lead) {
            @let leadSpec = leadThirdSpec();
            <article class="hidden lg:col-span-6 lg:block">
              <div
                [class.terraco-skeleton]="!heroLeadImg.loaded()"
                class="group relative aspect-[16/10] overflow-hidden rounded-lg bg-surface"
              >
                <a
                  [routerLink]="['/lancamentos', lead.slug]"
                  class="relative z-[1] block h-full w-full overflow-hidden rounded-lg"
                  [attr.aria-label]="'Conhecer ' + lead.nome"
                >
                  @let leadSrcset = leadImageSrcset();
                  <img
                    #heroLeadImg="appImageLoaded"
                    appImageLoaded
                    [appImageLoadedKey]="lead.slug"
                    data-testid="hero-lead-cover-image"
                    [attr.data-slug]="lead.slug"
                    [ngSrc]="lead.imagem"
                    [ngSrcset]="leadSrcset!"
                    [disableOptimizedSrcset]="!leadSrcset"
                    [sizes]="leadImageSizes"
                    [alt]="lead.imagemAlt"
                    fill
                    priority
                    class="terraco-media-zoom h-full w-full rounded-lg object-cover object-center group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
                  />
                </a>

                <div class="absolute top-3.5 right-3.5 z-10">
                  <app-favorite-button [slug]="lead.slug" [nome]="lead.nome" />
                </div>
              </div>

              <div class="mt-4 flex flex-col gap-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="type-ui-meta font-normal text-ink-muted">
                      {{ lead.bairro }}, {{ lead.cidade }}
                    </p>
                    @if (lead.badge) {
                      <span
                        class="inline-flex items-center rounded-pill bg-success-bg px-2.5 py-0.5 type-ui-meta text-success-fg"
                      >
                        {{ lead.badge }}
                      </span>
                    }
                  </div>

                  <app-editorial-link
                    [routerLink]="['/lancamentos', lead.slug]"
                    label="Ver detalhes"
                    [contextSuffix]="lead.nome"
                    tone="ink"
                    size="md"
                  />
                </div>

                <h2 class="type-heading-md text-ink">
                  <a
                    [routerLink]="['/lancamentos', lead.slug]"
                    class="transition-colors duration-150 motion-reduce:transition-none hover:text-action-hover"
                  >
                    {{ lead.nome }}
                  </a>
                </h2>

                <dl class="grid grid-cols-3 gap-4 border-t border-border-subtle pt-3">
                  <div class="space-y-0.5">
                    <dt class="type-ui-meta font-normal text-ink-muted">Dormitórios</dt>
                    <dd class="type-ui-label type-numeric text-ink">
                      {{ lead.quartos }}
                    </dd>
                  </div>
                  <div class="space-y-0.5">
                    <dt class="type-ui-meta font-normal text-ink-muted">Metragem</dt>
                    <dd class="type-ui-label type-numeric text-ink">
                      {{ lead.metragem }}
                    </dd>
                  </div>
                  @if (leadSpec) {
                    <div class="space-y-0.5">
                      <dt class="type-ui-meta font-normal text-ink-muted">
                        {{ leadSpec.label }}
                      </dt>
                      <dd
                        [class]="
                          leadSpec.tabular
                            ? 'type-ui-label type-numeric text-ink'
                            : 'type-ui-label text-ink'
                        "
                      >
                        {{ leadSpec.value }}
                      </dd>
                    </div>
                  }
                </dl>
              </div>
            </article>
          }
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSearchComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);

  readonly quickNeighborhoods = QUICK_NEIGHBORHOODS;
  readonly leadImageSizes = HOME_LEAD_IMAGE_SIZES;

  readonly quickNeighborhoodChips = computed(() => {
    const bairros = this.bairrosService.bairros();
    return this.quickNeighborhoods.map((label) => {
      const normalized = normalizeSearchText(label);
      const guide = bairros.find((item) => normalizeSearchText(item.nome) === normalized);
      if (guide) {
        return {
          label,
          routerLink: ['/bairros', guide.slug] as const,
          queryParams: null,
          rel: null,
        };
      }
      return {
        label,
        routerLink: ['/lancamentos'] as const,
        queryParams: { bairro: label },
        rel: 'nofollow',
      };
    });
  });

  readonly leadLaunch = computed(() => this.lancamentosService.lancamentos()[0] ?? null);
  readonly leadImageSrcset = computed(() => {
    const lead = this.leadLaunch();
    return lead ? terracoImageSrcset(lead.imagem) : undefined;
  });
  readonly leadThirdSpec = computed(() => {
    const lead = this.leadLaunch();
    return lead ? resolveLaunchThirdSpec(lead) : null;
  });
}
