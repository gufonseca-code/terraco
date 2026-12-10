import {
  formatCurrencyBRL,
  normalizeSearchText,
  type DirectPlanType,
  type Lancamento,
  type LaunchDirectFlowConfig,
} from '../../core';

export const MIN_PROPERTY_VALUE = 250_000;
export const MAX_PROPERTY_VALUE = 2_000_000;
export const PROPERTY_VALUE_STEP = 10_000;
export const DEFAULT_PROPERTY_VALUE = 450_000;
export const MAX_ENTRY_RATIO = 0.8;
export const ANNUAL_INTEREST_RATE = 0.0999;
export const MONTHLY_INTEREST_RATE = Math.pow(1 + ANNUAL_INTEREST_RATE, 1 / 12) - 1;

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

export const TERM_YEAR_PRESETS = [20, 30, 35] as const;

export type SimulatorMode = 'direct' | 'financing' | 'rental';
export type { DirectPlanType };

export interface ResolvedDirectPlanConfig {
  readonly availablePlans: readonly DirectPlanType[];
  readonly defaultPlan: DirectPlanType;
}

export function resolveDirectPlanConfig(
  config: Pick<LaunchDirectFlowConfig, 'planosDisponiveis' | 'planoPadrao'> | null | undefined,
): ResolvedDirectPlanConfig {
  const rawPlans = config?.planosDisponiveis;
  const uniqueValidPlans: DirectPlanType[] = [];
  if (Array.isArray(rawPlans)) {
    for (const plan of rawPlans) {
      if ((plan === 'equal' || plan === 'hybrid') && !uniqueValidPlans.includes(plan)) {
        uniqueValidPlans.push(plan);
      }
    }
  }

  const availablePlans: readonly DirectPlanType[] =
    uniqueValidPlans.length > 0 ? uniqueValidPlans : ['hybrid'];

  const requestedDefault = config?.planoPadrao;
  const defaultPlan: DirectPlanType =
    requestedDefault && availablePlans.includes(requestedDefault)
      ? requestedDefault
      : availablePlans[0]!;

  return { availablePlans, defaultPlan };
}

export interface DirectFlowInput {
  readonly propertyValue: number;
  readonly planType: DirectPlanType;
  readonly termMonths: number;
  readonly inccRate: number;
  readonly config: LaunchDirectFlowConfig;
}

export interface DirectFlowResult {
  readonly sinalTotal: number;
  readonly sinalInstallment: number;
  readonly monthlyBase: number;
  readonly annualBalloon: number;
  readonly keysBalloon: number;
  readonly projectedKeysBalloon: number;
  readonly projectedTotal: number;
}

export interface KeysBalanceHandoff {
  readonly propertyValue: number;
  readonly nominalPropertyValue: number;
  readonly downPaymentPercent: number;
  readonly inccRate: number;
  readonly termMonths: number;
}

export interface BankFinancingInput {
  readonly propertyValue: number;
  readonly downPaymentPercent: number;
  readonly fgtsAmount: number;
  readonly termYears: number;
}

export interface BankFinancingResult {
  readonly cashDownPayment: number;
  readonly maxFgts: number;
  readonly clampedFgts: number;
  readonly downPaymentTotal: number;
  readonly financedAmount: number;
  readonly estimatedMonthlyPayment: number;
  readonly suggestedFamilyIncome: number;
}

export interface ShortStayInput {
  readonly acquisitionValue: number;
  readonly adr: number;
  readonly occupancyPct: number;
  readonly opexPct: number;
  readonly daysPerMonth: number;
}

export interface ShortStayResult {
  readonly nightsPerMonth: number;
  readonly monthlyGross: number;
  readonly monthlyNet: number;
  readonly annualYieldPct: number;
}

export function clampPropertyValue(
  value: number,
  min = MIN_PROPERTY_VALUE,
  max = MAX_PROPERTY_VALUE,
): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function calculateSliderProgressPercent(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return 0;
  }
  const normalized = ((value - min) / (max - min)) * 100;
  return Math.min(100, Math.max(0, normalized));
}

export function resolveInitialPropertyValue(price: number | undefined): number {
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
    return clampPropertyValue(price, MIN_PROPERTY_VALUE, MAX_PROPERTY_VALUE);
  }
  return DEFAULT_PROPERTY_VALUE;
}

export function formatDirectTermSummary(prazosMeses: readonly number[]): string {
  if (prazosMeses.length === 0) return '';
  if (prazosMeses.length === 1) return `${prazosMeses[0]} meses`;
  if (prazosMeses.length === 2) return `${prazosMeses[0]} ou ${prazosMeses[1]} meses`;
  const head = prazosMeses.slice(0, -1).join(', ');
  return `${head} ou ${prazosMeses[prazosMeses.length - 1]} meses`;
}

export function calculateInccFactor(inccRate: number, months: number): number {
  if (!(inccRate > 0) || !Number.isFinite(inccRate) || !(months > 0) || !Number.isFinite(months)) {
    return 1;
  }
  return Math.pow(1 + inccRate, months / 12);
}

export function calculateDirectFlow(input: DirectFlowInput): DirectFlowResult {
  const { propertyValue, planType, termMonths, inccRate, config } = input;
  const price = Math.max(0, Number.isFinite(propertyValue) ? propertyValue : 0);
  const sinalTotal = Math.round(price * (config.sinalPercentual / 100));
  const sinalInstallment =
    config.sinalParcelas > 0 ? Math.round(sinalTotal / config.sinalParcelas) : 0;

  const monthlyRatio =
    planType === 'equal'
      ? (100 - config.sinalPercentual) / 100
      : config.planoHibridoMensalPercentual / 100;
  const monthlyBase = termMonths > 0 ? (price * monthlyRatio) / termMonths : 0;

  const annualBalloon =
    planType === 'hybrid' ? Math.round(price * (config.planoHibridoAnualPercentual / 100)) : 0;
  const keysBalloon =
    planType === 'hybrid' ? Math.round(price * (config.planoHibridoChavesPercentual / 100)) : 0;

  let projectedKeysBalloon = keysBalloon;
  let projectedTotal = price;
  if (inccRate > 0 && Number.isFinite(inccRate)) {
    let total = price * (config.sinalPercentual / 100);
    for (let t = 1; t <= termMonths; t += 1) {
      total += monthlyBase * calculateInccFactor(inccRate, t);
    }

    if (planType === 'hybrid') {
      const annual = price * (config.planoHibridoAnualPercentual / 100);
      for (const month of config.planoHibridoAnuaisMeses) {
        total += annual * calculateInccFactor(inccRate, month);
      }
      const keys = price * (config.planoHibridoChavesPercentual / 100);
      const compoundedKeys = keys * calculateInccFactor(inccRate, termMonths);
      projectedKeysBalloon = Math.round(compoundedKeys);
      total += compoundedKeys;
    }

    projectedTotal = Math.round(total);
  }

  return {
    sinalTotal,
    sinalInstallment,
    monthlyBase,
    annualBalloon,
    keysBalloon,
    projectedKeysBalloon,
    projectedTotal,
  };
}

export function calculateBankFinancing(input: BankFinancingInput): BankFinancingResult {
  const propertyValue = Math.max(0, Number.isFinite(input.propertyValue) ? input.propertyValue : 0);
  const downPaymentPercent = Math.min(
    100,
    Math.max(0, Number.isFinite(input.downPaymentPercent) ? input.downPaymentPercent : 0),
  );
  const rawFgts = Number.isFinite(input.fgtsAmount) ? input.fgtsAmount : 0;
  const termYears = Math.max(0, Number.isFinite(input.termYears) ? input.termYears : 0);

  const cashDownPayment = Math.round(propertyValue * (downPaymentPercent / 100));
  const maxTotalEntry = Math.round(propertyValue * MAX_ENTRY_RATIO);
  const maxFgts = Math.max(0, maxTotalEntry - cashDownPayment);
  const clampedFgts = Math.min(Math.max(0, rawFgts), maxFgts);
  const downPaymentTotal = cashDownPayment + clampedFgts;
  const financedAmount = Math.max(0, propertyValue - downPaymentTotal);

  const months = termYears * 12;
  let estimatedMonthlyPayment = 0;
  if (financedAmount > 0 && months > 0) {
    const factor = Math.pow(1 + MONTHLY_INTEREST_RATE, months);
    estimatedMonthlyPayment = (financedAmount * (MONTHLY_INTEREST_RATE * factor)) / (factor - 1);
  }

  const suggestedFamilyIncome = Math.round(estimatedMonthlyPayment * 3.33);

  return {
    cashDownPayment,
    maxFgts,
    clampedFgts,
    downPaymentTotal,
    financedAmount,
    estimatedMonthlyPayment,
    suggestedFamilyIncome,
  };
}

export function calculateShortStayRental(input: ShortStayInput): ShortStayResult {
  const acquisitionValue = Math.max(
    0,
    Number.isFinite(input.acquisitionValue) ? input.acquisitionValue : 0,
  );
  const adr = Math.max(0, Number.isFinite(input.adr) ? input.adr : 0);
  const occupancyPct = Math.min(
    100,
    Math.max(0, Number.isFinite(input.occupancyPct) ? input.occupancyPct : 0),
  );
  const opexPct = Math.min(100, Math.max(0, Number.isFinite(input.opexPct) ? input.opexPct : 0));
  const daysPerMonth = Math.max(0, Number.isFinite(input.daysPerMonth) ? input.daysPerMonth : 0);

  const nightsPerMonth = daysPerMonth * (occupancyPct / 100);
  const monthlyGross = adr * nightsPerMonth;
  const monthlyNet = monthlyGross * (1 - opexPct / 100);
  const annualYieldPct = acquisitionValue > 0 ? ((12 * monthlyNet) / acquisitionValue) * 100 : 0;

  return {
    nightsPerMonth,
    monthlyGross,
    monthlyNet,
    annualYieldPct,
  };
}

export function formatCompactThousandBRL(value: number): string {
  const thousands = value / 1000;
  return Number.isInteger(thousands) ? `R$ ${thousands} mil` : formatCurrencyBRL(value);
}

export function formatDecimalPtBr(value: number, digits = 1): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPercentPtBr(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  return `${safe.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

export function getDirectBalancePercent(config: LaunchDirectFlowConfig): number {
  const raw = 100 - config.sinalPercentual;
  return Math.max(0, Number.isFinite(raw) ? Math.round(raw * 100) / 100 : 0);
}

export function getPreKeysEquityPercent(config: LaunchDirectFlowConfig): number {
  const raw = 100 - config.planoHibridoChavesPercentual;
  return Math.min(100, Math.max(0, Number.isFinite(raw) ? Math.round(raw * 100) / 100 : 0));
}

export function formatDirectDefaultValueHint(config: LaunchDirectFlowConfig): string {
  return `Padrão da tabela: ${formatCompactThousandBRL(config.valorPadrao)}`;
}

export function formatDirectEqualPlanLabel(config: LaunchDirectFlowConfig): string {
  return `Mensais iguais (${formatPercentPtBr(getDirectBalancePercent(config))})`;
}

export function formatDirectIntermediateCountLabel(months: readonly number[]): string {
  const count = months.length;
  if (count === 0) return '';
  const isAnnualSchedule = months.every((month) => month > 0 && month % 12 === 0);
  if (isAnnualSchedule) {
    return `${count} ${count === 1 ? 'anual' : 'anuais'}`;
  }
  return `${count} ${count === 1 ? 'intermediária' : 'intermediárias'}`;
}

export function formatDirectMonthList(months: readonly number[]): string {
  if (months.length === 0) return '';
  if (months.length === 1) return `mês ${months[0]}`;
  if (months.length === 2) return `meses ${months[0]} e ${months[1]}`;
  const head = months.slice(0, -1).join(', ');
  return `meses ${head} e ${months[months.length - 1]}`;
}

export function formatDirectIntermediateRowLabel(months: readonly number[]): string {
  if (months.length === 0) return '';
  return `${formatDirectIntermediateCountLabel(months)} (${formatDirectMonthList(months)})`;
}

export function formatDirectHybridPlanLabel(config: LaunchDirectFlowConfig): string {
  const parts: string[] = [`Mensais (${formatPercentPtBr(config.planoHibridoMensalPercentual)})`];
  const intermediateLabel = formatDirectIntermediateCountLabel(config.planoHibridoAnuaisMeses);
  if (intermediateLabel) {
    parts.push(intermediateLabel);
  }
  if (config.planoHibridoChavesPercentual > 0) {
    parts.push(`chaves (${formatPercentPtBr(config.planoHibridoChavesPercentual)})`);
  }
  return parts.join(' + ');
}

export function formatDirectInccRateLabel(inccAnnualRate: number): string {
  const pct = Number.isFinite(inccAnnualRate) ? Math.round(inccAnnualRate * 100 * 100) / 100 : 0;
  return `${formatPercentPtBr(pct)} a.a.`;
}

export interface DirectFlowWhatsAppMessageParams {
  readonly item: Pick<Lancamento, 'nome' | 'bairro' | 'badge'>;
  readonly config: LaunchDirectFlowConfig;
  readonly planType: DirectPlanType;
  readonly termMonths: number;
  readonly inccRate: number;
  readonly formattedValue: string;
  readonly formattedSinalInstallment: string;
  readonly formattedMonthlyBase: string;
}

export function buildDirectFlowWhatsAppMessage(params: DirectFlowWhatsAppMessageParams): string {
  const {
    item,
    config,
    planType,
    termMonths,
    inccRate,
    formattedValue,
    formattedSinalInstallment,
    formattedMonthlyBase,
  } = params;
  const rawPlanLabel =
    planType === 'equal' ? formatDirectEqualPlanLabel(config) : formatDirectHybridPlanLabel(config);
  const planLabel = rawPlanLabel.charAt(0).toLowerCase() + rawPlanLabel.slice(1);
  const inccLabel =
    inccRate > 0 ? `INCC simulado ${formatDirectInccRateLabel(inccRate)}` : 'valores nominais';
  const normalizedContext = normalizeSearchText(`${item.badge} ${config.modelo}`);
  const isPreLaunchCostPrice =
    normalizedContext.includes('pre-lancamento') || normalizedContext.includes('preco de custo');
  const closingCopy = isPreLaunchCostPrice
    ? 'Gostaria de conferir a tabela oficial de pré-lançamento a preço de custo.'
    : 'Gostaria de conferir a tabela atualizada e as condições comerciais.';

  return (
    `Oi! Simulei o fluxo direto do ${item.nome} (${item.bairro}): ` +
    `referência de ${formattedValue}, sinal em ${config.sinalParcelas}× de ${formattedSinalInstallment}, ` +
    `plano ${planLabel} em ${termMonths} meses (${formattedMonthlyBase}/mês, ${inccLabel}). ` +
    closingCopy
  );
}

export function formatBankFinancingAnnouncement(result: BankFinancingResult): string {
  const monthlyPayment = formatCurrencyBRL(Math.round(result.estimatedMonthlyPayment));
  const financedAmount = formatCurrencyBRL(result.financedAmount);
  const downPaymentTotal = formatCurrencyBRL(result.downPaymentTotal);
  return `Parcela estimada de ${monthlyPayment} por mês. Valor financiado de ${financedAmount}, entrada total de ${downPaymentTotal}.`;
}

export function formatDirectFlowAnnouncement(
  result: DirectFlowResult,
  termMonths: number,
  inccRate: number,
): string {
  const monthlyBase = formatCurrencyBRL(Math.round(result.monthlyBase));
  const total = formatCurrencyBRL(result.projectedTotal);
  const totalLabel = inccRate > 0 ? 'Total projetado com INCC' : 'Total nominal';
  return `Parcela mensal base de ${monthlyBase} em ${termMonths} meses. ${totalLabel} de ${total}.`;
}

export function formatShortStayRentalAnnouncement(result: ShortStayResult): string {
  const monthlyNet = formatCurrencyBRL(Math.round(result.monthlyNet));
  const yieldPct = `${formatDecimalPtBr(result.annualYieldPct, 1)}%`;
  return `Receita líquida estimada de ${monthlyNet} por mês, retorno anual indicativo de ${yieldPct}.`;
}
