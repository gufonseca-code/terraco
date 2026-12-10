import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { LaunchDetailSkeletonComponent } from '../components/launches/launch-skeleton.component';
import { PrimeViewLandingComponent } from '../components/launches/prime-view-landing.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { NotFoundPageComponent } from './not-found.page';

@Component({
  selector: 'app-lancamento-detail-page',
  imports: [
    PageShellComponent,
    PrimeViewLandingComponent,
    LaunchDetailSkeletonComponent,
    NotFoundPageComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isLoading() && !item()) {
      <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
        <app-launch-detail-skeleton />
      </app-page-shell>
    } @else if (item(); as currentItem) {
      @boundary {
        <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
          <app-prime-view-landing [item]="currentItem" />
        </app-page-shell>
      } @error {
        <app-not-found-page />
      }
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
}
