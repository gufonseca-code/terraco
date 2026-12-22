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
          <app-featured-launches />
        </div>
        <div id="descoberta-guiada" class="scroll-mt-20">
          @defer (on immediate; hydrate on viewport; hydrate on interaction; prefetch on idle) {
            <app-guided-discovery />
          } @placeholder {
            <section
              aria-labelledby="guided-discovery-placeholder-heading"
              class="min-h-[600px] border-t border-border-subtle bg-surface py-12 sm:min-h-[700px] sm:py-16 lg:min-h-[800px] lg:py-24"
            >
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div
                  class="min-h-[112px] max-w-2xl space-y-2 sm:min-h-[136px] sm:space-y-3 lg:min-h-[150px]"
                >
                  <h2
                    id="guided-discovery-placeholder-heading"
                    class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink"
                  >
                    Qual momento combina com você?
                  </h2>
                  <p class="text-body-sm font-normal leading-body text-ink-muted sm:text-body-md">
                    Combine objetivo, tipologia e região sem cadastro.
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  class="mt-7 min-h-[240px] divide-y divide-border-subtle border-y border-border-subtle sm:mt-9 sm:min-h-[280px] lg:mt-10 lg:min-h-[300px]"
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
                  class="mt-8 flex min-h-[112px] flex-col gap-2 border-t border-border-subtle pt-5 sm:mt-10 sm:min-h-[136px] sm:flex-row sm:items-center sm:justify-between lg:mt-12 lg:min-h-[150px]"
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
              class="min-h-[540px] bg-ink py-12 text-ink-inverse sm:min-h-[620px] sm:py-16 lg:min-h-[700px] lg:py-24"
            >
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div
                  class="grid min-h-[380px] gap-10 sm:min-h-[440px] lg:min-h-[500px] lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16"
                >
                  <div class="lg:col-span-5">
                    <h2
                      id="trust-concierge-placeholder-heading"
                      class="max-w-md font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink-inverse"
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
            class="min-h-[380px] scroll-mt-24 bg-canvas py-12 sm:min-h-[440px] sm:py-16 lg:min-h-[500px] lg:py-20"
          >
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div class="max-w-md space-y-3">
                <h2
                  id="next-journey-placeholder-heading"
                  class="font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-heading tracking-display-lg text-ink"
                >
                  Por onde seguir agora
                </h2>
                <p class="text-body-sm font-normal leading-body text-ink-muted sm:text-body-md">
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
