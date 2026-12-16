import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { LaunchDetailSkeletonComponent } from '../components/launches/launch-skeleton.component';
import { PrimeViewLandingComponent } from '../components/launches/prime-view-landing.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { ErrorStateComponent } from '../components/shared/error-state.component';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { NotFoundPageComponent } from './not-found.page';

@Component({
  selector: 'app-lancamento-detail-page',
  imports: [
    NavbarComponent,
    PrimeViewLandingComponent,
    LaunchDetailSkeletonComponent,
    ErrorStateComponent,
    FooterComponent,
    NotFoundPageComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isLoading() && !item()) {
      <div class="flex min-h-dvh flex-col bg-canvas">
        <app-navbar />
        <main
          id="main-content"
          tabindex="-1"
          class="flex min-h-dvh flex-1 flex-col scroll-mt-[58px]"
        >
          <app-launch-detail-skeleton />
        </main>
        <app-footer />
      </div>
    } @else if (item(); as currentItem) {
      <div class="flex min-h-dvh flex-col bg-canvas">
        <app-navbar />
        <main
          id="main-content"
          tabindex="-1"
          class="flex min-h-dvh flex-1 flex-col scroll-mt-[58px]"
        >
          @boundary {
            <app-prime-view-landing [item]="currentItem" />
          } @error {
            <app-error-state
              title="Não foi possível carregar este lançamento"
              description="Houve uma falha temporária ao exibir os detalhes do empreendimento. Tente novamente ou continue explorando BH."
              (retry)="onRetry($reset)"
            />
          }
        </main>
        <app-footer />
      </div>
    } @else {
      <app-not-found-page />
    }
  `,
})
export class LancamentoDetailPageComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly seoService = inject(SeoService);

  readonly isLoading = this.lancamentosService.isLoadingDetail;

  readonly slug = input<string>('');

  readonly item = computed(() => this.lancamentosService.getBySlug(this.slug()));

  constructor() {
    effect(() => {
      const current = this.item();
      if (current) {
        this.seoService.updateLancamentoDetailMeta(current);
      } else if (!this.isLoading()) {
        this.seoService.updateNotFoundMeta();
      }
    });
  }

  onRetry(reset: () => void): void {
    reset();
    const currentSlug = this.slug();
    if (currentSlug) {
      void this.lancamentosService.loadBySlug(currentSlug);
    }
  }
}
