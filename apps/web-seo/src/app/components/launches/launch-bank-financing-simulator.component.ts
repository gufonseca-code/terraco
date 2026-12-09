import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { LiveAnnouncerService, UtmService, formatCurrencyBRL, type Lancamento } from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import {
  DOWN_PAYMENT_PRESETS,
  FGTS_PRESETS,
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
  PROPERTY_VALUE_STEP,
  TERM_YEAR_PRESETS,
  calculateBankFinancing,
  clampPropertyValue,
  formatBankFinancingAnnouncement,
} from './launch-simulator.calculations';
import { SIMULATOR_RANGE_STYLES } from './launch-simulator.styles';

@Component({
  selector: 'app-launch-bank-financing-simulator',
  imports: [M3ButtonDirective, M3GroupDirective, M3GroupItemDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  styles: [SIMULATOR_RANGE_STYLES],
  template: `
    <div class="space-y-1.5">
      <h2
        id="simulator-heading"
        class="font-display text-[clamp(1.25rem,2vw,1.5rem)] font-medium not-italic leading-[1.2] tracking-[-0.015em] text-ink"
      >
        Simule entrada e parcela
      </h2>
      <p class="text-[14px] font-normal leading-[1.5] text-ink-muted sm:text-[15px]">
        Ajuste valor, entrada, FGTS e prazo para estimar o financiamento do {{ item().nome }}.
      </p>
    </div>

    <div class="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
      <!-- Controles da simulação -->
      <div class="space-y-5 lg:col-span-7">
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <label for="simulator-property-value" class="text-[14px] font-normal text-ink">
              Valor do imóvel
            </label>
            <span
              data-testid="simulator-property-value-display"
              class="text-[18px] font-medium leading-[1.2] tracking-[-0.01em] text-ink tabular-nums"
            >
              {{ formattedPropertyValue() }}
            </span>
          </div>

          <input
            id="simulator-property-value"
            type="range"
            [min]="minPropertyValue"
            [max]="maxPropertyValue"
            [step]="propertyValueStep"
            [value]="propertyValue()"
            (input)="onPropertyValueInput($event)"
            aria-label="Valor do imóvel para simulação"
            class="simulator-range"
          />

          <div
            class="flex items-center justify-between gap-2 text-[13px] font-normal text-ink-muted"
          >
            <span class="tabular-nums">{{ formattedMinValue }}</span>
            <span>{{ propertyValueHint() }}</span>
            <span class="tabular-nums">{{ formattedMaxValue }}</span>
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-[14px] font-normal text-ink">Entrada em recursos próprios</span>
            <span class="text-[13px] font-normal text-ink-muted tabular-nums">
              {{ formattedCashDownPayment() }}
            </span>
          </div>
          <div role="group" aria-label="Percentual de entrada" appM3Group>
            @for (percent of downPaymentPresets; track percent) {
              <button
                type="button"
                appM3GroupItem
                tone="canvas"
                [active]="downPaymentPercent() === percent"
                (click)="selectDownPaymentPercent(percent)"
                [attr.aria-pressed]="downPaymentPercent() === percent"
                class="flex min-h-[44px] flex-1 items-center justify-center px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
              >
                {{ percent }}%
              </button>
            }
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-baseline justify-between gap-2">
            <span class="text-[14px] font-normal text-ink">Uso de FGTS</span>
            <span class="text-[13px] font-normal text-ink-muted tabular-nums">
              {{ formattedFgts() }}
            </span>
          </div>
          <div
            role="group"
            aria-label="Valor estimado de FGTS"
            appM3Group
            layout="grid"
            class="grid-cols-2 sm:grid-cols-4"
          >
            @for (preset of fgtsPresets; track preset.value) {
              <button
                type="button"
                appM3GroupItem
                tone="canvas"
                [active]="result().clampedFgts === preset.value"
                (click)="selectFgtsAmount(preset.value)"
                [attr.aria-pressed]="result().clampedFgts === preset.value"
                class="flex min-h-[44px] items-center justify-center px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
              >
                {{ preset.label }}
              </button>
            }
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-[14px] font-normal text-ink">Prazo de financiamento</span>
          <div role="group" aria-label="Prazo de financiamento em anos" appM3Group>
            @for (years of termYearPresets; track years) {
              <button
                type="button"
                appM3GroupItem
                tone="canvas"
                [active]="termYears() === years"
                (click)="selectTermYears(years)"
                [attr.aria-pressed]="termYears() === years"
                class="flex min-h-[44px] flex-1 items-center justify-center px-3 py-1.5 text-[13px] leading-[1.3] tabular-nums sm:min-h-[42px]"
              >
                {{ years }} anos
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Resumo da simulação -->
      <div
        class="flex flex-col justify-between gap-5 rounded-[20px] border border-border-subtle bg-canvas p-5 sm:p-6 lg:col-span-5"
      >
        <div class="space-y-4">
          <div class="space-y-1">
            <p class="text-[13px] font-normal text-ink-muted">Parcela mensal estimada</p>
            <p
              data-testid="simulator-monthly-payment"
              class="font-display text-[clamp(1.75rem,3vw,2.125rem)] font-medium not-italic leading-[1.1] tracking-[-0.02em] text-brand tabular-nums"
            >
              {{ formattedMonthlyPayment() }}
              <span class="font-sans text-[14px] font-normal text-ink-muted">/mês</span>
            </p>
          </div>

          <dl class="space-y-2.5 border-t border-border-subtle pt-4">
            <div class="flex items-baseline justify-between gap-3">
              <dt class="text-[13px] font-normal text-ink-muted">
                Entrada total (recursos + FGTS)
              </dt>
              <dd class="text-[14px] font-medium text-ink tabular-nums">
                {{ formattedDownPaymentTotal() }}
              </dd>
            </div>

            <div class="flex items-baseline justify-between gap-3">
              <dt class="text-[13px] font-normal text-ink-muted">Valor financiado</dt>
              <dd class="text-[14px] font-normal text-ink tabular-nums">
                {{ formattedFinancedAmount() }}
              </dd>
            </div>

            <div class="flex items-baseline justify-between gap-3">
              <dt class="text-[13px] font-normal text-ink-muted">Renda familiar sugerida</dt>
              <dd class="text-[14px] font-normal text-ink tabular-nums">
                {{ formattedSuggestedIncome() }}
              </dd>
            </div>
          </dl>
        </div>

        <div class="space-y-2.5">
          <a
            [href]="whatsappSimulationHref()"
            target="_blank"
            rel="noopener noreferrer"
            appM3Button
            variant="tonal"
            data-testid="simulator-whatsapp-cta"
            class="flex min-h-[46px] w-full items-center justify-center px-5 py-2.5 text-center text-[13px] leading-[1.35]"
          >
            Enviar simulação no WhatsApp
          </a>
        </div>
      </div>
    </div>

    <p
      class="mt-5 border-t border-border-subtle pt-4 text-[13px] font-normal leading-[1.5] text-ink-muted"
    >
      Simulação estimativa para planejamento inicial. Taxas, correção (INCC/IPCA) e aprovação de
      crédito variam conforme o banco e a tabela vigente.
    </p>
  `,
})
export class LaunchBankFinancingSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly propertyValue = model.required<number>();
  readonly downPaymentPercent = model.required<number>();
  readonly fgtsAmount = model.required<number>();
  readonly termYears = model.required<number>();

  readonly minPropertyValue = MIN_PROPERTY_VALUE;
  readonly maxPropertyValue = MAX_PROPERTY_VALUE;
  readonly propertyValueStep = PROPERTY_VALUE_STEP;
  readonly formattedMinValue = formatCurrencyBRL(MIN_PROPERTY_VALUE);
  readonly formattedMaxValue = formatCurrencyBRL(MAX_PROPERTY_VALUE);

  readonly downPaymentPresets = DOWN_PAYMENT_PRESETS;
  readonly fgtsPresets = FGTS_PRESETS;
  readonly termYearPresets = TERM_YEAR_PRESETS;

  readonly propertyValueHint = computed(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && Number.isFinite(price) && price > 0
      ? 'Baseado no valor inicial do lançamento'
      : 'Valor de referência ajustável';
  });

  readonly result = computed(() =>
    calculateBankFinancing({
      propertyValue: this.propertyValue(),
      downPaymentPercent: this.downPaymentPercent(),
      fgtsAmount: this.fgtsAmount(),
      termYears: this.termYears(),
    }),
  );

  readonly formattedPropertyValue = computed(() => formatCurrencyBRL(this.propertyValue()));
  readonly formattedCashDownPayment = computed(() =>
    formatCurrencyBRL(this.result().cashDownPayment),
  );
  readonly formattedFgts = computed(() => formatCurrencyBRL(this.result().clampedFgts));
  readonly formattedDownPaymentTotal = computed(() =>
    formatCurrencyBRL(this.result().downPaymentTotal),
  );
  readonly formattedFinancedAmount = computed(() =>
    formatCurrencyBRL(this.result().financedAmount),
  );
  readonly formattedMonthlyPayment = computed(() =>
    formatCurrencyBRL(Math.round(this.result().estimatedMonthlyPayment)),
  );
  readonly formattedSuggestedIncome = computed(() =>
    formatCurrencyBRL(this.result().suggestedFamilyIncome),
  );

  readonly whatsappSimulationHref = computed(() => {
    const currentItem = this.item();
    const fgts = this.result().clampedFgts;
    const entryDetails =
      fgts > 0
        ? `${this.formattedDownPaymentTotal()} (incluindo ${this.formattedFgts()} de FGTS)`
        : this.formattedDownPaymentTotal();
    const message =
      `Oi! Fiz uma simulação para o ${currentItem.nome} (${currentItem.bairro}): ` +
      `imóvel de ${this.formattedPropertyValue()}, entrada de ${entryDetails}, ` +
      `prazo de ${this.termYears()} anos e parcela estimada de ${this.formattedMonthlyPayment()}/mês. ` +
      `Gostaria de conferir a tabela atualizada e as condições de financiamento.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  onPropertyValueInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    if (!inputEl) return;
    const parsed = Number(inputEl.value);
    if (!Number.isFinite(parsed)) return;
    this.propertyValue.set(clampPropertyValue(parsed, MIN_PROPERTY_VALUE, MAX_PROPERTY_VALUE));
    this.liveAnnouncer.announceDebounced(formatBankFinancingAnnouncement(this.result()));
  }

  selectDownPaymentPercent(percent: number): void {
    this.downPaymentPercent.set(percent);
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }

  selectFgtsAmount(amount: number): void {
    this.fgtsAmount.set(Math.min(Math.max(0, amount), this.result().maxFgts));
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }

  selectTermYears(years: number): void {
    this.termYears.set(years);
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }
}
