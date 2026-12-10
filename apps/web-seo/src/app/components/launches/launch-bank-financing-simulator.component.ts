import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { LiveAnnouncerService, UtmService, formatCurrencyBRL, type Lancamento } from '../../core';
import {
  M3ButtonDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  DOWN_PAYMENT_PRESETS,
  FGTS_PRESETS,
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
  TERM_YEAR_PRESETS,
  calculateBankFinancing,
  formatBankFinancingAnnouncement,
  formatPercentPtBr,
} from './launch-simulator.calculations';
import { GlossaryTermComponent } from './glossary-term.component';
import { SimulatorPriceControlComponent } from './simulator-price-control.component';

export interface DownPaymentOption {
  readonly value: number;
  readonly label: string;
  readonly isCustom: boolean;
}

@Component({
  selector: 'app-launch-bank-financing-simulator',
  imports: [
    M3ButtonDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    TerracoIconComponent,
    SimulatorPriceControlComponent,
    GlossaryTermComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-bank-financing-simulator.component.html',
})
export class LaunchBankFinancingSimulatorComponent {
  private readonly utmService = inject(UtmService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);
  private readonly handoffNoticeRef = viewChild<ElementRef<HTMLElement>>('handoffNotice');

  readonly item = input.required<Lancamento>();
  readonly showHeader = input(true);
  readonly handoffDownPaymentPercent = input<number | null>(null);
  readonly propertyValue = model.required<number>();
  readonly downPaymentPercent = model.required<number>();
  readonly fgtsAmount = model.required<number>();
  readonly termYears = model.required<number>();

  readonly minPropertyValue = MIN_PROPERTY_VALUE;
  readonly maxPropertyValue = MAX_PROPERTY_VALUE;

  readonly downPaymentPresets = DOWN_PAYMENT_PRESETS;
  readonly fgtsPresets = FGTS_PRESETS;
  readonly termYearPresets = TERM_YEAR_PRESETS;

  readonly downPaymentOptions = computed<readonly DownPaymentOption[]>(() => {
    const options: DownPaymentOption[] = this.downPaymentPresets.map((percent) => ({
      value: percent,
      label: `${percent}%`,
      isCustom: false,
    }));

    const handoff = this.handoffDownPaymentPercent();
    const current = this.downPaymentPercent();
    const isStandardPreset = (value: number) =>
      this.downPaymentPresets.some((preset) => preset === value);

    const customPercent =
      handoff !== null && !isStandardPreset(handoff)
        ? handoff
        : !isStandardPreset(current)
          ? current
          : null;

    if (
      customPercent !== null &&
      Number.isFinite(customPercent) &&
      customPercent > 0 &&
      customPercent <= 100
    ) {
      const label =
        handoff !== null && customPercent === handoff
          ? `${formatPercentPtBr(customPercent)} (obra)`
          : formatPercentPtBr(customPercent);
      options.push({
        value: customPercent,
        label,
        isCustom: true,
      });
    }

    return options;
  });

  readonly handoffNotice = computed(() => {
    const handoffPercent = this.handoffDownPaymentPercent();
    if (handoffPercent === null || !Number.isFinite(handoffPercent)) {
      return null;
    }
    const clampedPercent = Math.min(100, Math.max(0, handoffPercent));
    if (this.downPaymentPercent() !== clampedPercent) {
      return null;
    }
    const { cashDownPayment, clampedFgts, financedAmount } = this.result();
    return {
      percentLabel: formatPercentPtBr(clampedPercent),
      paidAmount: formatCurrencyBRL(cashDownPayment),
      fgtsAmount: clampedFgts > 0 ? formatCurrencyBRL(clampedFgts) : null,
      financedAmount: formatCurrencyBRL(financedAmount),
    };
  });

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

  onPropertyPriceDebouncedChange(): void {
    this.liveAnnouncer.announceDebounced(formatBankFinancingAnnouncement(this.result()));
  }

  onPropertyPriceImmediateChange(): void {
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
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

  focusHandoffNotice(): void {
    this.handoffNoticeRef()?.nativeElement.focus();
  }
}
