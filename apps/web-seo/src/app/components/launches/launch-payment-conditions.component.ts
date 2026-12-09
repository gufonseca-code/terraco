import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type Lancamento } from '../../core';

@Component({
  selector: 'app-launch-payment-conditions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block space-y-10',
  },
  template: `
    @if (item().condicoesEspeciais?.length) {
      <section aria-labelledby="special-conditions-heading">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          <div class="space-y-2 lg:col-span-4">
            <h2
              id="special-conditions-heading"
              class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
            >
              Condições de pagamento
            </h2>
            <p class="text-[14px] font-normal leading-[1.55] text-ink-muted sm:text-[15px]">
              Referência de valores e fluxo durante a obra. Consulte a disponibilidade da unidade.
            </p>
          </div>

          <div class="space-y-5 lg:col-span-8">
            <ul class="divide-y divide-border-subtle border-y border-border-subtle">
              @for (condicao of item().condicoesEspeciais ?? []; track condicao) {
                <li
                  class="flex items-start gap-3 py-4 text-[15px] font-normal leading-[1.55] text-ink"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="mt-1 h-4 w-4 shrink-0 text-brand"
                  >
                    <path d="M4.5 10.5 8 14l7.5-8" />
                  </svg>
                  <span>{{ condicao }}</span>
                </li>
              }
            </ul>
          </div>
        </div>
      </section>
    }

    @if (item().comparativoMercado?.length) {
      <section aria-labelledby="benchmark-heading" class="border-t border-border-subtle pt-10">
        <div class="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          <div class="space-y-2 lg:col-span-4">
            <h2
              id="benchmark-heading"
              class="font-display text-[clamp(1.375rem,2.4vw,1.75rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
            >
              Referência de valor em BH
            </h2>
            <p class="text-[14px] font-normal leading-[1.55] text-ink-muted sm:text-[15px]">
              Comparativo de preço por metro quadrado entre studios compactos na cidade.
            </p>
          </div>

          <div class="space-y-3 lg:col-span-8">
            <ul class="divide-y divide-border-subtle border-y border-border-subtle">
              @for (comp of item().comparativoMercado ?? []; track comp.nome) {
                <li
                  class="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  <div class="min-w-0">
                    <p
                      [class]="
                        comp.destaque
                          ? 'text-[15px] font-semibold text-ink'
                          : 'text-[15px] font-medium text-ink'
                      "
                    >
                      {{ comp.nome }}
                      <span class="font-normal text-ink-muted">
                        · {{ comp.bairro }} · {{ comp.areaReferencia }}
                      </span>
                    </p>
                    @if (comp.detalhe) {
                      <p class="mt-0.5 text-[13px] font-normal text-ink-muted tabular-nums">
                        {{ comp.detalhe }}
                      </p>
                    }
                  </div>

                  <span
                    [class]="
                      comp.destaque
                        ? 'shrink-0 text-[15px] font-semibold text-brand tabular-nums'
                        : 'shrink-0 text-[14px] font-medium text-ink tabular-nums'
                    "
                  >
                    {{ comp.precoMetroQuadrado }}
                  </span>
                </li>
              }
            </ul>

            @if (item().comparativoObservacao) {
              <p class="text-[13px] font-normal leading-[1.5] text-ink-muted">
                {{ item().comparativoObservacao }}
              </p>
            }
          </div>
        </div>
      </section>
    }
  `,
})
export class LaunchPaymentConditionsComponent {
  readonly item = input.required<Lancamento>();
}
