import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GuidedDiscoveryComponent } from '../components/hero/guided-discovery.component';
import { HeroSearchComponent } from '../components/hero/hero-search.component';
import { TrustConciergeComponent } from '../components/hero/trust-concierge.component';
import { FeaturedLaunchesComponent } from '../components/launches/featured-launches.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { SeoService } from '../core/seo.service';

@Component({
  selector: 'app-home-page',
  imports: [
    PageShellComponent,
    HeroSearchComponent,
    GuidedDiscoveryComponent,
    FeaturedLaunchesComponent,
    TrustConciergeComponent,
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
    </app-page-shell>
  `,
})
export class HomePageComponent {
  private readonly seoService = inject(SeoService);

  constructor() {
    this.seoService.updateHomeMeta();
  }
}
