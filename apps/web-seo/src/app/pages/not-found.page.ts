import { isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  RESPONSE_INIT,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import {
  type JourneyDestination,
  NextJourneyComponent,
} from '../components/shared/next-journey.component';
import { SeoService } from '../core/seo.service';

const NOT_FOUND_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Ver lançamentos em BH',
    description: 'Explore os empreendimentos disponíveis com plantas e condições abertas.',
    actionLabel: 'Abrir catálogo',
    route: '/lancamentos',
  },
  {
    title: 'Voltar para o início',
    description: 'Use a busca rápida por bairro ou lançamento direto da página inicial.',
    actionLabel: 'Ir para a Home',
    route: '/',
  },
  {
    title: 'Guias de bairros em BH',
    description: 'Conheça mobilidade, rotina e lançamentos nos principais bairros.',
    actionLabel: 'Explorar bairros',
    route: '/bairros',
  },
];

@Component({
  selector: 'app-not-found-content',
  imports: [RouterLink, M3ButtonDirective, NextJourneyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-1 flex-col',
  },
  template: `
    <div class="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div class="terraco-reveal max-w-md space-y-4">
        <h1
          class="font-display text-[clamp(2.25rem,4.5vw,3.25rem)] font-medium leading-[1.06] tracking-[-0.03em] text-ink"
        >
          404
        </h1>
        <h2 class="text-base font-normal leading-[1.55] text-ink-muted">
          Esta página não foi encontrada.
        </h2>
        <div class="pt-4">
          <a
            routerLink="/lancamentos"
            appM3Button
            variant="brand"
            class="inline-flex min-h-[44px] items-center justify-center rounded-pill px-6 py-3 text-[15px] leading-[1.35]"
          >
            Ver lançamentos
          </a>
        </div>
      </div>
    </div>

    <app-next-journey heading="Continue navegando" [destinations]="destinations" />
  `,
})
export class NotFoundContentComponent {
  readonly destinations = NOT_FOUND_DESTINATIONS;
}

@Component({
  selector: 'app-not-found-page',
  imports: [PageShellComponent, NotFoundContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell>
      <app-not-found-content />
    </app-page-shell>
  `,
})
export class NotFoundPageComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly seoService = inject(SeoService);

  constructor() {
    if (isPlatformServer(this.platformId) && this.responseInit) {
      this.responseInit.status = 404;
      this.responseInit.statusText = 'Not Found';
    }
    this.seoService.updateNotFoundMeta();
  }
}
