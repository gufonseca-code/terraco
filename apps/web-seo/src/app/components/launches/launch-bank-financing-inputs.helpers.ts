import { type WritableSignal } from '@angular/core';
import { formatCurrencyBRL, type Lancamento } from '../../core';
import {
  createNumericFieldController,
  formatDecimalPtBr,
  formatIntegerPtBr,
  type NumericFieldController,
} from '../shared/m3-numeric-field.helpers';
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

function formatAnnualRateNumber(rate: number): string {
  return formatDecimalPtBr(Math.round(clampAnnualInterestRate(rate) * 10_000) / 100);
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
  return {
    propertyValue: formatCurrencyBRL(propertyValue),
    cashDownPayment: formatCurrencyBRL(result.cashDownPayment),
    fgts: formatCurrencyBRL(result.clampedFgts),
    downPaymentTotal: formatCurrencyBRL(result.downPaymentTotal),
    financedAmount: formatCurrencyBRL(result.financedAmount),
    monthlyPayment: formatCurrencyBRL(Math.round(result.estimatedMonthlyPayment)),
    lastMonthlyPayment: formatCurrencyBRL(Math.round(result.lastMonthlyPayment)),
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
  return (
    `Oi! Fiz uma simulação para o ${item.nome} (${item.bairro}): ` +
    `imóvel de ${display.propertyValue}${inccDetails}, entrada de ${entryDetails}, ` +
    `${display.amortizationSystemLabel} (${display.annualInterestRate}), ` +
    `prazo de ${termYears} anos, ${installmentDetails}, ` +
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
  readonly downPaymentField: NumericFieldController;
  readonly fgtsField: NumericFieldController;
  readonly termField: NumericFieldController;
  readonly rateField: NumericFieldController;
} {
  const minRateLabel = formatAnnualRatePercentInput(MIN_ANNUAL_INTEREST_RATE);
  const maxRateLabel = formatAnnualRatePercentInput(MAX_ANNUAL_INTEREST_RATE);
  const capPercentLabel = formatPercentPtBr(MAX_ENTRY_RATIO * 100);

  const downPaymentField = createNumericFieldController({
    source: () => ctx.downPaymentPercent(),
    format: (pct) => formatDecimalPtBr(pct),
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
    formatRangeError: () => 'Informe entre 0% e 100%',
    formatClampedMessage: (clamped) =>
      `Ajustado para ${formatPercentPtBr(clamped)} (entre 0% e 100%).`,
    formatInvalidMessage: (current) => `Valor inválido. Mantido em ${formatPercentPtBr(current)}.`,
  });

  const fgtsField = createNumericFieldController({
    source: () => ctx.getResult().clampedFgts,
    format: formatIntegerPtBr,
    formatEdit: (val) => String(Math.round(val)),
    parse: parseCurrencyDigits,
    isLiveValid: (parsed) => parsed >= 0 && parsed <= ctx.getResult().maxFgts,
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
    formatRangeError: () =>
      `Máximo de ${formatCurrencyBRL(ctx.getResult().maxFgts)} (limite de ${capPercentLabel}).`,
    formatClampedMessage: (clamped) =>
      `Ajustado para ${formatCurrencyBRL(clamped)} (limite combinado de ${capPercentLabel}).`,
    formatInvalidMessage: (current) => `Valor inválido. Mantido em ${formatCurrencyBRL(current)}.`,
  });

  const termField = createNumericFieldController({
    source: () => ctx.termYears(),
    format: (years) => String(Math.round(years)),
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
    formatRangeError: () => `Informe entre ${MIN_TERM_YEARS} e ${MAX_TERM_YEARS} anos`,
    formatClampedMessage: (clamped) =>
      `Ajustado para ${clamped} anos (entre ${MIN_TERM_YEARS} e ${MAX_TERM_YEARS} anos).`,
    formatInvalidMessage: (current) => `Valor inválido. Mantido em ${current} anos.`,
  });

  const rateField = createNumericFieldController({
    source: () => ctx.annualInterestRate(),
    format: formatAnnualRateNumber,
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
    formatRangeError: () => `Informe entre ${minRateLabel} e ${maxRateLabel}`,
    formatClampedMessage: (clamped) =>
      `Ajustado para ${formatAnnualRatePercentInput(clamped)} (entre ${minRateLabel} e ${maxRateLabel}).`,
    formatInvalidMessage: (current) =>
      `Valor inválido. Mantido em ${formatAnnualRatePercentInput(current)}.`,
  });

  return { downPaymentField, fgtsField, termField, rateField };
}
