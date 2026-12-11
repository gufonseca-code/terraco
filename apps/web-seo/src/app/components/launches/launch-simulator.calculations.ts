import { type DirectPlanType, type LaunchDirectFlowConfig } from '../../core';
import {
  DEFAULT_PROPERTY_VALUE,
  MAX_PROPERTY_VALUE,
  MIN_PROPERTY_VALUE,
} from './launch-bank-financing.calculations';

export * from './launch-bank-financing.calculations';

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

export function normalizeKeysBalanceHandoff(event: KeysBalanceHandoff): KeysBalanceHandoff {
  const maxBound = Math.max(MAX_PROPERTY_VALUE, event.propertyValue);
  const propertyValue = clampPropertyValue(event.propertyValue, MIN_PROPERTY_VALUE, maxBound);
  const downPaymentPercent = Math.min(100, Math.max(0, event.downPaymentPercent));
  const inccRate = event.inccRate > 0 && Number.isFinite(event.inccRate) ? event.inccRate : 0;
  const termMonths =
    event.termMonths > 0 && Number.isFinite(event.termMonths) ? event.termMonths : 0;
  const nominalPropertyValue = clampPropertyValue(event.nominalPropertyValue);
  const paidConstructionAmount = Number.isFinite(event.paidConstructionAmount)
    ? Math.min(propertyValue, Math.max(0, Math.round(event.paidConstructionAmount)))
    : Math.round(propertyValue * (downPaymentPercent / 100));
  const projectedKeysBalloon = Number.isFinite(event.projectedKeysBalloon)
    ? Math.max(0, Math.round(event.projectedKeysBalloon))
    : Math.max(0, propertyValue - paidConstructionAmount);

  return {
    propertyValue,
    nominalPropertyValue,
    downPaymentPercent,
    paidConstructionAmount,
    projectedKeysBalloon,
    inccRate,
    termMonths,
  };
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
