import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-launch-card-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full',
  },
  template: `
    <article
      role="status"
      aria-busy="true"
      aria-label="Carregando lançamento"
      animate.enter="terraco-reveal"
      animate.leave="terraco-chip-leave"
      class="flex flex-col gap-3.5"
    >
      <div aria-hidden="true" class="terraco-skeleton aspect-[16/10] w-full rounded-lg"></div>

      <div aria-hidden="true" class="space-y-2">
        <div class="terraco-skeleton h-3.5 w-32 rounded-sm"></div>
        <div class="terraco-skeleton h-6 w-44 rounded-sm"></div>
      </div>

      <div
        aria-hidden="true"
        class="grid grid-cols-2 gap-x-5 gap-y-2.5 border-t border-border-subtle pt-3"
      >
        <div class="space-y-1.5">
          <div class="terraco-skeleton h-3 w-20 rounded-sm"></div>
          <div class="terraco-skeleton h-4 w-24 rounded-sm"></div>
        </div>
        <div class="space-y-1.5">
          <div class="terraco-skeleton h-3 w-16 rounded-sm"></div>
          <div class="terraco-skeleton h-4 w-24 rounded-sm"></div>
        </div>
      </div>
    </article>
  `,
})
export class LaunchCardSkeletonComponent {}

@Component({
  selector: 'app-launch-detail-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      role="status"
      aria-busy="true"
      aria-label="Carregando lançamento"
      animate.enter="terraco-reveal"
      animate.leave="terraco-chip-leave"
      class="flex flex-1 flex-col justify-start bg-canvas pt-3 pb-6 sm:pt-7 sm:pb-10 lg:pt-10 lg:pb-12"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          aria-hidden="true"
          class="mb-2.5 flex min-h-[44px] flex-wrap items-center justify-between gap-3 sm:mb-5"
        >
          <div class="terraco-skeleton h-3.5 w-48 rounded-pill"></div>
          <div class="terraco-skeleton hidden h-3.5 w-28 rounded-pill sm:block"></div>
        </div>

        <div
          aria-hidden="true"
          class="grid gap-3.5 sm:gap-7 lg:grid-cols-12 lg:items-center lg:gap-10 xl:gap-12"
        >
          <!-- Mosaico fotográfico protagonista -->
          <div class="lg:col-span-7">
            <div class="grid gap-3 lg:grid-cols-12">
              <div
                class="terraco-skeleton aspect-[2/1] w-full rounded-lg sm:aspect-[16/10] lg:col-span-9"
              ></div>

              <div class="hidden lg:col-span-3 lg:flex lg:flex-col lg:gap-3">
                <div class="terraco-skeleton flex-1 rounded-md"></div>
                <div class="terraco-skeleton flex-1 rounded-md"></div>
              </div>
            </div>
          </div>

          <!-- Painel editorial open-canvas -->
          <div class="flex min-w-0 flex-col gap-3 sm:gap-4 lg:col-span-5">
            <div class="space-y-2">
              <div class="flex items-center gap-2.5">
                <div class="terraco-skeleton h-4 w-28 rounded-pill"></div>
                <div class="terraco-skeleton h-5 w-20 rounded-pill"></div>
              </div>
              <div class="terraco-skeleton h-9 w-3/4 rounded-md"></div>
              <div class="terraco-skeleton h-4 w-2/3 rounded-pill"></div>
            </div>

            <div
              class="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border-subtle py-3.5 sm:gap-x-6 sm:gap-y-4 sm:py-4"
            >
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-16 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-28 rounded-pill"></div>
              </div>
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-16 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-24 rounded-pill"></div>
              </div>
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-14 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-24 rounded-pill"></div>
              </div>
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-20 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-20 rounded-pill"></div>
              </div>
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-14 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-24 rounded-pill"></div>
              </div>
              <div class="space-y-1.5">
                <div class="terraco-skeleton h-3 w-12 rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-24 rounded-pill"></div>
              </div>
            </div>

            <div>
              <div class="terraco-skeleton h-[46px] w-full rounded-pill sm:h-[48px]"></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class LaunchDetailSkeletonComponent {}
