import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type JourneyDestination, NextJourneyComponent } from './next-journey.component';

export const DEFAULT_PAGE_ERROR_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Ver lançamentos em BH',
    description: 'Explore os empreendimentos disponíveis com plantas e valores de referência.',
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
  selector: 'app-page-error-fallback',
  imports: [RouterLink, NextJourneyComponent],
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
          {{ heading() }}
        </h1>
        <h2 class="font-sans text-base font-normal leading-[1.55] text-ink-muted">
          {{ message() }}
        </h2>
        <div class="pt-4">
          <a
            [routerLink]="primaryActionRoute()"
            class="terraco-btn terraco-btn-moss inline-flex min-h-[44px] items-center justify-center rounded-pill bg-brand px-6 py-3 text-[15px] font-medium leading-[1.35] text-ink-inverse hover:bg-brand-hover"
          >
            {{ primaryActionLabel() }}
          </a>
        </div>
      </div>
    </div>

    <app-next-journey [heading]="journeyHeading()" [destinations]="destinations()" />
  `,
})
export class PageErrorFallbackComponent {
  readonly heading = input<string>('404');
  readonly message = input<string>('Esta página não foi encontrada.');
  readonly primaryActionLabel = input<string>('Ver lançamentos');
  readonly primaryActionRoute = input<string | readonly string[]>('/lancamentos');
  readonly journeyHeading = input<string>('Continue navegando');
  readonly destinations = input<readonly JourneyDestination[]>(DEFAULT_PAGE_ERROR_DESTINATIONS);
}
