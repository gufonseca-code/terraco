import { computed, linkedSignal, signal, type Signal, type WritableSignal } from '@angular/core';
import { formatCurrencyBRL, type Lancamento } from '../../core';
import {
  MAX_ANNUAL_INTEREST_RATE,
  MAX_ENTRY_RATIO,
  MAX_TERM_YEARS,
  MIN_ANNUAL_INTEREST_RATE,
  MIN_TERM_YEARS,
  clampAnnualInterestRate,
  clampTermYears,
  formatAmortizationSystemLabel,
  formatAnnualInterestRateLabel,
  formatDirectInccRateLabel,
  formatPercentPtBr,
  type BankFinancingResult,
  type FgtsPreset,
  type KeysBalanceHandoff,
} from './launch-simulator.calculations';
import { parsePtBrDecimal } from './launch-simulator-url.helpers';
import { parseCurrencyDigits } from './simulator-price-control.helpers';

export interface DownPaymentOption {
  readonly value: number;
  readonly label: string;
  readonly isCustom: boolean;
}

export function buildDownPaymentOptions(
  presets: readonly number[],
  handoff: number | null,
): readonly DownPaymentOption[] {
  const options: DownPaymentOption[] = presets.map((percent) => ({
    value: percent,
    label: `${percent}%`,
    isCustom: false,
  }));
  const isStandard = (value: number) => presets.some((p) => p === value);
  if (
    handoff !== null &&
    !isStandard(handoff) &&
    Number.isFinite(handoff) &&
    handoff > 0 &&
    handoff <= 100
  ) {
    options.push({ value: handoff, label: `${formatPercentPtBr(handoff)} (obra)`, isCustom: true });
  }
  return options;
}

export function formatAnnualRatePercentInput(rate: number): string {
  return formatPercentPtBr(Math.round(clampAnnualInterestRate(rate) * 10_000) / 100);
}

export interface InlineNumericFieldConfig {
  readonly source: () => number;
  readonly format: (value: number) => string;
  readonly parse: (raw: string) => number | null;
  readonly isLiveValid: (parsed: number) => boolean;
  readonly clamp: (parsed: number) => number;
  readonly isDifferent?: (next: number, current: number) => boolean;
  readonly onLiveApply: (parsed: number) => void;
  readonly onCommitApply: (clamped: number, parsed: number, changed: boolean) => void;
}

export interface InlineNumericFieldController {
  readonly displayed: Signal<string>;
  resetEditing(): void;
  onFocus(): void;
  onInput(event: Event): void;
  onCommit(event?: Event): void;
}

export function createInlineNumericField(
  config: InlineNumericFieldConfig,
): InlineNumericFieldController {
  const isEditing = signal(false);
  const draft = linkedSignal({
    source: config.source,
    computation: (current) => config.format(current),
  });
  const displayed = computed(() => (isEditing() ? draft() : config.format(config.source())));

  return {
    displayed,
    resetEditing(): void {
      isEditing.set(false);
    },
    onFocus(): void {
      isEditing.set(true);
      draft.set(config.format(config.source()));
    },
    onInput(event: Event): void {
      const inputEl = event.target as HTMLInputElement | null;
      if (!inputEl) return;

      isEditing.set(true);
      draft.set(inputEl.value);

      const parsed = config.parse(inputEl.value);
      if (parsed === null || !config.isLiveValid(parsed)) return;

      config.onLiveApply(parsed);
      draft.set(inputEl.value);
    },
    onCommit(event?: Event): void {
      const inputEl = event?.target as HTMLInputElement | null;
      const raw = inputEl ? inputEl.value : draft();
      const parsed = config.parse(raw);
      isEditing.set(false);

      if (parsed === null) {
        const formatted = config.format(config.source());
        draft.set(formatted);
        if (inputEl) inputEl.value = formatted;
        return;
      }

      const clamped = config.clamp(parsed);
      const current = config.source();
      const changed = config.isDifferent
        ? config.isDifferent(clamped, current)
        : clamped !== current;

      config.onCommitApply(clamped, parsed, changed);

      const formatted = config.format(clamped);
      draft.set(formatted);
      if (inputEl) inputEl.value = formatted;
    },
  };
}

export interface HandoffNoticeViewModel {
  readonly percentLabel: string;
  readonly paidAmount: string;
  readonly fgtsAmount: string | null;
  readonly financedAmount: string;
  readonly inccRate: number;
  readonly inccRateLabel: string | null;
  readonly termMonths: number;
}

export function buildHandoffNotice(
  context: KeysBalanceHandoff | null,
  handoffDownPaymentPercent: number | null,
  currentDownPaymentPercent: number,
  result: BankFinancingResult,
): HandoffNoticeViewModel | null {
  const handoffPercent = context?.downPaymentPercent ?? handoffDownPaymentPercent;
  if (handoffPercent === null || !Number.isFinite(handoffPercent)) return null;
  const clampedPercent = Math.min(100, Math.max(0, handoffPercent));
  if (currentDownPaymentPercent !== clampedPercent) return null;
  const inccRate = context && context.inccRate > 0 ? context.inccRate : 0;
  const termMonths = context && context.termMonths > 0 ? context.termMonths : 0;
  return {
    percentLabel: formatPercentPtBr(clampedPercent),
    paidAmount: formatCurrencyBRL(result.cashDownPayment),
    fgtsAmount: result.clampedFgts > 0 ? formatCurrencyBRL(result.clampedFgts) : null,
    financedAmount: formatCurrencyBRL(result.financedAmount),
    inccRate,
    inccRateLabel: inccRate > 0 ? formatDirectInccRateLabel(inccRate) : null,
    termMonths,
  };
}

export function buildFgtsCapNotice(
  maxFgts: number,
  fgtsPresets: readonly FgtsPreset[],
  fgtsCustomCapped: boolean,
  currentDownPaymentPercent: number,
  hasHandoffNotice: boolean,
): string | null {
  const hasDisabled = fgtsPresets.some((p) => p.value > 0 && p.value > maxFgts);
  if (!hasDisabled && !fgtsCustomCapped) return null;
  const capPercentLabel = formatPercentPtBr(MAX_ENTRY_RATIO * 100);
  if (maxFgts <= 0) {
    const percentLabel = formatPercentPtBr(currentDownPaymentPercent);
    const comparison =
      currentDownPaymentPercent > MAX_ENTRY_RATIO * 100 ? 'já supera' : 'já atinge';
    const entryOrigin = hasHandoffNotice
      ? `a entrada de ${percentLabel} na obra`
      : `a entrada de ${percentLabel}`;
    return `FGTS indisponível: ${entryOrigin} ${comparison} o limite combinado de ${capPercentLabel}.`;
  }
  return `Limite combinado de entrada (recursos + FGTS) de ${capPercentLabel}: máximo de ${formatCurrencyBRL(maxFgts)} de FGTS neste cenário.`;
}

export interface BankFinancingDisplayValues {
  readonly propertyValue: string;
  readonly cashDownPayment: string;
  readonly fgts: string;
  readonly downPaymentTotal: string;
  readonly financedAmount: string;
  readonly monthlyPayment: string;
  readonly lastMonthlyPayment: string;
  readonly estimatedMonthlyCondoFee: string | null;
  readonly estimatedMonthlyIptu: string | null;
  readonly totalMonthlyHousingCost: string;
  readonly hasRecurringCosts: boolean;
  readonly totalInterestPaid: string;
  readonly totalFinancedCost: string;
  readonly suggestedIncome: string;
  readonly itbi: string;
  readonly registro: string;
  readonly vistoria: string;
  readonly totalClosingCosts: string;
  readonly totalCashNeeded: string;
  readonly annualInterestRate: string;
  readonly amortizationSystemLabel: string;
}

export function buildBankFinancingDisplayValues(
  propertyValue: number,
  result: BankFinancingResult,
): BankFinancingDisplayValues {
  const fmtOptional = (n: number): string | null => (n > 0 ? formatCurrencyBRL(n) : null);
  return {
    propertyValue: formatCurrencyBRL(propertyValue),
    cashDownPayment: formatCurrencyBRL(result.cashDownPayment),
    fgts: formatCurrencyBRL(result.clampedFgts),
    downPaymentTotal: formatCurrencyBRL(result.downPaymentTotal),
    financedAmount: formatCurrencyBRL(result.financedAmount),
    monthlyPayment: formatCurrencyBRL(Math.round(result.estimatedMonthlyPayment)),
    lastMonthlyPayment: formatCurrencyBRL(Math.round(result.lastMonthlyPayment)),
    estimatedMonthlyCondoFee: fmtOptional(result.estimatedMonthlyCondoFee),
    estimatedMonthlyIptu: fmtOptional(result.estimatedMonthlyIptu),
    totalMonthlyHousingCost: formatCurrencyBRL(result.totalMonthlyHousingCost),
    hasRecurringCosts: result.totalMonthlyRecurringCosts > 0,
    totalInterestPaid: formatCurrencyBRL(Math.round(result.totalInterestPaid)),
    totalFinancedCost: formatCurrencyBRL(Math.round(result.totalFinancedCost)),
    suggestedIncome: formatCurrencyBRL(result.suggestedFamilyIncome),
    itbi: formatCurrencyBRL(result.itbi),
    registro: formatCurrencyBRL(result.registro),
    vistoria: formatCurrencyBRL(result.vistoria),
    totalClosingCosts: formatCurrencyBRL(result.totalClosingCosts),
    totalCashNeeded: formatCurrencyBRL(result.totalCashNeeded),
    annualInterestRate: formatAnnualInterestRateLabel(result.annualInterestRate),
    amortizationSystemLabel: formatAmortizationSystemLabel(result.amortizationSystem),
  };
}

export function buildBankFinancingWhatsAppMessage(
  item: Pick<Lancamento, 'nome' | 'bairro'>,
  termYears: number,
  result: BankFinancingResult,
  display: BankFinancingDisplayValues,
  handoff: HandoffNoticeViewModel | null,
): string {
  const entryDetails =
    result.clampedFgts > 0
      ? `${display.downPaymentTotal} (incluindo ${display.fgts} de FGTS)`
      : display.downPaymentTotal;
  const inccDetails =
    handoff && handoff.inccRate > 0 && handoff.inccRateLabel
      ? ` (corrigido com INCC simulado de ${handoff.inccRateLabel} em ${handoff.termMonths} meses)`
      : '';
  const installmentDetails =
    result.amortizationSystem === 'sac'
      ? `1ª parcela estimada de ${display.monthlyPayment}/mês e última de ${display.lastMonthlyPayment}/mês`
      : `parcela fixa estimada de ${display.monthlyPayment}/mês`;
  const recurringParts = [
    display.estimatedMonthlyCondoFee && `condomínio est. ${display.estimatedMonthlyCondoFee}/mês`,
    display.estimatedMonthlyIptu && `IPTU est. ${display.estimatedMonthlyIptu}/mês`,
  ].filter(Boolean);
  const recurringDetails = recurringParts.length
    ? `, ${recurringParts.join(' e ')} (custo mensal total estimado de ${display.totalMonthlyHousingCost}/mês)`
    : '';
  return (
    `Oi! Fiz uma simulação para o ${item.nome} (${item.bairro}): ` +
    `imóvel de ${display.propertyValue}${inccDetails}, entrada de ${entryDetails}, ` +
    `${display.amortizationSystemLabel} (${display.annualInterestRate}), ` +
    `prazo de ${termYears} anos, ${installmentDetails}${recurringDetails}, ` +
    `e custos estimados de documentação em BH de ${display.totalClosingCosts}. ` +
    `Gostaria de conferir a tabela atualizada e as condições de financiamento.`
  );
}

export interface BankFinancingFieldsContext {
  readonly downPaymentPercent: WritableSignal<number>;
  readonly fgtsAmount: WritableSignal<number>;
  readonly termYears: WritableSignal<number>;
  readonly annualInterestRate: WritableSignal<number>;
  readonly fgtsCustomCapped: WritableSignal<boolean>;
  readonly getResult: () => BankFinancingResult;
  readonly applyHandoffPropertySync: (percent: number) => void;
  readonly clampFgtsToMax: () => void;
  readonly notifyDebounced: () => void;
  readonly notifyImmediate: () => void;
}

export function createBankFinancingFields(ctx: BankFinancingFieldsContext): {
  readonly downPaymentField: InlineNumericFieldController;
  readonly fgtsField: InlineNumericFieldController;
  readonly termField: InlineNumericFieldController;
  readonly rateField: InlineNumericFieldController;
} {
  const downPaymentField = createInlineNumericField({
    source: () => ctx.downPaymentPercent(),
    format: (pct) => formatPercentPtBr(pct),
    parse: parsePtBrDecimal,
    isLiveValid: (parsed) => parsed >= 0 && parsed <= 100,
    clamp: (parsed) => Math.min(100, Math.max(0, Math.round(parsed * 100) / 100)),
    onLiveApply: (parsed) => {
      const rounded = Math.round(parsed * 100) / 100;
      ctx.applyHandoffPropertySync(rounded);
      ctx.downPaymentPercent.set(rounded);
      ctx.clampFgtsToMax();
      ctx.notifyDebounced();
    },
    onCommitApply: (clamped, _parsed, changed) => {
      ctx.applyHandoffPropertySync(clamped);
      ctx.downPaymentPercent.set(clamped);
      ctx.clampFgtsToMax();
      if (changed) ctx.notifyImmediate();
    },
  });

  const fgtsField = createInlineNumericField({
    source: () => ctx.getResult().clampedFgts,
    format: (val) => formatCurrencyBRL(val),
    parse: parseCurrencyDigits,
    isLiveValid: () => true,
    clamp: (parsed) => Math.min(Math.max(0, parsed), ctx.getResult().maxFgts),
    onLiveApply: (parsed) => {
      const maxFgts = ctx.getResult().maxFgts;
      ctx.fgtsCustomCapped.set(parsed > maxFgts);
      ctx.fgtsAmount.set(Math.min(Math.max(0, parsed), maxFgts));
      ctx.notifyDebounced();
    },
    onCommitApply: (clamped, parsed, changed) => {
      const exceeded = parsed > ctx.getResult().maxFgts;
      ctx.fgtsCustomCapped.set(exceeded);
      ctx.fgtsAmount.set(clamped);
      if (changed || exceeded) ctx.notifyImmediate();
    },
  });

  const termField = createInlineNumericField({
    source: () => ctx.termYears(),
    format: (years) => `${years} anos`,
    parse: parseCurrencyDigits,
    isLiveValid: (parsed) => parsed >= MIN_TERM_YEARS && parsed <= MAX_TERM_YEARS,
    clamp: clampTermYears,
    onLiveApply: (parsed) => {
      ctx.termYears.set(parsed);
      ctx.notifyDebounced();
    },
    onCommitApply: (clamped, _parsed, changed) => {
      ctx.termYears.set(clamped);
      if (changed) ctx.notifyImmediate();
    },
  });

  const rateField = createInlineNumericField({
    source: () => ctx.annualInterestRate(),
    format: formatAnnualRatePercentInput,
    parse: (raw) => {
      const parsed = parsePtBrDecimal(raw);
      return parsed === null ? null : Math.round(parsed * 100) / 10_000;
    },
    isLiveValid: (decimal) =>
      decimal >= MIN_ANNUAL_INTEREST_RATE && decimal <= MAX_ANNUAL_INTEREST_RATE,
    clamp: clampAnnualInterestRate,
    isDifferent: (next, current) => Math.abs(next - current) > 0.000001,
    onLiveApply: (decimal) => {
      ctx.annualInterestRate.set(decimal);
      ctx.notifyDebounced();
    },
    onCommitApply: (clamped, _parsed, changed) => {
      ctx.annualInterestRate.set(clamped);
      if (changed) ctx.notifyImmediate();
    },
  });

  return { downPaymentField, fgtsField, termField, rateField };
}
