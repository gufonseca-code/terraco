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
  calculateSliderProgressPercent,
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
  templateUrl: './launch-bank-financing-simulator.component.html',
})
export class LaunchBankFinancingSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly item = input.required<Lancamento>();
  readonly showHeader = input(true);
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
  readonly propertyValueProgress = computed(
    () =>
      `${calculateSliderProgressPercent(
        this.propertyValue(),
        this.minPropertyValue,
        this.maxPropertyValue,
      )}%`,
  );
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
