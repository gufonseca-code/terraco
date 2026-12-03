import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LancamentosService, ScrollRevealDirective } from '../../core';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchCardSkeletonComponent } from './launch-skeleton.component';

const MAX_HOME_FEATURED_LAUNCHES = 6;

/**
 * Curated launches section on the Home page that provides direct internal links
 * to `/lancamentos/:slug` and `/lancamentos` without duplicating the full catalog explorer.
 */
@Component({
  selector: 'app-featured-launches',
  imports: [
    RouterLink,
    LaunchCardComponent,
    LaunchCardSkeletonComponent,
    ScrollRevealDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isLoading() && featuredLaunches().length === 0) {
      <section
        id="lancamentos-selecionados"
        aria-labelledby="featured-launches-heading"
        class="border-t border-border-subtle bg-canvas py-12 sm:py-16 lg:py-24 scroll-mt-20"
      >
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2
            id="featured-launches-heading"
            class="max-w-2xl font-display text-[clamp(1.75rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking-[-0.025em] text-ink"
          >
            Lançamentos selecionados em BH
          </h2>

          <div
            aria-hidden="true"
            class="mt-6 grid gap-6 sm:mt-8 lg:mt-10 lg:grid-cols-12 lg:items-center lg:gap-10"
          >
            <div class="lg:col-span-7">
              <div
                class="terraco-skeleton aspect-[16/10] w-full rounded-[20px]"
              ></div>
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
        class="border-t border-border-subtle bg-canvas pt-6 pb-12 sm:py-14 lg:py-20 scroll-mt-20"
      >
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6"
          >
            <h2
              id="featured-launches-heading"
              class="max-w-2xl font-display text-[clamp(1.625rem,3vw,2.25rem)] font-medium not-italic leading-[1.1] tracking-[-0.025em] text-ink"
            >
              Lançamentos selecionados em BH
            </h2>

            <a
              routerLink="/lancamentos"
              class="terraco-link-editorial inline-flex min-h-[40px] w-fit shrink-0 items-center gap-1.5 text-[14px] font-medium leading-[1.35] text-ink hover:text-action-hover focus-visible:text-action-hover"
            >
              <span>Ver catálogo completo</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="terraco-link-arrow h-4 w-4 shrink-0"
              >
                <path d="M4.5 10h11" />
                <path d="m11 5.5 4.5 4.5-4.5 4.5" />
              </svg>
            </a>
          </div>

          @if (leadLaunch(); as lead) {
            <div class="mt-5 sm:mt-8 lg:hidden">
              <app-launch-card
                [launch]="lead"
                headingLevel="h3"
                [priority]="true"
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

          <div
            class="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-ink-muted sm:mt-10 lg:mt-12"
          >
            <span>Em dúvida por onde começar?</span>
            <a
              href="#descoberta-guiada"
              (click)="scrollToGuidedDiscovery($event)"
              class="terraco-link-editorial inline-flex min-h-[44px] items-center gap-1.5 font-medium text-brand hover:text-brand-hover focus-visible:text-brand-hover"
            >
              <span>Descubra pelo seu momento</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="terraco-link-arrow h-4 w-4 shrink-0"
              >
                <path d="M4.5 10h11" />
                <path d="m11 5.5 4.5 4.5-4.5 4.5" />
              </svg>
            </a>
          </div>
        </div>
      </section>
    }
  `,
})
export class FeaturedLaunchesComponent {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly lancamentosService = inject(LancamentosService);

  readonly isLoading = this.lancamentosService.isLoadingList;
  readonly featuredLaunches = computed(() =>
    this.lancamentosService.lancamentos().slice(0, MAX_HOME_FEATURED_LAUNCHES),
  );
  readonly leadLaunch = computed(() => this.featuredLaunches()[0] ?? null);
  readonly secondaryLaunches = computed(() =>
    this.featuredLaunches().slice(1),
  );

  scrollToGuidedDiscovery(event: MouseEvent): void {
    event.preventDefault();
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const target = this.document.getElementById('descoberta-guiada');
    if (!target) {
      return;
    }

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    target.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }
}
