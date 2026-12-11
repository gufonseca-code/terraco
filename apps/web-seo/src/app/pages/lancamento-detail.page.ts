import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { LaunchDetailSkeletonComponent } from '../components/launches/launch-skeleton.component';
import { PrimeViewLandingComponent } from '../components/launches/prime-view-landing.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { LancamentosService } from '../core/lancamentos.service';
import { LiveAnnouncerService } from '../core/live-announcer.service';
import { SeoService } from '../core/seo.service';
import { NotFoundPageComponent } from './not-found.page';
import { TransientErrorPageComponent } from './transient-error.page';

@Component({
  selector: 'app-lancamento-detail-page',
  imports: [
    PageShellComponent,
    PrimeViewLandingComponent,
    LaunchDetailSkeletonComponent,
    NotFoundPageComponent,
    TransientErrorPageComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isLoading() && !item()) {
      <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
        <app-launch-detail-skeleton />
      </app-page-shell>
    } @else if (isError()) {
      <app-transient-error-page [retrying]="isLoading()" (retry)="retry()" />
    } @else if (item(); as currentItem) {
      @for (attempt of [boundaryAttempt()]; track attempt) {
        @boundary {
          <app-page-shell mainClass="flex min-h-dvh flex-1 flex-col">
            <app-prime-view-landing [item]="currentItem" />
          </app-page-shell>
        } @error {
          <app-transient-error-page [retrying]="isLoading()" (retry)="retry()" />
        }
      }
    } @else {
      <app-not-found-page />
    }
  `,
})
export class LancamentoDetailPageComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly seoService = inject(SeoService);
  private wasShowingLoading = false;

  readonly isLoading = this.lancamentosService.isLoadingDetail;
  readonly boundaryAttempt = signal<number>(0);

  readonly slug = input<string>('');

  readonly item = computed(() => this.lancamentosService.getBySlug(this.slug()));
  readonly detailStatus = computed(
    () => this.lancamentosService.getDetailStatus?.(this.slug()) ?? 'idle',
  );
  readonly isError = computed(() => this.detailStatus() === 'error');

  constructor() {
    effect(() => {
      const showing = this.isLoading() && !this.item();
      if (showing && !this.wasShowingLoading) {
        this.liveAnnouncer.announce('Carregando detalhes do lançamento.');
      }
      this.wasShowingLoading = showing;
    });

    effect(() => {
      const current = this.item();
      if (current) {
        this.seoService.updateLancamentoDetailMeta(current);
      } else if (this.isError()) {
        this.seoService.updateTransientErrorMeta?.();
      } else if (!this.isLoading()) {
        this.seoService.updateNotFoundMeta();
      }
    });
  }

  retry(): void {
    this.boundaryAttempt.update((n) => n + 1);
    void this.lancamentosService.retryBySlug?.(this.slug());
  }
}
