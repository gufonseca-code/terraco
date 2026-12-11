import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { LancamentosService, LiveAnnouncerService, ScrollRevealDirective } from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { InlineErrorRecoveryComponent } from '../shared/inline-error-recovery.component';
import { HOME_LEAD_IMAGE_SIZES, LaunchCardComponent } from './launch-card.component';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

const MAX_HOME_FEATURED_LAUNCHES = 6;

/**
 * Curated launches section on the Home page that provides direct internal links
 * to `/lancamentos/:slug` and `/lancamentos` without duplicating the full catalog explorer.
 */
@Component({
  selector: 'app-featured-launches',
  imports: [
    EditorialLinkComponent,
    InlineErrorRecoveryComponent,
    LaunchCardComponent,
    LaunchCardSkeletonComponent,
    ScrollRevealDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (listError() && featuredLaunches().length === 0) {
      <section
        id="lancamentos-selecionados"
        aria-labelledby="featured-launches-heading"
        class="border-t border-border-subtle bg-canvas pt-6 pb-12 sm:py-14 lg:py-20"
      >
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <h2 id="featured-launches-heading" class="max-w-2xl type-display-lg text-ink">
              Lançamentos selecionados em BH
            </h2>

            <app-editorial-link
              label="Ver catálogo completo"
              routerLink="/lancamentos"
              tone="ink"
              size="md"
              class="shrink-0"
            />
          </div>

          <app-inline-error-recovery
            class="mt-6 sm:mt-8"
            [compact]="true"
            cardTestId="featured-launches-error-recovery"
            heading="Não foi possível carregar os lançamentos agora"
            headingLevel="h3"
            message="Nossos dados estão temporariamente indisponíveis. Tente novamente em instantes para ver os lançamentos selecionados em Belo Horizonte."
            [retrying]="isLoading()"
            (retry)="retryLaunches()"
          />
        </div>
      </section>
    } @else if (isLoading() && featuredLaunches().length === 0) {
      <section
        id="lancamentos-selecionados"
        aria-labelledby="featured-launches-heading"
        class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-24"
      >
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 id="featured-launches-heading" class="max-w-2xl type-display-lg text-ink">
            Lançamentos selecionados em BH
          </h2>

          <div
            aria-hidden="true"
            class="mt-6 grid gap-6 sm:mt-8 lg:mt-10 lg:grid-cols-12 lg:items-center lg:gap-10"
          >
            <div class="lg:col-span-7">
              <div class="terraco-skeleton aspect-[16/10] w-full rounded-lg"></div>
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

          <div
            class="terraco-no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto border-t border-border-subtle px-4 pt-8 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:mt-10 md:grid md:grid-cols-2 md:gap-8 md:overflow-visible md:px-0 md:pb-0 lg:mt-12 lg:pt-10"
          >
            <app-launch-card-skeleton
              class="w-[82vw] max-w-[332px] shrink-0 snap-start md:w-auto md:max-w-none"
            />
            <app-launch-card-skeleton
              class="w-[82vw] max-w-[332px] shrink-0 snap-start md:w-auto md:max-w-none"
            />
          </div>
        </div>
      </section>
    } @else if (featuredLaunches().length > 0) {
      <section
        id="lancamentos-selecionados"
        aria-labelledby="featured-launches-heading"
        class="border-t border-border-subtle bg-canvas pt-6 pb-12 sm:py-14 lg:py-20"
      >
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <h2 id="featured-launches-heading" class="max-w-2xl type-display-lg text-ink">
              Lançamentos selecionados em BH
            </h2>

            <app-editorial-link
              label="Ver catálogo completo"
              routerLink="/lancamentos"
              tone="ink"
              size="md"
              class="shrink-0"
            />
          </div>

          @if (leadLaunch(); as lead) {
            <div class="mt-5 sm:mt-8 lg:hidden">
              <app-launch-card
                [launch]="lead"
                headingLevel="h3"
                [priority]="true"
                [sizes]="leadImageSizes"
              />
            </div>
          }

          @if (secondaryLaunches().length > 0) {
            <div
              appScrollReveal
              [class]="
                secondaryLaunches().length >= 3
                  ? 'terraco-no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto border-t border-border-subtle px-4 pt-8 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:mt-10 md:grid md:grid-cols-2 md:gap-8 md:overflow-visible md:px-0 md:pt-10 md:pb-0 lg:mt-8 lg:grid-cols-3 lg:border-t-0 lg:pt-0'
                  : 'terraco-no-scrollbar -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto border-t border-border-subtle px-4 pt-8 pb-2 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:mx-0 md:mt-10 md:grid md:grid-cols-2 md:gap-8 md:overflow-visible md:px-0 md:pt-10 md:pb-0 lg:mt-8 lg:border-t-0 lg:pt-0'
              "
            >
              @for (launch of secondaryLaunches(); track launch.slug) {
                <app-launch-card
                  [launch]="launch"
                  headingLevel="h3"
                  class="w-[82vw] max-w-[332px] shrink-0 snap-start md:w-auto md:max-w-none"
                />
              }
            </div>
          }
        </div>
      </section>
    }
  `,
})
export class FeaturedLaunchesComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private wasShowingLoading = false;

  readonly leadImageSizes = HOME_LEAD_IMAGE_SIZES;

  readonly isLoading = computed<boolean>(() => this.lancamentosService.isLoadingList?.() ?? false);
  readonly listError = computed<boolean>(() => this.lancamentosService.listError?.() ?? false);
  readonly featuredLaunches = computed(() =>
    this.lancamentosService.lancamentos().slice(0, MAX_HOME_FEATURED_LAUNCHES),
  );
  readonly leadLaunch = computed(() => this.featuredLaunches()[0] ?? null);
  readonly secondaryLaunches = computed(() => this.featuredLaunches().slice(1));

  constructor() {
    effect(() => {
      const showing = !this.listError() && this.isLoading() && this.featuredLaunches().length === 0;
      if (showing && !this.wasShowingLoading) {
        this.liveAnnouncer.announce('Carregando lançamentos selecionados.');
      }
      this.wasShowingLoading = showing;
    });
  }

  retryLaunches(): void {
    void this.lancamentosService.retryList?.();
  }
}
