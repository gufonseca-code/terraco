import { type ParamMap } from '@angular/router';
import {
  MAX_ANNUAL_INTEREST_RATE,
  MIN_ANNUAL_INTEREST_RATE,
  MIN_PROPERTY_VALUE,
  clampAnnualInterestRate,
  clampTermYears,
  type AmortizationSystem,
  type SimulatorMode,
} from './launch-simulator.calculations';

export const SIMULATOR_QUERY_PARAM_KEYS = [
  'modo',
  'valor',
  'entrada',
  'fgts',
  'prazo',
  'sistema',
  'juros',
] as const;

export type SimulatorQueryParamKey = (typeof SIMULATOR_QUERY_PARAM_KEYS)[number];

export interface ParsedSimulatorQueryParams {
  readonly hasAnyParam: boolean;
  readonly mode?: SimulatorMode;
  readonly propertyValue?: number;
  readonly downPaymentPercent?: number;
  readonly fgtsAmount?: number;
  readonly termYears?: number;
  readonly amortizationSystem?: AmortizationSystem;
  readonly annualInterestRate?: number;
}

export interface BankFinancingShareState {
  readonly propertyValue: number;
  readonly downPaymentPercent: number;
  readonly fgtsAmount: number;
  readonly termYears: number;
  readonly amortizationSystem: AmortizationSystem;
  readonly annualInterestRate: number;
}

const MAX_SHARED_PROPERTY_VALUE = 10_000_000;

/**
 * Parses pt-BR or en-US decimal strings (e.g. "10,5%", "10.5", "25%") into a finite number.
 */
export function parsePtBrDecimal(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/%/g, '').replace(/\s+/g, '').replace(',', '.');
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function readParam(
  source: ParamMap | URLSearchParams | Readonly<Record<string, string | null | undefined>>,
  key: SimulatorQueryParamKey,
): string | null {
  if (typeof (source as ParamMap).get === 'function') {
    return (source as ParamMap | URLSearchParams).get(key);
  }
  const value = (source as Readonly<Record<string, string | null | undefined>>)[key];
  return typeof value === 'string' ? value : null;
}

function parseModeParam(raw: string | null): SimulatorMode | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'financiamento' || normalized === 'financing') return 'financing';
  if (normalized === 'direto' || normalized === 'direct') return 'direct';
  if (normalized === 'locacao' || normalized === 'rental') return 'rental';
  return undefined;
}

function parseAmortizationParam(raw: string | null): AmortizationSystem | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'sac') return 'sac';
  if (normalized === 'price') return 'price';
  return undefined;
}

export function parseSimulatorQueryParams(
  source: ParamMap | URLSearchParams | Readonly<Record<string, string | null | undefined>>,
): ParsedSimulatorQueryParams {
  const mode = parseModeParam(readParam(source, 'modo'));

  const rawValor = parsePtBrDecimal(readParam(source, 'valor'));
  const propertyValue =
    rawValor !== null && rawValor > 0
      ? Math.min(MAX_SHARED_PROPERTY_VALUE, Math.max(MIN_PROPERTY_VALUE, Math.round(rawValor)))
      : undefined;

  const rawEntrada = parsePtBrDecimal(readParam(source, 'entrada'));
  const downPaymentPercent =
    rawEntrada !== null
      ? Math.min(100, Math.max(0, Math.round(rawEntrada * 100) / 100))
      : undefined;

  const rawFgts = parsePtBrDecimal(readParam(source, 'fgts'));
  const fgtsAmount = rawFgts !== null ? Math.max(0, Math.round(rawFgts)) : undefined;

  const rawPrazo = parsePtBrDecimal(readParam(source, 'prazo'));
  const termYears = rawPrazo !== null ? clampTermYears(Math.round(rawPrazo)) : undefined;

  const amortizationSystem = parseAmortizationParam(readParam(source, 'sistema'));

  const rawJuros = parsePtBrDecimal(readParam(source, 'juros'));
  let annualInterestRate: number | undefined;
  if (rawJuros !== null && rawJuros > 0) {
    // Support both percentage (e.g. 10.5) and decimal (e.g. 0.105) query formats.
    const normalizedRate = rawJuros > 1 ? rawJuros / 100 : rawJuros;
    annualInterestRate = clampAnnualInterestRate(
      Math.min(MAX_ANNUAL_INTEREST_RATE, Math.max(MIN_ANNUAL_INTEREST_RATE, normalizedRate)),
    );
  }

  const hasAnyParam =
    mode !== undefined ||
    propertyValue !== undefined ||
    downPaymentPercent !== undefined ||
    fgtsAmount !== undefined ||
    termYears !== undefined ||
    amortizationSystem !== undefined ||
    annualInterestRate !== undefined;

  return {
    hasAnyParam,
    ...(mode !== undefined ? { mode } : {}),
    ...(propertyValue !== undefined ? { propertyValue } : {}),
    ...(downPaymentPercent !== undefined ? { downPaymentPercent } : {}),
    ...(fgtsAmount !== undefined ? { fgtsAmount } : {}),
    ...(termYears !== undefined ? { termYears } : {}),
    ...(amortizationSystem !== undefined ? { amortizationSystem } : {}),
    ...(annualInterestRate !== undefined ? { annualInterestRate } : {}),
  };
}

export function resolveInitialSimulatorMode(query: ParsedSimulatorQueryParams): SimulatorMode {
  if (!query.hasAnyParam) return 'direct';
  if (query.mode) return query.mode;
  if (
    query.propertyValue !== undefined ||
    query.downPaymentPercent !== undefined ||
    query.fgtsAmount !== undefined ||
    query.termYears !== undefined ||
    query.amortizationSystem !== undefined ||
    query.annualInterestRate !== undefined
  ) {
    return 'financing';
  }
  return 'direct';
}

export function formatQueryNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

export function buildBankFinancingQueryParams(
  state: BankFinancingShareState,
): Record<SimulatorQueryParamKey, string> {
  const ratePercent = Math.round(clampAnnualInterestRate(state.annualInterestRate) * 10_000) / 100;
  return {
    modo: 'financiamento',
    valor: String(Math.round(state.propertyValue)),
    entrada: formatQueryNumber(state.downPaymentPercent),
    fgts: String(Math.max(0, Math.round(state.fgtsAmount))),
    prazo: String(clampTermYears(Math.round(state.termYears))),
    sistema: state.amortizationSystem,
    juros: formatQueryNumber(ratePercent),
  };
}

export function buildBankFinancingShareUrl(
  baseHref: string,
  state: BankFinancingShareState,
): string {
  const params = buildBankFinancingQueryParams(state);
  try {
    const url = new URL(baseHref);
    for (const key of SIMULATOR_QUERY_PARAM_KEYS) {
      url.searchParams.set(key, params[key]);
    }
    url.hash = 'simulador';
    return url.toString();
  } catch {
    const search = new URLSearchParams(params).toString();
    const cleanBase = baseHref.split(/[?#]/)[0] ?? baseHref;
    return `${cleanBase}?${search}#simulador`;
  }
}
