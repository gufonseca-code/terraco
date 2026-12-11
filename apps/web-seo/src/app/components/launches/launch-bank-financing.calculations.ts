import { formatCurrencyBRL } from '../../core';

export const MIN_PROPERTY_VALUE = 250_000;
export const MAX_PROPERTY_VALUE = 2_000_000;
export const PROPERTY_VALUE_STEP = 10_000;
export const DEFAULT_PROPERTY_VALUE = 450_000;
export const MAX_ENTRY_RATIO = 0.8;
export const ANNUAL_INTEREST_RATE = 0.0999;
export const MIN_ANNUAL_INTEREST_RATE = 0.05;
export const MAX_ANNUAL_INTEREST_RATE = 0.18;
export const MONTHLY_INTEREST_RATE = Math.pow(1 + ANNUAL_INTEREST_RATE, 1 / 12) - 1;

export type AmortizationSystem = 'sac' | 'price';
export const DEFAULT_AMORTIZATION_SYSTEM: AmortizationSystem = 'sac';

export const DOWN_PAYMENT_PRESETS = [10, 20, 30] as const;

export interface FgtsPreset {
  readonly value: number;
  readonly label: string;
}

export const FGTS_PRESETS: readonly FgtsPreset[] = [
  { value: 0, label: 'R$ 0' },
  { value: 30_000, label: 'R$ 30 mil' },
  { value: 60_000, label: 'R$ 60 mil' },
  { value: 100_000, label: 'R$ 100 mil' },
];

export const MIN_TERM_YEARS = 10;
export const MAX_TERM_YEARS = 35;
export const TERM_YEAR_PRESETS = [10, 20, 30, 35] as const;

export const INTEREST_RATE_PRESETS = [0.0899, 0.0999, 0.1099, 0.1199] as const;

export interface ClosingCostConfig {
  readonly itbiRate: number;
  readonly registryRate: number;
  readonly appraisalFee: number;
}

export const DEFAULT_BH_CLOSING_COST_CONFIG: ClosingCostConfig = {
  itbiRate: 0.03,
  registryRate: 0.012,
  appraisalFee: 3_000,
};

export interface BankFinancingInput {
  readonly propertyValue: number;
  readonly downPaymentPercent: number;
  readonly fgtsAmount: number;
  readonly termYears: number;
  readonly amortizationSystem?: AmortizationSystem;
  readonly annualInterestRate?: number;
  readonly closingCostConfig?: Partial<ClosingCostConfig>;
  readonly monthlyCondoFee?: number;
  readonly monthlyIptu?: number;
}

export interface BankFinancingResult {
  readonly amortizationSystem: AmortizationSystem;
  readonly annualInterestRate: number;
  readonly cashDownPayment: number;
  readonly maxFgts: number;
  readonly clampedFgts: number;
  readonly downPaymentTotal: number;
  readonly financedAmount: number;
  readonly sacFirstInstallment: number;
  readonly sacLastInstallment: number;
  readonly priceInstallment: number;
  readonly estimatedMonthlyPayment: number;
  readonly lastMonthlyPayment: number;
  readonly estimatedMonthlyCondoFee: number;
  readonly estimatedMonthlyIptu: number;
  readonly totalMonthlyRecurringCosts: number;
  readonly totalMonthlyHousingCost: number;
  readonly totalInterestPaid: number;
  readonly totalFinancedCost: number;
  readonly suggestedFamilyIncome: number;
  readonly itbi: number;
  readonly registro: number;
  readonly vistoria: number;
  readonly totalClosingCosts: number;
  readonly totalCashNeeded: number;
}

export function formatPercentPtBr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  return `${safe.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

export function clampAnnualInterestRate(rate: number): number {
  if (!Number.isFinite(rate)) {
    return ANNUAL_INTEREST_RATE;
  }
  return Math.min(MAX_ANNUAL_INTEREST_RATE, Math.max(MIN_ANNUAL_INTEREST_RATE, rate));
}

export function clampTermYears(years: number): number {
  if (!Number.isFinite(years)) {
    return 30;
  }
  return Math.min(MAX_TERM_YEARS, Math.max(MIN_TERM_YEARS, Math.round(years)));
}

export function calculateBankFinancing(input: BankFinancingInput): BankFinancingResult {
  const propertyValue = Math.max(0, Number.isFinite(input.propertyValue) ? input.propertyValue : 0);
  const downPaymentPercent = Math.min(
    100,
    Math.max(0, Number.isFinite(input.downPaymentPercent) ? input.downPaymentPercent : 0),
  );
  const rawFgts = Number.isFinite(input.fgtsAmount) ? input.fgtsAmount : 0;
  const termYears = Math.max(0, Number.isFinite(input.termYears) ? input.termYears : 0);
  const amortizationSystem: AmortizationSystem =
    input.amortizationSystem === 'price' ? 'price' : DEFAULT_AMORTIZATION_SYSTEM;
  const annualInterestRate = clampAnnualInterestRate(
    input.annualInterestRate ?? ANNUAL_INTEREST_RATE,
  );
  const monthlyRate = Math.pow(1 + annualInterestRate, 1 / 12) - 1;

  const cashDownPayment = Math.round(propertyValue * (downPaymentPercent / 100));
  const maxTotalEntry = Math.round(propertyValue * MAX_ENTRY_RATIO);
  const maxFgts = Math.max(0, maxTotalEntry - cashDownPayment);
  const clampedFgts = Math.min(Math.max(0, rawFgts), maxFgts);
  const downPaymentTotal = cashDownPayment + clampedFgts;
  const financedAmount = Math.max(0, propertyValue - downPaymentTotal);

  const months = termYears > 0 ? Math.round(termYears * 12) : 0;
  let sacFirstInstallment = 0;
  let sacLastInstallment = 0;
  let priceInstallment = 0;
  let estimatedMonthlyPayment = 0;
  let lastMonthlyPayment = 0;
  let totalFinancedCost = 0;
  let totalInterestPaid = 0;

  if (financedAmount > 0 && months > 0) {
    const amortization = financedAmount / months;
    sacFirstInstallment = amortization + financedAmount * monthlyRate;
    sacLastInstallment = amortization * (1 + monthlyRate);

    const factor = Math.pow(1 + monthlyRate, months);
    priceInstallment = (financedAmount * (monthlyRate * factor)) / (factor - 1);

    if (amortizationSystem === 'sac') {
      estimatedMonthlyPayment = sacFirstInstallment;
      lastMonthlyPayment = sacLastInstallment;
      totalFinancedCost = ((sacFirstInstallment + sacLastInstallment) / 2) * months;
    } else {
      estimatedMonthlyPayment = priceInstallment;
      lastMonthlyPayment = priceInstallment;
      totalFinancedCost = priceInstallment * months;
    }

    totalInterestPaid = Math.max(0, totalFinancedCost - financedAmount);
  }

  const suggestedFamilyIncome = Math.round(estimatedMonthlyPayment * 3.33);

  const itbiRate = Math.max(
    0,
    Number.isFinite(input.closingCostConfig?.itbiRate)
      ? input.closingCostConfig!.itbiRate!
      : DEFAULT_BH_CLOSING_COST_CONFIG.itbiRate,
  );
  const registryRate = Math.max(
    0,
    Number.isFinite(input.closingCostConfig?.registryRate)
      ? input.closingCostConfig!.registryRate!
      : DEFAULT_BH_CLOSING_COST_CONFIG.registryRate,
  );
  const appraisalFee = Math.max(
    0,
    Number.isFinite(input.closingCostConfig?.appraisalFee)
      ? input.closingCostConfig!.appraisalFee!
      : DEFAULT_BH_CLOSING_COST_CONFIG.appraisalFee,
  );

  const itbi = propertyValue > 0 ? Math.round(propertyValue * itbiRate) : 0;
  const registro = propertyValue > 0 ? Math.round(propertyValue * registryRate) : 0;
  const vistoria = propertyValue > 0 ? Math.round(appraisalFee) : 0;
  const totalClosingCosts = itbi + registro + vistoria;
  const totalCashNeeded = downPaymentTotal + totalClosingCosts;

  const estimatedMonthlyCondoFee =
    typeof input.monthlyCondoFee === 'number' &&
    Number.isFinite(input.monthlyCondoFee) &&
    input.monthlyCondoFee > 0
      ? Math.round(input.monthlyCondoFee)
      : 0;
  const estimatedMonthlyIptu =
    typeof input.monthlyIptu === 'number' &&
    Number.isFinite(input.monthlyIptu) &&
    input.monthlyIptu > 0
      ? Math.round(input.monthlyIptu)
      : 0;
  const totalMonthlyRecurringCosts = estimatedMonthlyCondoFee + estimatedMonthlyIptu;
  const totalMonthlyHousingCost = Math.round(estimatedMonthlyPayment) + totalMonthlyRecurringCosts;

  return {
    amortizationSystem,
    annualInterestRate,
    cashDownPayment,
    maxFgts,
    clampedFgts,
    downPaymentTotal,
    financedAmount,
    sacFirstInstallment,
    sacLastInstallment,
    priceInstallment,
    estimatedMonthlyPayment,
    lastMonthlyPayment,
    estimatedMonthlyCondoFee,
    estimatedMonthlyIptu,
    totalMonthlyRecurringCosts,
    totalMonthlyHousingCost,
    totalInterestPaid,
    totalFinancedCost,
    suggestedFamilyIncome,
    itbi,
    registro,
    vistoria,
    totalClosingCosts,
    totalCashNeeded,
  };
}

export function formatAnnualInterestRateLabel(annualInterestRate: number): string {
  const pct = Number.isFinite(annualInterestRate)
    ? Math.round(annualInterestRate * 100 * 100) / 100
    : 0;
  return `${formatPercentPtBr(pct)} a.a.`;
}

export function formatAmortizationSystemLabel(system: AmortizationSystem): string {
  return system === 'sac' ? 'Tabela SAC' : 'Tabela Price';
}

export interface BankFinancingCopySummaryParams {
  readonly launchName: string;
  readonly neighborhood: string;
  readonly propertyValue: number;
  readonly downPaymentPercent: number;
  readonly termYears: number;
  readonly result: BankFinancingResult;
}

export function buildBankFinancingCopySummary(params: BankFinancingCopySummaryParams): string {
  const { launchName, neighborhood, propertyValue, downPaymentPercent, termYears, result } = params;
  const systemLabel = formatAmortizationSystemLabel(result.amortizationSystem);
  const rateLabel = formatAnnualInterestRateLabel(result.annualInterestRate);
  const installmentLine =
    result.amortizationSystem === 'sac'
      ? `1ª parcela (SAC): ${formatCurrencyBRL(Math.round(result.sacFirstInstallment))}/mês | Última parcela: ${formatCurrencyBRL(Math.round(result.sacLastInstallment))}/mês`
      : `Parcela fixa (Price): ${formatCurrencyBRL(Math.round(result.priceInstallment))}/mês`;

  const entryLine =
    result.clampedFgts > 0
      ? `Entrada total: ${formatCurrencyBRL(result.downPaymentTotal)} (${formatPercentPtBr(downPaymentPercent)} em recursos próprios + ${formatCurrencyBRL(result.clampedFgts)} de FGTS)`
      : `Entrada total: ${formatCurrencyBRL(result.downPaymentTotal)} (${formatPercentPtBr(downPaymentPercent)})`;

  const recurringParts: string[] = [];
  if (result.estimatedMonthlyCondoFee > 0) {
    recurringParts.push(
      `Condomínio (est.) ${formatCurrencyBRL(result.estimatedMonthlyCondoFee)}/mês`,
    );
  }
  if (result.estimatedMonthlyIptu > 0) {
    recurringParts.push(`IPTU (est. 12x) ${formatCurrencyBRL(result.estimatedMonthlyIptu)}/mês`);
  }
  const recurringLines =
    recurringParts.length > 0
      ? [
          `Custos mensais estimados (BH): ${recurringParts.join(' + ')}`,
          `Custo mensal total estimado (parcela + custos): ${formatCurrencyBRL(result.totalMonthlyHousingCost)}/mês`,
        ]
      : [];

  return [
    `Simulação Terraço — ${launchName} (${neighborhood})`,
    `Valor do imóvel: ${formatCurrencyBRL(propertyValue)}`,
    `Sistema: ${systemLabel} | Juros: ${rateLabel} | Prazo: ${termYears} anos`,
    entryLine,
    `Valor financiado: ${formatCurrencyBRL(result.financedAmount)}`,
    installmentLine,
    ...recurringLines,
    `Renda familiar sugerida: ${formatCurrencyBRL(result.suggestedFamilyIncome)}`,
    `Custos estimados (BH): ITBI ${formatCurrencyBRL(result.itbi)} + Registro ${formatCurrencyBRL(result.registro)} + Vistoria ${formatCurrencyBRL(result.vistoria)} = ${formatCurrencyBRL(result.totalClosingCosts)}`,
    `Total estimado à vista (entrada + custos): ${formatCurrencyBRL(result.totalCashNeeded)}`,
  ].join('\n');
}

export function formatBankFinancingAnnouncement(result: BankFinancingResult): string {
  const systemLabel = formatAmortizationSystemLabel(result.amortizationSystem);
  const rateLabel = formatAnnualInterestRateLabel(result.annualInterestRate);
  const monthlyPayment = formatCurrencyBRL(Math.round(result.estimatedMonthlyPayment));
  const lastPayment = formatCurrencyBRL(Math.round(result.sacLastInstallment));
  const financedAmount = formatCurrencyBRL(result.financedAmount);
  const downPaymentTotal = formatCurrencyBRL(result.downPaymentTotal);
  const closingCosts = formatCurrencyBRL(result.totalClosingCosts);
  const installmentCopy =
    result.amortizationSystem === 'sac'
      ? `Parcela estimada de ${monthlyPayment} por mês (última de ${lastPayment}).`
      : `Parcela estimada de ${monthlyPayment} por mês.`;
  const recurringCopy =
    result.totalMonthlyRecurringCosts > 0
      ? ` Custo mensal total estimado com condomínio e IPTU de ${formatCurrencyBRL(result.totalMonthlyHousingCost)} por mês.`
      : '';
  return `${systemLabel} (${rateLabel}): ${installmentCopy}${recurringCopy} Valor financiado de ${financedAmount}, entrada total de ${downPaymentTotal} e custos estimados de documentação de ${closingCosts}.`;
}
