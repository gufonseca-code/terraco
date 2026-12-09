import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import {
  LiveAnnouncerService,
  UtmService,
  formatCurrencyBRL,
  type Lancamento,
  type LaunchDirectFlowConfig,
} from '../../core';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import {
  calculateDirectFlow,
  clampPropertyValue,
  formatDirectFlowAnnouncement,
  resolveInitialPropertyValue,
  type DirectPlanType,
} from './launch-simulator.calculations';
import { SIMULATOR_RANGE_STYLES } from './launch-simulator.styles';

@Component({
  selector: 'app-launch-direct-flow-simulator',
  imports: [M3ButtonDirective, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  styles: [SIMULATOR_RANGE_STYLES],
  template: `
    <div class="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
      <div class="space-y-5 lg:col-span-7">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <label for="simulator-direct-value" class="text-[14px] font-normal text-ink">
              Valor de referência do studio
            </label>
            <span
              data-testid="simulator-property-value-display"
              class="text-[18px] font-medium leading-[1.2] tracking-[-0.01em] text-ink tabular-nums"
            >
              {{ formattedDirectValue() }}
            </span>
          </div>

          <input
            id="simulator-direct-value"
            type="range"
            [min]="fluxo().valorMinimo"
            [max]="fluxo().valorMaximo"
            [step]="fluxo().passo"
            [value]="directPropertyValue()"
            (input)="onDirectValueInput($event)"
            aria-label="Valor de referência do studio para simulação direta"
            class="simulator-range"
          />

          <div
            class="flex items-center justify-between gap-2 text-[13px] font-normal text-ink-muted"
          >
            <span class="tabular-nums">{{ formattedDirectMin() }}</span>
            <span>Padrão do estudo: R$ 298 mil</span>
            <span class="tabular-nums">{{ formattedDirectMax() }}</span>
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-[14px] font-normal text-ink">
            Modelo de pagamento do saldo (70%)
          </span>
          <div role="group" aria-label="Modelo de pagamento do saldo" class="flex flex-wrap gap-2">
            <button
              type="button"
              appM3Chip
              tone="canvas"
              data-testid="direct-plan-equal"
              [active]="directPlanType() === 'equal'"
              (click)="selectDirectPlan('equal')"
              [attr.aria-pressed]="directPlanType() === 'equal'"
              class="flex min-h-[44px] flex-1 items-center justify-center border px-3.5 py-1.5 text-center text-[13px] leading-[1.3] sm:min-h-[42px]"
            >
              Mensais iguais (70%)
            </button>
            <button
              type="button"
              appM3Chip
              tone="canvas"
              data-testid="direct-plan-hybrid"
              [active]="directPlanType() === 'hybrid'"
              (click)="selectDirectPlan('hybrid')"
              [attr.aria-pressed]="directPlanType() === 'hybrid'"
              class="flex min-h-[44px] flex-1 items-center justify-center border px-3.5 py-1.5 text-center text-[13px] leading-[1.3] sm:min-h-[42px]"
            >
              Mensais (40%) + 2 anuais + chaves
            </button>
          </div>
        </div>

        <div class="grid gap-5 sm:grid-cols-2">
          <div class="space-y-2">
            <span class="block text-[14px] font-normal text-ink"> Prazo das mensais </span>
            <div role="group" aria-label="Prazo das mensais em meses" class="flex flex-wrap gap-2">
              @for (months of fluxo().prazosMeses; track months) {
                <button
                  type="button"
                  appM3Chip
                  tone="canvas"
                  [attr.data-testid]="'direct-term-' + months"
                  [active]="directTermMonths() === months"
                  (click)="selectDirectTermMonths(months)"
                  [attr.aria-pressed]="directTermMonths() === months"
                  class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
                >
                  {{ months }} meses
                </button>
              }
            </div>
          </div>

          <div class="space-y-2">
            <span class="block text-[14px] font-normal text-ink"> Cenário de correção (INCC) </span>
            <div
              role="group"
              aria-label="Cenário de correção pelo INCC"
              class="flex flex-wrap gap-2"
            >
              <button
                type="button"
                appM3Chip
                tone="canvas"
                data-testid="direct-incc-0"
                [active]="directInccRate() === 0"
                (click)="selectDirectInccRate(0)"
                [attr.aria-pressed]="directInccRate() === 0"
                class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
              >
                Nominal (0%)
              </button>
              <button
                type="button"
                appM3Chip
                tone="canvas"
                data-testid="direct-incc-5"
                [active]="directInccRate() > 0"
                (click)="selectDirectInccRate(fluxo().inccSimuladoAnual)"
                [attr.aria-pressed]="directInccRate() > 0"
                class="flex min-h-[44px] flex-1 items-center justify-center border px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
              >
                5% a.a. (simulado)
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Resumo do fluxo direto -->
      <div
        class="flex flex-col justify-between gap-5 rounded-[20px] border border-border-subtle bg-canvas p-5 sm:p-6 lg:col-span-5"
      >
        <div class="space-y-4">
          <div class="space-y-1">
            <p class="text-[13px] font-normal text-ink-muted">
              Parcela mensal base ({{ directTermMonths() }}×)
            </p>
            <p
              data-testid="simulator-monthly-payment"
              class="font-display text-[clamp(1.75rem,3vw,2.125rem)] font-medium not-italic leading-[1.1] tracking-[-0.02em] text-brand tabular-nums"
            >
              {{ formattedDirectMonthlyBase() }}
              <span class="font-sans text-[14px] font-normal text-ink-muted">/mês</span>
            </p>
          </div>

          <dl class="space-y-2.5 border-t border-border-subtle pt-4">
            <div class="flex items-baseline justify-between gap-3">
              <dt class="text-[13px] font-normal text-ink-muted">
                Sinal ({{ fluxo().sinalPercentual }}% em {{ fluxo().sinalParcelas }}×)
              </dt>
              <dd class="text-right text-[14px] font-medium text-ink tabular-nums">
                {{ fluxo().sinalParcelas }}× {{ formattedDirectSinalInstallment() }}
              </dd>
            </div>

            @if (directPlanType() === 'hybrid') {
              <div class="flex items-baseline justify-between gap-3">
                <dt class="text-[13px] font-normal text-ink-muted">2 anuais (meses 12 e 24)</dt>
                <dd class="text-right text-[14px] font-normal text-ink tabular-nums">
                  2× {{ formattedDirectAnnualBalloon() }}
                </dd>
              </div>

              <div class="flex items-baseline justify-between gap-3">
                <dt class="text-[13px] font-normal text-ink-muted">
                  Chaves (mês {{ directTermMonths() }})
                </dt>
                <dd class="text-right text-[14px] font-normal text-ink tabular-nums">
                  {{ formattedDirectKeysBalloon() }}
                </dd>
              </div>
            }

            <div
              class="flex items-baseline justify-between gap-3 border-t border-border-subtle pt-2.5"
            >
              <dt class="text-[13px] font-normal text-ink-muted">
                @if (directInccRate() > 0) {
                  Total projetado (INCC 5% a.a.)
                } @else {
                  Total nominal (0% INCC)
                }
              </dt>
              <dd
                data-testid="simulator-direct-total"
                class="text-right text-[14px] font-semibold text-ink tabular-nums"
              >
                {{ formattedDirectTotal() }}
              </dd>
            </div>
          </dl>
        </div>

        <div class="space-y-2.5">
          <a
            [href]="whatsappDirectFlowHref()"
            target="_blank"
            rel="noopener noreferrer"
            appM3Button
            variant="tonal"
            data-testid="simulator-whatsapp-cta"
            class="flex min-h-[46px] w-full items-center justify-center px-5 py-2.5 text-center text-[13px] leading-[1.35]"
          >
            Enviar fluxo direto no WhatsApp
          </a>
        </div>
      </div>
    </div>

    <p
      class="mt-5 border-t border-border-subtle pt-4 text-[13px] font-normal leading-[1.5] text-ink-muted"
    >
      {{ fluxo().observacao }}
    </p>
  `,
})
export class LaunchDirectFlowSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly fluxo = input.required<LaunchDirectFlowConfig>();

  private readonly itemSlug = computed(() => this.item().slug);

  readonly directPropertyValue = linkedSignal({
    source: this.item,
    computation: (currentItem) =>
      currentItem.fluxoDireto?.valorPadrao ??
      resolveInitialPropertyValue(currentItem.precoAPartirDe),
  });
  readonly directPlanType = linkedSignal<string, DirectPlanType>({
    source: this.itemSlug,
    computation: () => 'equal',
  });
  readonly directTermMonths = linkedSignal({
    source: this.item,
    computation: (currentItem) => currentItem.fluxoDireto?.prazosMeses[0] ?? 36,
  });
  readonly directInccRate = linkedSignal<string, number>({
    source: this.itemSlug,
    computation: () => 0,
  });

  readonly result = computed(() =>
    calculateDirectFlow({
      propertyValue: this.directPropertyValue(),
      planType: this.directPlanType(),
      termMonths: this.directTermMonths(),
      inccRate: this.directInccRate(),
      config: this.fluxo(),
    }),
  );

  readonly formattedDirectValue = computed(() => formatCurrencyBRL(this.directPropertyValue()));
  readonly formattedDirectMin = computed(() => formatCurrencyBRL(this.fluxo().valorMinimo));
  readonly formattedDirectMax = computed(() => formatCurrencyBRL(this.fluxo().valorMaximo));
  readonly formattedDirectMonthlyBase = computed(() =>
    formatCurrencyBRL(Math.round(this.result().monthlyBase)),
  );
  readonly formattedDirectSinalInstallment = computed(() =>
    formatCurrencyBRL(this.result().sinalInstallment),
  );
  readonly formattedDirectAnnualBalloon = computed(() =>
    formatCurrencyBRL(this.result().annualBalloon),
  );
  readonly formattedDirectKeysBalloon = computed(() =>
    formatCurrencyBRL(this.result().keysBalloon),
  );
  readonly formattedDirectTotal = computed(() => formatCurrencyBRL(this.result().projectedTotal));

  readonly whatsappDirectFlowHref = computed(() => {
    const currentItem = this.item();
    const sinalParcelas = this.fluxo().sinalParcelas;
    const planLabel =
      this.directPlanType() === 'equal'
        ? 'mensais iguais (70%)'
        : 'mensais (40%) + 2 anuais + chaves';
    const inccLabel = this.directInccRate() > 0 ? 'INCC simulado 5% a.a.' : 'valores nominais';
    const message =
      `Oi! Simulei o fluxo direto do ${currentItem.nome} (${currentItem.bairro}): ` +
      `referência de ${this.formattedDirectValue()}, sinal em ${sinalParcelas}× de ${this.formattedDirectSinalInstallment()}, ` +
      `plano ${planLabel} em ${this.directTermMonths()} meses (${this.formattedDirectMonthlyBase()}/mês, ${inccLabel}). ` +
      `Gostaria de conferir a tabela oficial de pré-lançamento a preço de custo.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  onDirectValueInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;
    const config = this.fluxo();
    this.directPropertyValue.set(
      clampPropertyValue(parsed, config.valorMinimo, config.valorMaximo),
    );
    this.liveAnnouncer.announceDebounced(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectPlan(plan: DirectPlanType): void {
    this.directPlanType.set(plan);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectTermMonths(months: number): void {
    this.directTermMonths.set(months);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }

  selectDirectInccRate(rate: number): void {
    this.directInccRate.set(rate);
    this.liveAnnouncer.announce(
      formatDirectFlowAnnouncement(this.result(), this.directTermMonths(), this.directInccRate()),
    );
  }
}
