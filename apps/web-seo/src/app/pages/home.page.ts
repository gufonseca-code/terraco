import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GuidedDiscoveryComponent } from '../components/hero/guided-discovery.component';
import { HeroSearchComponent } from '../components/hero/hero-search.component';
import { TrustConciergeComponent } from '../components/hero/trust-concierge.component';
import { FeaturedLaunchesComponent } from '../components/launches/featured-launches.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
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
    PageShellComponent,
    HeroSearchComponent,
    GuidedDiscoveryComponent,
    FeaturedLaunchesComponent,
    TrustConciergeComponent,
    NextJourneyComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell [animateLogo]="true">
      <app-hero-search />
      <app-featured-launches />
      @defer (on immediate; hydrate on viewport; hydrate on interaction) {
        <app-guided-discovery />
      }
      @defer (on immediate; hydrate on viewport) {
        <app-trust-concierge />
      }
      @defer (on immediate; hydrate on viewport; hydrate on interaction) {
        <app-next-journey
          heading="Por onde seguir agora"
          subtitle="Escolha um dos caminhos abaixo para continuar sua pesquisa em Belo Horizonte."
          variant="editorial"
          [destinations]="nextDestinations"
        />
      }
    </app-page-shell>
  `,
})
export class HomePageComponent {
  private readonly seoService = inject(SeoService);
  readonly nextDestinations = HOME_NEXT_DESTINATIONS;

  constructor() {
    this.seoService.updateHomeMeta();
  }
}
