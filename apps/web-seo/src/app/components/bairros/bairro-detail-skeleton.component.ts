import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-bairro-detail-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  template: `
    <section
      role="status"
      aria-busy="true"
      aria-label="Carregando guia do bairro"
      animate.enter="terraco-reveal"
      animate.leave="terraco-chip-leave"
      class="bg-canvas pt-6 pb-12 sm:pt-10 sm:pb-14 lg:pt-14 lg:pb-16"
    >
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div aria-hidden="true" class="mb-5 flex items-center gap-2">
          <div class="terraco-skeleton h-3.5 w-12 rounded-sm"></div>
          <div class="terraco-skeleton h-3.5 w-14 rounded-sm"></div>
          <div class="terraco-skeleton h-3.5 w-24 rounded-sm"></div>
        </div>

        <div
          aria-hidden="true"
          class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12"
        >
          <div class="max-w-3xl space-y-4">
            <div class="flex flex-wrap items-center gap-2.5">
              <div class="terraco-skeleton h-4 w-44 rounded-sm"></div>
              <div class="terraco-skeleton h-5 w-28 rounded-pill"></div>
            </div>
            <div class="terraco-skeleton h-10 w-72 max-w-full rounded-sm sm:h-12"></div>
            <div class="space-y-2">
              <div class="terraco-skeleton h-4 w-full max-w-2xl rounded-sm"></div>
              <div class="terraco-skeleton h-4 w-5/6 max-w-xl rounded-sm"></div>
            </div>
          </div>

          <div class="terraco-skeleton h-[44px] w-48 rounded-pill"></div>
        </div>

        <div
          aria-hidden="true"
          class="mt-8 aspect-[16/9] w-full rounded-[24px] terraco-skeleton sm:aspect-[21/9]"
        ></div>

        <div aria-hidden="true" class="mt-10 grid gap-5 md:grid-cols-3">
          @for (item of [1, 2, 3]; track item) {
            <div class="space-y-3 rounded-2xl border border-border-subtle bg-elevated p-6">
              <div class="terraco-skeleton h-3.5 w-8 rounded-sm"></div>
              <div class="terraco-skeleton h-6 w-40 rounded-sm"></div>
              <div class="space-y-2 pt-1">
                <div class="terraco-skeleton h-3.5 w-full rounded-sm"></div>
                <div class="terraco-skeleton h-3.5 w-11/12 rounded-sm"></div>
                <div class="terraco-skeleton h-3.5 w-4/5 rounded-sm"></div>
              </div>
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class BairroDetailSkeletonComponent {}
