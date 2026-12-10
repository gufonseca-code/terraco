import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-bairro-detail-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-1 flex-col',
  },
  template: `
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando guia do bairro"
      animate.enter="terraco-reveal"
      animate.leave="terraco-chip-leave"
      class="flex flex-1 flex-col"
    >
      <section aria-hidden="true" class="bg-canvas pt-6 pb-12 sm:pt-10 sm:pb-14 lg:pt-14 lg:pb-16">
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="mb-5 flex min-h-[44px] items-center">
            <div class="terraco-skeleton h-3.5 w-48 rounded-pill"></div>
          </div>

          <header class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <div class="w-full max-w-3xl space-y-4">
              <div class="flex flex-wrap items-center gap-2.5">
                <div class="terraco-skeleton h-4 w-44 rounded-pill"></div>
                <div class="terraco-skeleton h-5 w-32 rounded-pill"></div>
              </div>

              <div class="terraco-skeleton h-10 w-3/4 rounded-md sm:h-12"></div>

              <div class="max-w-[60ch] space-y-2">
                <div class="terraco-skeleton h-4 w-full rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-5/6 rounded-pill"></div>
              </div>

              <div class="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
                <div class="terraco-skeleton h-5 w-48 rounded-pill"></div>
                <div class="terraco-skeleton h-5 w-40 rounded-pill"></div>
              </div>
            </div>
          </header>

          <figure class="mt-8 sm:mt-10">
            <div
              class="terraco-skeleton aspect-[16/9] max-h-[460px] w-full rounded-lg border border-border-subtle sm:aspect-[21/9]"
            ></div>
            <div class="mt-2.5">
              <div class="terraco-skeleton h-3.5 w-64 max-w-full rounded-pill"></div>
            </div>
          </figure>
        </div>
      </section>

      <section
        aria-hidden="true"
        class="border-y border-border-subtle bg-surface py-12 sm:py-16 lg:py-20"
      >
        <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12 xl:gap-16">
            <div class="space-y-3 lg:col-span-4">
              <div class="terraco-skeleton h-9 w-3/4 rounded-md"></div>
              <div class="max-w-[38ch] space-y-2">
                <div class="terraco-skeleton h-4 w-full rounded-pill"></div>
                <div class="terraco-skeleton h-4 w-4/5 rounded-pill"></div>
              </div>
            </div>

            <div class="divide-y divide-border-subtle border-y border-border-subtle lg:col-span-8">
              @for (pillar of [0, 1, 2]; track pillar) {
                <div class="grid gap-2 py-6 sm:grid-cols-12 sm:items-baseline sm:gap-6 sm:py-7">
                  <div class="sm:col-span-4">
                    <div class="terraco-skeleton h-5 w-36 rounded-sm"></div>
                  </div>
                  <div class="max-w-[58ch] space-y-2 sm:col-span-8">
                    <div class="terraco-skeleton h-4 w-full rounded-pill"></div>
                    <div class="terraco-skeleton h-4 w-11/12 rounded-pill"></div>
                    <div class="terraco-skeleton h-4 w-2/3 rounded-pill"></div>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class BairroDetailSkeletonComponent {}
