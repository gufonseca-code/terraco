import { type DirectPlanType, type LaunchDirectFlowConfig } from '../../core';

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
  readonly projectedMonthlyFinal: number;
  readonly annualBalloon: number;
  readonly keysBalloon: number;
  readonly projectedPreKeysTotal: number;
  readonly projectedKeysBalloon: number;
  readonly projectedTotal: number;
}

export interface KeysBalanceHandoff {
  readonly propertyValue: number;
  readonly nominalPropertyValue: number;
  readonly downPaymentPercent: number;
  readonly paidConstructionAmount: number;
  readonly projectedKeysBalloon: number;
  readonly inccRate: number;
  readonly termMonths: number;
}

export interface BankFinancingInput {
  readonly propertyValue: number;
  readonly downPaymentPercent: number;
  readonly fixedCashDownPayment?: number;
  readonly fgtsAmount: number;
  readonly termYears: number;
}

export function resolveActiveHandoff(
  context: KeysBalanceHandoff | null,
  propertyValue: number,
  downPaymentPercent: number,
): KeysBalanceHandoff | null {
  if (!context) {
    return null;
  }
  const clampedPercent = Math.min(100, Math.max(0, context.downPaymentPercent));
  if (propertyValue !== context.propertyValue || downPaymentPercent !== clampedPercent) {
    return null;
  }
  return context;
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
  const projectedMonthlyFinal = monthlyBase * calculateInccFactor(inccRate, termMonths);

  const annualBalloon =
    planType === 'hybrid' ? Math.round(price * (config.planoHibridoAnualPercentual / 100)) : 0;
  const keysBalloon =
    planType === 'hybrid' ? Math.round(price * (config.planoHibridoChavesPercentual / 100)) : 0;

  let projectedPreKeysTotal = Math.max(0, Math.round(price) - keysBalloon);
  let projectedKeysBalloon = keysBalloon;
  let projectedTotal = price;
  if (inccRate > 0 && Number.isFinite(inccRate)) {
    let preKeys = price * (config.sinalPercentual / 100);
    for (let t = 1; t <= termMonths; t += 1) {
      preKeys += monthlyBase * calculateInccFactor(inccRate, t);
    }

    let compoundedKeys = 0;
    if (planType === 'hybrid') {
      const annual = price * (config.planoHibridoAnualPercentual / 100);
      for (const month of config.planoHibridoAnuaisMeses) {
        preKeys += annual * calculateInccFactor(inccRate, month);
      }
      const keys = price * (config.planoHibridoChavesPercentual / 100);
      compoundedKeys = keys * calculateInccFactor(inccRate, termMonths);
      projectedKeysBalloon = Math.round(compoundedKeys);
    }

    projectedPreKeysTotal = Math.round(preKeys);
    projectedTotal = Math.round(preKeys + compoundedKeys);
  }

  return {
    sinalTotal,
    sinalInstallment,
    monthlyBase,
    projectedMonthlyFinal,
    annualBalloon,
    keysBalloon,
    projectedPreKeysTotal,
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

  const cashDownPayment =
    typeof input.fixedCashDownPayment === 'number' && Number.isFinite(input.fixedCashDownPayment)
      ? Math.min(propertyValue, Math.max(0, Math.round(input.fixedCashDownPayment)))
      : Math.round(propertyValue * (downPaymentPercent / 100));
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

export * from './launch-simulator.formatting';
