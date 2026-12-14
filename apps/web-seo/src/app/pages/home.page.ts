import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GuidedDiscoveryComponent } from '../components/hero/guided-discovery.component';
import { HeroSearchComponent } from '../components/hero/hero-search.component';
import { TrustConciergeComponent } from '../components/hero/trust-concierge.component';
import { FeaturedLaunchesComponent } from '../components/launches/featured-launches.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import {
  type JourneyDestination,
  NextJourneyComponent,
} from '../components/shared/next-journey.component';
import { SeoService } from '../core/seo.service';

const HOME_NEXT_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Catálogo completo em BH',
    description: 'Filtre por bairro, tipologia e salve seus favoritos para comparar lado a lado.',
    actionLabel: 'Explorar lançamentos',
    route: '/lancamentos',
  },
  {
    title: 'Prime View no Estoril',
    description:
      '2 quartos com suíte, Garden e Coberturas Lineares a 2 minutos da Av. Barão Homem de Melo.',
    actionLabel: 'Conhecer lançamento',
    route: ['/lancamentos', 'prime-view'],
  },
  {
    title: 'Guias de bairros em BH',
    description:
      'Entenda mobilidade, serviços e perfil dos imóveis em Estoril, Prado, Santa Efigênia, Serrano e Buritis.',
    actionLabel: 'Explorar bairros',
    route: '/bairros',
  },
];

@Component({
  selector: 'app-home-page',
  imports: [
    NavbarComponent,
    HeroSearchComponent,
    GuidedDiscoveryComponent,
    FeaturedLaunchesComponent,
    TrustConciergeComponent,
    NextJourneyComponent,
    FooterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar [animateLogo]="true" />
      <main id="main-content" tabindex="-1" class="flex flex-1 flex-col scroll-mt-[58px]">
        <app-hero-search />
        <div id="lancamentos-selecionados" class="scroll-mt-20">
          @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
            <app-featured-launches />
          } @placeholder {
            <section
              aria-labelledby="featured-launches-placeholder-heading"
              class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-24"
              style="min-height: 700px;"
            >
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <h2
                  id="featured-launches-placeholder-heading"
                  class="max-w-2xl font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking[-0.025em] text-ink"
                >
                  Lançamentos selecionados em BH
                </h2>
                <div
                  aria-hidden="true"
                  class="mt-6 grid gap-6 sm:mt-8 lg:mt-10 lg:grid-cols-12 lg:items-center lg:gap-10"
                  style="min-height: 400px;"
                >
                  <div class="lg:col-span-7">
                    <div
                      class="terraco-skeleton aspect-[16/10] w-full rounded-[20px]"
                      style="height: 200px;"
                    ></div>
                  </div>
                  <div class="flex flex-col gap-4 lg:col-span-5">
                    <div class="space-y-2.5">
                      <div class="terraco-skeleton h-3.5 w-36 rounded-sm"></div>
                      <div class="terraco-skeleton h-8 w-52 rounded-sm"></div>
                      <div class="terraco-skeleton h-4 w-full rounded-sm"></div>
                    </div>
                    <div class="terraco-skeleton h-20 w-full rounded-sm"></div>
                    <div class="terraco-skeleton h-11 w-44 rounded-pill"></div>
                  </div>
                </div>
              </div>
            </section>
          }
        </div>
        <div id="descoberta-guiada" class="scroll-mt-20">
          @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
            <app-guided-discovery />
          } @placeholder {
            <section
              aria-labelledby="guided-discovery-placeholder-heading"
              class="border-t border-border-subtle bg-surface py-12 sm:py-16 lg:py-24"
              style="min-height: 800px;"
            >
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="max-w-2xl space-y-2 sm:space-y-3" style="min-height: 150px;">
                  <h2
                    id="guided-discovery-placeholder-heading"
                    class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking[-0.025em] text-ink"
                  >
                    Qual momento combina com você?
                  </h2>
                  <p class="text-[15px] font-normal leading-[1.55] text-ink-muted sm:text-[16px]">
                    Combine objetivo, tipologia e região sem cadastro.
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  class="mt-7 divide-y divide-border-subtle border-y border-border-subtle sm:mt-9 lg:mt-10"
                  style="min-height: 300px;"
                >
                  <div class="terraco-skeleton h-32 w-3/4 rounded-sm"></div>
                  <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                  <div class="terraco-skeleton h-32 w-2/3 rounded-sm mt-4"></div>
                  <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                  <div class="terraco-skeleton h-32 w-1/2 rounded-sm mt-4"></div>
                  <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                </div>
                <div
                  aria-hidden="true"
                  class="mt-8 flex flex-col gap-2 border-t border-border-subtle pt-5 sm:mt-10 sm:flex-row sm:items-center sm:justify-between lg:mt-12"
                  style="min-height: 150px;"
                >
                  <div class="terraco-skeleton h-12 w-1/2 rounded-sm"></div>
                  <div class="terraco-skeleton h-8 w-1/3 rounded-sm mt-2"></div>
                  <div class="terraco-skeleton h-8 w-1/4 rounded-sm mt-2"></div>
                </div>
              </div>
            </section>
          }
        </div>
        <div id="como-funciona" class="scroll-mt-24">
          @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
            <app-trust-concierge />
          } @placeholder {
            <section
              aria-labelledby="trust-concierge-placeholder-heading"
              class="bg-ink py-12 text-ink-inverse sm:py-16 lg:py-24"
              style="min-height: 700px;"
            >
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div
                  class="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16"
                  style="min-height: 500px;"
                >
                  <div class="lg:col-span-5">
                    <h2
                      id="trust-concierge-placeholder-heading"
                      class="max-w-md font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking[-0.025em] text-ink-inverse"
                    >
                      Atendimento claro em BH, no seu ritmo
                    </h2>
                    <div aria-hidden="true">
                      <div class="terraco-skeleton h-32 w-full rounded-sm mt-6"></div>
                      <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                      <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                      <div class="terraco-skeleton h-8 w-full rounded-sm mt-4"></div>
                    </div>
                  </div>
                  <div aria-hidden="true" class="lg:col-span-7">
                    <div class="terraco-skeleton h-16 w-2/3 rounded-sm mt-2"></div>
                    <div class="terraco-skeleton h-8 w-3/4 rounded-sm mt-2"></div>
                    <div class="terraco-skeleton h-8 w-1/2 rounded-sm mt-4"></div>
                    <div class="terraco-skeleton h-32 w-1/2 rounded-sm mt-4"></div>
                    <div class="terraco-skeleton h-16 w-1/3 rounded-sm mt-4"></div>
                  </div>
                </div>
              </div>
            </section>
          }
        </div>
        @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
          <app-next-journey
            heading="Por onde seguir agora"
            subtitle="Escolha um dos caminhos abaixo para continuar sua pesquisa em Belo Horizonte."
            variant="editorial"
            [destinations]="nextDestinations"
          />
        } @placeholder {
          <section
            id="next-journey-placeholder"
            aria-labelledby="next-journey-placeholder-heading"
            class="bg-canvas py-12 sm:py-16 lg:py-20 scroll-mt-24"
            style="min-height: 500px;"
          >
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div class="max-w-md space-y-3">
                <h2
                  id="next-journey-placeholder-heading"
                  class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking[-0.025em] text-ink"
                >
                  Por onde seguir agora
                </h2>
                <p class="text-[15px] font-normal leading-[1.55] text-ink-muted sm:text-[16px]">
                  Escolha um dos caminhos abaixo para continuar sua pesquisa em Belo Horizonte.
                </p>
              </div>
              <div aria-hidden="true">
                <div class="terraco-skeleton h-24 w-full rounded-sm mt-6"></div>
                <div class="terraco-skeleton h-8 w-1/2 rounded-sm mt-4"></div>
                <div class="terraco-skeleton h-48 w-full rounded-sm mt-8"></div>
              </div>
            </div>
          </section>
        }
      </main>
      <app-footer />
    </div>
  `,
})
export class HomePageComponent {
  private readonly seoService = inject(SeoService);
  readonly nextDestinations = HOME_NEXT_DESTINATIONS;

  constructor() {
    this.seoService.updateHomeMeta();
  }
}
