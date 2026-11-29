import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import {
  LaunchDetailSkeletonComponent,
} from '../components/launches/launch-skeleton.component';
import {
  PrimeViewLandingComponent,
} from '../components/launches/prime-view-landing.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { NotFoundPageComponent } from './not-found.page';

@Component({
  selector: 'app-lancamento-detail-page',
  imports: [
    NavbarComponent,
    PrimeViewLandingComponent,
    LaunchDetailSkeletonComponent,
    FooterComponent,
    NotFoundPageComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isLoading() && !item()) {
      <div class="flex min-h-dvh flex-col bg-canvas">
        <app-navbar />
        <main id="homepage" tabindex="-1" class="flex min-h-dvh flex-1 flex-col">
          <app-launch-detail-skeleton />
        </main>
        <app-footer />
      </div>
    } @else if (item(); as currentItem) {
      <div class="flex min-h-dvh flex-col bg-canvas">
        <app-navbar />
        <main id="homepage" tabindex="-1" class="flex min-h-dvh flex-1 flex-col">
          @boundary {
            <app-prime-view-landing [item]="currentItem" />
          } @error {
            <app-not-found-page />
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

  readonly item = computed(() =>
    this.lancamentosService.getBySlug(this.slug())
  );

  constructor() {
    effect(() => {
      const current = this.item();
      if (current) {
        this.seoService.updateLancamentoDetailMeta(current);
      } else {
        this.seoService.updateNotFoundMeta();
      }
    });
  }
}
