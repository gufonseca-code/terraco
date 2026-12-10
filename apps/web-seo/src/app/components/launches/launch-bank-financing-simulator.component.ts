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
  MAX_ENTRY_RATIO,
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
  TERM_YEAR_PRESETS,
  calculateBankFinancing,
  clampPropertyValue,
  formatBankFinancingAnnouncement,
  formatDirectInccRateLabel,
  formatPercentPtBr,
  resolveActiveHandoff,
  type KeysBalanceHandoff,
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
  readonly handoffContext = model<KeysBalanceHandoff | null>(null);
  readonly maxPropertyValue = input(MAX_PROPERTY_VALUE);
  readonly propertyValue = model.required<number>();
  readonly downPaymentPercent = model.required<number>();
  readonly fgtsAmount = model.required<number>();
  readonly termYears = model.required<number>();

  readonly minPropertyValue = MIN_PROPERTY_VALUE;
  readonly effectiveMaxPropertyValue = computed(() =>
    Math.max(MAX_PROPERTY_VALUE, this.maxPropertyValue(), this.propertyValue()),
  );

  readonly downPaymentPresets = DOWN_PAYMENT_PRESETS;
  readonly fgtsPresets = FGTS_PRESETS;
  readonly termYearPresets = TERM_YEAR_PRESETS;

  readonly downPaymentOptions = computed<readonly DownPaymentOption[]>(() => {
    const options: DownPaymentOption[] = this.downPaymentPresets.map((percent) => ({
      value: percent,
      label: `${percent}%`,
      isCustom: false,
    }));

    const handoff = this.handoffContext()?.downPaymentPercent ?? this.handoffDownPaymentPercent();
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

  readonly activeHandoff = computed(() =>
    resolveActiveHandoff(this.handoffContext(), this.propertyValue(), this.downPaymentPercent()),
  );

  readonly handoffNotice = computed(() => {
    const context = this.handoffContext();
    const handoffPercent = context?.downPaymentPercent ?? this.handoffDownPaymentPercent();
    if (handoffPercent === null || !Number.isFinite(handoffPercent)) {
      return null;
    }
    const clampedPercent = Math.min(100, Math.max(0, handoffPercent));
    if (this.downPaymentPercent() !== clampedPercent) {
      return null;
    }
    if (context && this.propertyValue() !== context.propertyValue) {
      return null;
    }
    const inccRate = context && context.inccRate > 0 ? context.inccRate : 0;
    const termMonths = context && context.termMonths > 0 ? context.termMonths : 0;
    const { cashDownPayment, clampedFgts, financedAmount } = this.result();
    return {
      percentLabel: formatPercentPtBr(clampedPercent),
      paidAmount: formatCurrencyBRL(cashDownPayment),
      fgtsAmount: clampedFgts > 0 ? formatCurrencyBRL(clampedFgts) : null,
      financedAmount: formatCurrencyBRL(financedAmount),
      inccRate,
      inccRateLabel: inccRate > 0 ? formatDirectInccRateLabel(inccRate) : null,
      termMonths,
    };
  });

  readonly fgtsCapNotice = computed<string | null>(() => {
    const maxFgts = this.result().maxFgts;
    const hasDisabled = this.fgtsPresets.some(
      (preset) => preset.value > 0 && preset.value > maxFgts,
    );
    if (!hasDisabled) {
      return null;
    }
    const capPercentLabel = formatPercentPtBr(MAX_ENTRY_RATIO * 100);
    if (maxFgts <= 0) {
      const currentPercent = this.downPaymentPercent();
      const percentLabel = formatPercentPtBr(currentPercent);
      const isHandoff = this.handoffNotice() !== null;
      const comparison = currentPercent > MAX_ENTRY_RATIO * 100 ? 'já supera' : 'já atinge';
      const entryOrigin = isHandoff
        ? `a entrada de ${percentLabel} na obra`
        : `a entrada de ${percentLabel}`;
      return `FGTS indisponível: ${entryOrigin} ${comparison} o limite combinado de ${capPercentLabel}.`;
    }
    return `Limite combinado de entrada (recursos + FGTS) de ${capPercentLabel}: máximo de ${formatCurrencyBRL(maxFgts)} de FGTS neste cenário.`;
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
      fixedCashDownPayment: this.activeHandoff()?.paidConstructionAmount,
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
    const handoff = this.handoffNotice();
    const inccDetails =
      handoff && handoff.inccRate > 0 && handoff.inccRateLabel
        ? ` (corrigido com INCC simulado de ${handoff.inccRateLabel} em ${handoff.termMonths} meses)`
        : '';
    const message =
      `Oi! Fiz uma simulação para o ${currentItem.nome} (${currentItem.bairro}): ` +
      `imóvel de ${this.formattedPropertyValue()}${inccDetails}, entrada de ${entryDetails}, ` +
      `prazo de ${this.termYears()} anos e parcela estimada de ${this.formattedMonthlyPayment()}/mês. ` +
      `Gostaria de conferir a tabela atualizada e as condições de financiamento.`;
    return this.utmService.buildWhatsAppUrl(message);
  });

  isFgtsPresetDisabled(amount: number): boolean {
    return amount > 0 && amount > this.result().maxFgts;
  }

  private clearHandoffContext(): void {
    if (this.handoffContext() !== null) {
      this.handoffContext.set(null);
    }
  }

  onPropertyPriceDebouncedChange(): void {
    this.clearHandoffContext();
    this.liveAnnouncer.announceDebounced(formatBankFinancingAnnouncement(this.result()));
  }

  onPropertyPriceImmediateChange(): void {
    this.clearHandoffContext();
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }

  selectDownPaymentPercent(percent: number): void {
    const context = this.handoffContext();
    if (context && context.inccRate > 0) {
      const clampedHandoffPercent = Math.min(100, Math.max(0, context.downPaymentPercent));
      const clampedNominal = clampPropertyValue(context.nominalPropertyValue);
      if (percent !== clampedHandoffPercent && this.propertyValue() === context.propertyValue) {
        this.propertyValue.set(clampedNominal);
      } else if (percent === clampedHandoffPercent && this.propertyValue() === clampedNominal) {
        this.propertyValue.set(context.propertyValue);
      }
    }
    this.downPaymentPercent.set(percent);
    if (this.fgtsAmount() > this.result().maxFgts) {
      this.fgtsAmount.set(this.result().maxFgts);
    }
    this.liveAnnouncer.announce(formatBankFinancingAnnouncement(this.result()));
  }

  selectFgtsAmount(amount: number): void {
    if (this.isFgtsPresetDisabled(amount)) {
      return;
    }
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
