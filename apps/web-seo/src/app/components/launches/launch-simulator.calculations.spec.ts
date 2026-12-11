import { describe, expect, it } from 'vitest';
import { type LaunchDirectFlowConfig } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import {
  ANNUAL_INTEREST_RATE,
  DEFAULT_BH_CLOSING_COST_CONFIG,
  DEFAULT_PROPERTY_VALUE,
  MAX_ANNUAL_INTEREST_RATE,
  MAX_PROPERTY_VALUE,
  MIN_ANNUAL_INTEREST_RATE,
  MIN_PROPERTY_VALUE,
  MONTHLY_INTEREST_RATE,
  TERM_YEAR_PRESETS,
  buildBankFinancingCopySummary,
  buildDirectFlowWhatsAppMessage,
  calculateBankFinancing,
  calculateDirectFlow,
  calculateInccFactor,
  calculateShortStayRental,
  calculateSliderProgressPercent,
  clampAnnualInterestRate,
  clampPropertyValue,
  clampTermYears,
  formatBankFinancingAnnouncement,
  formatCompactThousandBRL,
  formatDecimalPtBr,
  formatDirectDefaultValueHint,
  formatDirectEqualPlanLabel,
  formatDirectHybridPlanLabel,
  formatDirectInccRateLabel,
  formatDirectIntermediateCountLabel,
  formatDirectIntermediateRowLabel,
  formatDirectMonthList,
  formatDirectTermSummary,
  formatPercentPtBr,
  getDirectBalancePercent,
  getPreKeysEquityPercent,
  resolveDirectPlanConfig,
  resolveInitialPropertyValue,
} from './launch-simulator.calculations';
import {
  buildBankFinancingQueryParams,
  buildBankFinancingShareUrl,
  parsePtBrDecimal,
  parseSimulatorQueryParams,
} from './launch-simulator-url.helpers';
import {
  buildBankFinancingDisplayValues,
  buildBankFinancingWhatsAppMessage,
} from './launch-bank-financing-inputs.helpers';
import { SIMULATOR_GLOSSARY, extractGlossaryTermsFromText } from './launch-simulator.glossary';
import {
  MAX_ADAPTIVE_SLIDER_STEPS,
  buildPricePresets,
  computeAdaptiveSliderStep,
  formatCompactPresetPrice,
  parseCurrencyDigits,
} from './simulator-price-control.helpers';

const DIRECT_FLOW_CONFIG: LaunchDirectFlowConfig = {
  modelo: 'Obra a preço de custo',
  valorPadrao: 298_000,
  valorMinimo: 280_000,
  valorMaximo: 420_000,
  passo: 2_000,
  sinalPercentual: 30,
  sinalParcelas: 3,
  prazosMeses: [36, 40],
  planoHibridoMensalPercentual: 40,
  planoHibridoAnualPercentual: 10,
  planoHibridoAnuaisMeses: [12, 24],
  planoHibridoChavesPercentual: 10,
  inccSimuladoAnual: 0.05,
  observacao: 'Simulação ilustrativa.',
};

describe('launch-simulator.calculations', () => {
  describe('resolveInitialPropertyValue & clampPropertyValue', () => {
    it('returns default property value when price is missing, zero, negative, or non-finite', () => {
      expect(resolveInitialPropertyValue(undefined)).toBe(DEFAULT_PROPERTY_VALUE);
      expect(resolveInitialPropertyValue(0)).toBe(DEFAULT_PROPERTY_VALUE);
      expect(resolveInitialPropertyValue(-100_000)).toBe(DEFAULT_PROPERTY_VALUE);
      expect(resolveInitialPropertyValue(Number.NaN)).toBe(DEFAULT_PROPERTY_VALUE);
      expect(resolveInitialPropertyValue(Number.POSITIVE_INFINITY)).toBe(DEFAULT_PROPERTY_VALUE);
    });

    it('clamps initial property values to min and max bounds', () => {
      expect(resolveInitialPropertyValue(150_000)).toBe(MIN_PROPERTY_VALUE);
      expect(resolveInitialPropertyValue(500_000)).toBe(500_000);
      expect(resolveInitialPropertyValue(3_500_000)).toBe(MAX_PROPERTY_VALUE);
    });

    it('clamps arbitrary values with custom bounds and falls back to min on NaN', () => {
      expect(clampPropertyValue(250_000, 280_000, 420_000)).toBe(280_000);
      expect(clampPropertyValue(450_000, 280_000, 420_000)).toBe(420_000);
      expect(clampPropertyValue(310_000, 280_000, 420_000)).toBe(310_000);
      expect(clampPropertyValue(Number.NaN, 280_000, 420_000)).toBe(280_000);
    });
  });

  describe('calculateSliderProgressPercent', () => {
    it('computes normalized 0-100 progress percentage and clamps edge cases', () => {
      expect(calculateSliderProgressPercent(250_000, 250_000, 2_000_000)).toBe(0);
      expect(calculateSliderProgressPercent(2_000_000, 250_000, 2_000_000)).toBe(100);
      expect(calculateSliderProgressPercent(350_000, 280_000, 420_000)).toBe(50);
      expect(calculateSliderProgressPercent(100_000, 250_000, 2_000_000)).toBe(0);
      expect(calculateSliderProgressPercent(5_000_000, 250_000, 2_000_000)).toBe(100);
      expect(calculateSliderProgressPercent(300_000, 300_000, 300_000)).toBe(0);
      expect(calculateSliderProgressPercent(Number.NaN, 250_000, 2_000_000)).toBe(0);
    });
  });

  describe('formatDirectTermSummary', () => {
    it('formats 0, 1, 2, and 3+ term options in pt-BR', () => {
      expect(formatDirectTermSummary([])).toBe('');
      expect(formatDirectTermSummary([37])).toBe('37 meses');
      expect(formatDirectTermSummary([36, 40])).toBe('36 ou 40 meses');
      expect(formatDirectTermSummary([24, 36, 40])).toBe('24, 36 ou 40 meses');
    });
  });

  describe('calculateDirectFlow', () => {
    it('calculates nominal equal-installment direct flow with zero balloons', () => {
      const result = calculateDirectFlow({
        propertyValue: 298_000,
        planType: 'equal',
        termMonths: 36,
        inccRate: 0,
        config: DIRECT_FLOW_CONFIG,
      });

      expect(result.sinalTotal).toBe(89_400);
      expect(result.sinalInstallment).toBe(29_800);
      expect(Math.round(result.monthlyBase)).toBe(5_794);
      expect(result.annualBalloon).toBe(0);
      expect(result.keysBalloon).toBe(0);
      expect(result.projectedTotal).toBe(298_000);
    });

    it('calculates hybrid plan with annual and keys balloons and 5% annual INCC', () => {
      const result = calculateDirectFlow({
        propertyValue: 298_000,
        planType: 'hybrid',
        termMonths: 36,
        inccRate: 0.05,
        config: DIRECT_FLOW_CONFIG,
      });

      expect(result.sinalTotal).toBe(89_400);
      expect(Math.round(result.monthlyBase)).toBe(3_311);
      expect(result.annualBalloon).toBe(29_800);
      expect(result.keysBalloon).toBe(29_800);
      expect(result.projectedKeysBalloon).toBe(34_497);
      expect(result.projectedTotal).toBeGreaterThan(298_000);
    });

    it('exposes INCC-compounded projectedKeysBalloon matching bank financing handoff across all four launches', () => {
      const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
      const upsideTerm = upside.fluxoDireto!.prazosMeses[0] ?? 37;
      const upsideDirect = calculateDirectFlow({
        propertyValue: upside.fluxoDireto!.valorPadrao,
        planType: 'hybrid',
        termMonths: upsideTerm,
        inccRate: upside.fluxoDireto!.inccSimuladoAnual,
        config: upside.fluxoDireto!,
      });
      expect(upsideDirect.keysBalloon).toBe(405_554);
      expect(upsideDirect.projectedKeysBalloon).toBe(471_392);

      const upsideNominal = calculateDirectFlow({
        propertyValue: upside.fluxoDireto!.valorPadrao,
        planType: 'hybrid',
        termMonths: upsideTerm,
        inccRate: 0,
        config: upside.fluxoDireto!,
      });
      expect(upsideNominal.projectedKeysBalloon).toBe(upsideNominal.keysBalloon);

      expect(calculateInccFactor(0, 36)).toBe(1);
      expect(calculateInccFactor(0.05, 0)).toBe(1);
      expect(calculateInccFactor(0.05, 36)).toBeCloseTo(1.157625, 6);

      for (const launch of LANCAMENTOS) {
        if (!launch.fluxoDireto) continue;
        const termMonths = launch.fluxoDireto.prazosMeses[0] ?? 36;
        const inccRate = launch.fluxoDireto.inccSimuladoAnual;
        const direct = calculateDirectFlow({
          propertyValue: launch.fluxoDireto.valorPadrao,
          planType: 'hybrid',
          termMonths,
          inccRate,
          config: launch.fluxoDireto,
        });
        const adjustedPropertyValue = Math.round(
          launch.fluxoDireto.valorPadrao * calculateInccFactor(inccRate, termMonths),
        );
        const bank = calculateBankFinancing({
          propertyValue: adjustedPropertyValue,
          downPaymentPercent: getPreKeysEquityPercent(launch.fluxoDireto),
          fgtsAmount: 0,
          termYears: 30,
        });
        expect(Math.abs(bank.financedAmount - direct.projectedKeysBalloon)).toBeLessThanOrEqual(1);
      }
    });

    it('handles boundary zero term months and zero sinal parcelas without NaN', () => {
      const result = calculateDirectFlow({
        propertyValue: 300_000,
        planType: 'equal',
        termMonths: 0,
        inccRate: 0.05,
        config: { ...DIRECT_FLOW_CONFIG, sinalParcelas: 0 },
      });

      expect(result.sinalInstallment).toBe(0);
      expect(result.monthlyBase).toBe(0);
      expect(Number.isFinite(result.projectedTotal)).toBe(true);
    });
  });

  describe('calculateBankFinancing', () => {
    it('computes down payment, financed principal, monthly installment, and suggested income', () => {
      const result = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 30,
      });

      expect(result.cashDownPayment).toBe(100_000);
      expect(result.maxFgts).toBe(300_000);
      expect(result.clampedFgts).toBe(0);
      expect(result.downPaymentTotal).toBe(100_000);
      expect(result.financedAmount).toBe(400_000);
      expect(result.estimatedMonthlyPayment).toBeGreaterThan(3_000);
      expect(result.suggestedFamilyIncome).toBe(Math.round(result.estimatedMonthlyPayment * 3.33));
    });

    it('clamps FGTS to 80% max entry ratio and prevents negative FGTS', () => {
      const overMax = calculateBankFinancing({
        propertyValue: 300_000,
        downPaymentPercent: 70,
        fgtsAmount: 100_000,
        termYears: 30,
      });
      expect(overMax.cashDownPayment).toBe(210_000);
      expect(overMax.maxFgts).toBe(30_000);
      expect(overMax.clampedFgts).toBe(30_000);
      expect(overMax.downPaymentTotal).toBe(240_000);
      expect(overMax.financedAmount).toBe(60_000);

      const negativeFgts = calculateBankFinancing({
        propertyValue: 400_000,
        downPaymentPercent: 20,
        fgtsAmount: -50_000,
        termYears: 30,
      });
      expect(negativeFgts.clampedFgts).toBe(0);
      expect(negativeFgts.financedAmount).toBe(320_000);
    });

    it('returns zero monthly payment when termYears or financed principal is zero', () => {
      const zeroTerm = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 0,
      });
      expect(zeroTerm.estimatedMonthlyPayment).toBe(0);
      expect(zeroTerm.suggestedFamilyIncome).toBe(0);

      const fullDown = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 100,
        fgtsAmount: 50_000,
        termYears: 30,
      });
      expect(fullDown.maxFgts).toBe(0);
      expect(fullDown.clampedFgts).toBe(0);
      expect(fullDown.financedAmount).toBe(0);
      expect(fullDown.estimatedMonthlyPayment).toBe(0);
      expect(fullDown.sacFirstInstallment).toBe(0);
      expect(fullDown.sacLastInstallment).toBe(0);
      expect(fullDown.priceInstallment).toBe(0);
      expect(fullDown.totalInterestPaid).toBe(0);
      expect(fullDown.totalFinancedCost).toBe(0);
    });

    it('defaults to Tabela SAC and computes exact first and last SAC installments and total interest', () => {
      const result = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 30,
      });

      const months = 360;
      const amortization = 400_000 / months;
      const expectedFirst = amortization + 400_000 * MONTHLY_INTEREST_RATE;
      const expectedLast = amortization * (1 + MONTHLY_INTEREST_RATE);
      const expectedTotalCost = ((expectedFirst + expectedLast) / 2) * months;

      expect(result.amortizationSystem).toBe('sac');
      expect(result.annualInterestRate).toBe(ANNUAL_INTEREST_RATE);
      expect(result.sacFirstInstallment).toBeCloseTo(expectedFirst, 6);
      expect(result.sacLastInstallment).toBeCloseTo(expectedLast, 6);
      expect(result.estimatedMonthlyPayment).toBeCloseTo(expectedFirst, 6);
      expect(result.lastMonthlyPayment).toBeCloseTo(expectedLast, 6);
      expect(result.sacFirstInstallment).toBeGreaterThan(result.sacLastInstallment);
      expect(result.totalFinancedCost).toBeCloseTo(expectedTotalCost, 4);
      expect(result.totalInterestPaid).toBeCloseTo(expectedTotalCost - 400_000, 4);
    });

    it('matches Tabela Price PMT parity at 9.99% and incurs more total interest than SAC', () => {
      const sac = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 30,
        amortizationSystem: 'sac',
      });
      const price = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 30,
        amortizationSystem: 'price',
      });

      const factor = Math.pow(1 + MONTHLY_INTEREST_RATE, 360);
      const expectedPmt = (400_000 * (MONTHLY_INTEREST_RATE * factor)) / (factor - 1);

      expect(price.amortizationSystem).toBe('price');
      expect(price.priceInstallment).toBeCloseTo(expectedPmt, 6);
      expect(price.estimatedMonthlyPayment).toBeCloseTo(expectedPmt, 6);
      expect(price.lastMonthlyPayment).toBeCloseTo(expectedPmt, 6);
      expect(price.totalFinancedCost).toBeCloseTo(expectedPmt * 360, 4);
      expect(price.totalInterestPaid).toBeGreaterThan(sac.totalInterestPaid);
      expect(sac.sacFirstInstallment).toBeGreaterThan(price.priceInstallment);
      expect(sac.sacLastInstallment).toBeLessThan(price.priceInstallment);
    });

    it('clamps custom annual interest rate to 5%-18% and supports 10-35 year terms', () => {
      expect(TERM_YEAR_PRESETS).toEqual([10, 20, 30, 35]);
      expect(clampAnnualInterestRate(0.01)).toBe(MIN_ANNUAL_INTEREST_RATE);
      expect(clampAnnualInterestRate(0.35)).toBe(MAX_ANNUAL_INTEREST_RATE);
      expect(clampAnnualInterestRate(Number.NaN)).toBe(ANNUAL_INTEREST_RATE);
      expect(clampTermYears(5)).toBe(10);
      expect(clampTermYears(45)).toBe(35);

      const lowRate = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 10,
        annualInterestRate: 0.02,
      });
      const highRate = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 35,
        annualInterestRate: 0.25,
      });

      expect(lowRate.annualInterestRate).toBe(MIN_ANNUAL_INTEREST_RATE);
      expect(highRate.annualInterestRate).toBe(MAX_ANNUAL_INTEREST_RATE);
      expect(lowRate.sacFirstInstallment).toBeGreaterThan(0);
      expect(highRate.sacFirstInstallment).toBeGreaterThan(lowRate.sacFirstInstallment);
    });

    it('computes Belo Horizonte closing costs (ITBI 3%, registry 1.2%, appraisal R$ 3.000) and totalCashNeeded', () => {
      expect(DEFAULT_BH_CLOSING_COST_CONFIG).toEqual({
        itbiRate: 0.03,
        registryRate: 0.012,
        appraisalFee: 3_000,
      });

      const result = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 25,
        fgtsAmount: 45_000,
        termYears: 30,
        annualInterestRate: 0.105,
      });

      expect(result.itbi).toBe(15_000);
      expect(result.registro).toBe(6_000);
      expect(result.vistoria).toBe(3_000);
      expect(result.totalClosingCosts).toBe(24_000);
      expect(result.downPaymentTotal).toBe(170_000);
      expect(result.totalCashNeeded).toBe(194_000);

      const customClosing = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 30,
        closingCostConfig: { itbiRate: 0.02, registryRate: 0.01, appraisalFee: 2_500 },
      });
      expect(customClosing.itbi).toBe(10_000);
      expect(customClosing.registro).toBe(5_000);
      expect(customClosing.vistoria).toBe(2_500);
      expect(customClosing.totalClosingCosts).toBe(17_500);
      expect(customClosing.totalCashNeeded).toBe(117_500);
    });

    it('formats announcements and copy summaries with amortization system, rate, installments, and closing costs', () => {
      const sacResult = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 25,
        fgtsAmount: 45_000,
        termYears: 30,
        amortizationSystem: 'sac',
        annualInterestRate: 0.105,
      });

      const announcement = formatBankFinancingAnnouncement(sacResult);
      expect(announcement).toContain('Tabela SAC');
      expect(announcement).toContain('10,5% a.a.');
      expect(announcement).toContain('última de');
      expect(announcement).toContain('24.000');

      const summary = buildBankFinancingCopySummary({
        launchName: 'Prime View',
        neighborhood: 'Estoril',
        propertyValue: 500_000,
        downPaymentPercent: 25,
        termYears: 30,
        result: sacResult,
      });
      expect(summary).toContain('Prime View (Estoril)');
      expect(summary).toContain('Tabela SAC');
      expect(summary).toContain('10,5% a.a.');
      expect(summary).toContain('ITBI');
      expect(summary).toContain('194.000');
    });
  });

  describe('launch-simulator-url.helpers', () => {
    it('parses pt-BR decimals and round-trips bank financing query parameters and share URLs', () => {
      expect(parsePtBrDecimal('10,5%')).toBe(10.5);
      expect(parsePtBrDecimal('9.99')).toBe(9.99);
      expect(parsePtBrDecimal('abc')).toBeNull();

      const params = buildBankFinancingQueryParams({
        propertyValue: 650_000,
        downPaymentPercent: 25,
        fgtsAmount: 45_000,
        termYears: 30,
        amortizationSystem: 'sac',
        annualInterestRate: 0.105,
      });
      expect(params).toEqual({
        modo: 'financiamento',
        valor: '650000',
        entrada: '25',
        fgts: '45000',
        prazo: '30',
        sistema: 'sac',
        juros: '10.5',
      });

      const shareUrl = buildBankFinancingShareUrl(
        'https://meuterraco.com.br/lancamentos/prime-view',
        {
          propertyValue: 650_000,
          downPaymentPercent: 25,
          fgtsAmount: 45_000,
          termYears: 30,
          amortizationSystem: 'price',
          annualInterestRate: 0.105,
        },
      );
      const parsed = parseSimulatorQueryParams(new URL(shareUrl).searchParams);
      expect(parsed).toEqual({
        hasAnyParam: true,
        mode: 'financing',
        propertyValue: 650_000,
        downPaymentPercent: 25,
        fgtsAmount: 45_000,
        termYears: 30,
        amortizationSystem: 'price',
        annualInterestRate: 0.105,
      });
      expect(new URL(shareUrl).hash).toBe('#simulador');
    });
  });

  describe('calculateShortStayRental', () => {
    it('matches Brumadinho 165 reference scenarios at 56% and 37% occupancy', () => {
      const base56 = calculateShortStayRental({
        acquisitionValue: 319_000,
        adr: 344,
        occupancyPct: 56,
        opexPct: 30,
        daysPerMonth: 30.4,
      });
      expect(Math.round(base56.monthlyNet)).toBe(4_099);
      expect(formatDecimalPtBr(base56.annualYieldPct, 1)).toBe('15,4');

      const conservative37 = calculateShortStayRental({
        acquisitionValue: 319_000,
        adr: 344,
        occupancyPct: 37,
        opexPct: 30,
        daysPerMonth: 30.4,
      });
      expect(Math.round(conservative37.monthlyNet)).toBe(2_709);
      expect(formatDecimalPtBr(conservative37.annualYieldPct, 1)).toBe('10,2');
    });

    it('clamps occupancy and opex percentages and handles zero acquisition value safely', () => {
      const zeroAcquisition = calculateShortStayRental({
        acquisitionValue: 0,
        adr: 344,
        occupancyPct: 120,
        opexPct: -10,
        daysPerMonth: 30,
      });
      expect(zeroAcquisition.nightsPerMonth).toBe(30);
      expect(zeroAcquisition.monthlyNet).toBe(zeroAcquisition.monthlyGross);
      expect(zeroAcquisition.annualYieldPct).toBe(0);

      const fullOpex = calculateShortStayRental({
        acquisitionValue: 300_000,
        adr: 300,
        occupancyPct: 50,
        opexPct: 150,
        daysPerMonth: 30,
      });
      expect(fullOpex.monthlyNet).toBe(0);
      expect(fullOpex.annualYieldPct).toBe(0);
    });
  });

  describe('formatting helpers', () => {
    it('formats exact thousands compactly and non-exact values as BRL currency', () => {
      expect(formatCompactThousandBRL(319_000)).toBe('R$ 319 mil');
      expect(formatCompactThousandBRL(298_500)).toContain('298.500');
    });

    it('formats percentages and INCC rates in pt-BR', () => {
      expect(formatPercentPtBr(92)).toBe('92%');
      expect(formatPercentPtBr(2.8)).toBe('2,8%');
      expect(formatDirectInccRateLabel(0.05)).toBe('5% a.a.');
      expect(formatDirectInccRateLabel(0.055)).toBe('5,5% a.a.');
    });

    it('derives direct-flow labels accurately for all four published launches', () => {
      const bySlug = (slug: string) => {
        const found = LANCAMENTOS.find((item) => item.slug === slug);
        if (!found?.fluxoDireto) {
          throw new Error(`Missing launch or fluxoDireto for ${slug}`);
        }
        return { item: found, fluxo: found.fluxoDireto };
      };

      const primeView = bySlug('prime-view');
      expect(getDirectBalancePercent(primeView.fluxo)).toBe(92);
      expect(getPreKeysEquityPercent(primeView.fluxo)).toBe(35);
      expect(formatDirectDefaultValueHint(primeView.fluxo)).toMatch(
        /^Padrão da tabela: R\$\s484\.676$/,
      );
      expect(formatDirectEqualPlanLabel(primeView.fluxo)).toBe('Mensais iguais (92%)');
      expect(formatDirectHybridPlanLabel(primeView.fluxo)).toBe(
        'Mensais (24%) + 1 intermediária + chaves (65%)',
      );
      expect(formatDirectIntermediateRowLabel(primeView.fluxo.planoHibridoAnuaisMeses)).toBe(
        '1 intermediária (mês 10)',
      );

      const upside = bySlug('upside-square');
      expect(getDirectBalancePercent(upside.fluxo)).toBe(92);
      expect(formatDirectEqualPlanLabel(upside.fluxo)).toBe('Mensais iguais (92%)');
      expect(formatDirectHybridPlanLabel(upside.fluxo)).toBe(
        'Mensais (10%) + 5 intermediárias + chaves (68%)',
      );
      expect(formatDirectIntermediateRowLabel(upside.fluxo.planoHibridoAnuaisMeses)).toBe(
        '5 intermediárias (meses 6, 12, 18, 24 e 30)',
      );

      const horizon = bySlug('horizon');
      expect(getDirectBalancePercent(horizon.fluxo)).toBe(95);
      expect(formatDirectEqualPlanLabel(horizon.fluxo)).toBe('Mensais iguais (95%)');
      expect(formatDirectHybridPlanLabel(horizon.fluxo)).toBe(
        'Mensais (21%) + 3 intermediárias + chaves (65%)',
      );
      expect(formatDirectIntermediateRowLabel(horizon.fluxo.planoHibridoAnuaisMeses)).toBe(
        '3 intermediárias (meses 6, 12 e 18)',
      );

      const brumadinho = bySlug('brumadinho-165');
      expect(getDirectBalancePercent(brumadinho.fluxo)).toBe(70);
      expect(formatDirectDefaultValueHint(brumadinho.fluxo)).toBe('Padrão da tabela: R$ 298 mil');
      expect(formatDirectEqualPlanLabel(brumadinho.fluxo)).toBe('Mensais iguais (70%)');
      expect(formatDirectHybridPlanLabel(brumadinho.fluxo)).toBe(
        'Mensais (40%) + 2 anuais + chaves (10%)',
      );
      expect(formatDirectIntermediateRowLabel(brumadinho.fluxo.planoHibridoAnuaisMeses)).toBe(
        '2 anuais (meses 12 e 24)',
      );
    });

    it('handles empty and single annual month lists cleanly', () => {
      expect(formatDirectIntermediateCountLabel([])).toBe('');
      expect(formatDirectMonthList([])).toBe('');
      expect(formatDirectIntermediateRowLabel([])).toBe('');
      expect(formatDirectIntermediateCountLabel([12])).toBe('1 anual');
      expect(formatDirectIntermediateRowLabel([12])).toBe('1 anual (mês 12)');
      expect(
        formatDirectHybridPlanLabel({
          ...DIRECT_FLOW_CONFIG,
          planoHibridoAnuaisMeses: [],
          planoHibridoChavesPercentual: 30,
        }),
      ).toBe('Mensais (40%) + chaves (30%)');
    });

    it('builds concise direct-flow WhatsApp messages with dynamic plan terms and launch-appropriate closing copy', () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const primeMessage = buildDirectFlowWhatsAppMessage({
        item: primeView,
        config: primeView.fluxoDireto!,
        planType: 'hybrid',
        termMonths: 19,
        formattedValue: 'R$ 484.676',
        formattedMonthlyBase: 'R$ 6.122',
      });
      expect(primeMessage).toContain('Prime View');
      expect(primeMessage).toContain('R$ 484.676');
      expect(primeMessage).toContain('mensais (24%) + 1 intermediária + chaves (65%)');
      expect(primeMessage).toContain('19 meses');
      expect(primeMessage).toContain('R$ 6.122/mês');
      expect(primeMessage).toContain('tabela atualizada e as condições comerciais');
      expect(primeMessage).not.toContain('pré-lançamento a preço de custo');
      expect(primeMessage).not.toContain('INCC simulado');

      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
      const brumadinhoMessage = buildDirectFlowWhatsAppMessage({
        item: brumadinho,
        config: brumadinho.fluxoDireto!,
        planType: 'equal',
        termMonths: 36,
        formattedValue: 'R$ 298.000',
        formattedMonthlyBase: 'R$ 5.794',
      });
      expect(brumadinhoMessage).toContain('Brumadinho 165');
      expect(brumadinhoMessage).toContain('mensais iguais (70%)');
      expect(brumadinhoMessage).toContain('36 meses');
      expect(brumadinhoMessage).toContain('R$ 5.794/mês');
      expect(brumadinhoMessage).toContain('pré-lançamento a preço de custo');
      expect(brumadinhoMessage).not.toContain('valores nominais');
    });

    it('builds concise two-sentence bank financing WhatsApp messages without closing costs or INCC parentheticals', () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const sacResult = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 30_000,
        termYears: 30,
        annualInterestRate: 0.0999,
        amortizationSystem: 'sac',
      });
      const sacDisplay = buildBankFinancingDisplayValues(500_000, sacResult);
      const sacMessage = buildBankFinancingWhatsAppMessage(primeView, 30, sacResult, sacDisplay);
      expect(sacMessage).toContain('Prime View');
      expect(sacMessage).toContain('500.000');
      expect(sacMessage).toContain('130.000');
      expect(sacMessage).toContain('30.000 de FGTS');
      expect(sacMessage).toContain('SAC');
      expect(sacMessage).toContain('30 anos');
      expect(sacMessage).toContain('/mês');
      expect(sacMessage).not.toContain('documentação');
      expect(sacMessage).not.toContain('INCC');
      expect(sacMessage).not.toContain('9,99%');

      const priceResult = calculateBankFinancing({
        propertyValue: 500_000,
        downPaymentPercent: 20,
        fgtsAmount: 0,
        termYears: 25,
        annualInterestRate: 0.0999,
        amortizationSystem: 'price',
      });
      const priceDisplay = buildBankFinancingDisplayValues(500_000, priceResult);
      const priceMessage = buildBankFinancingWhatsAppMessage(
        primeView,
        25,
        priceResult,
        priceDisplay,
      );
      expect(priceMessage).toContain('Tabela Price');
      expect(priceMessage).toContain('25 anos');
      expect(priceMessage).not.toContain('FGTS');
      expect(priceMessage).not.toContain('documentação');
    });
  });

  describe('SIMULATOR_GLOSSARY and extractGlossaryTermsFromText', () => {
    it('strips leading term prefixes and colons from all 10 glossary definitions', () => {
      const entries = Object.values(SIMULATOR_GLOSSARY);
      expect(entries.length).toBe(10);
      for (const entry of entries) {
        expect(entry.definition).not.toMatch(new RegExp(`^${entry.label}\\b`, 'i'));
        expect(entry.definition).not.toMatch(/^[^.]+:/);
        expect(entry.definition.charAt(0)).toBe(entry.definition.charAt(0).toUpperCase());
      }
    });

    it('excludes inline-rendered glossary terms from extracted compliance notes', () => {
      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
      const allRentalTerms = extractGlossaryTermsFromText(
        brumadinho.potencialLocacao?.avisoConformidade,
      );
      expect(allRentalTerms).toContain('pre-ir');
      expect(allRentalTerms).toContain('capex');
      expect(allRentalTerms).toContain('stj-2026');

      const dedupedRentalTerms = extractGlossaryTermsFromText(
        brumadinho.potencialLocacao?.avisoConformidade,
        ['pre-ir', 'opex'],
      );
      expect(dedupedRentalTerms).not.toContain('pre-ir');
      expect(dedupedRentalTerms).not.toContain('opex');
      expect(dedupedRentalTerms).toContain('capex');
      expect(dedupedRentalTerms).toContain('stj-2026');

      expect(
        extractGlossaryTermsFromText('Simulação indicativa (pré-IR).', ['pre-ir', 'opex']),
      ).toEqual([]);
      expect(
        extractGlossaryTermsFromText('Reajuste mensal pelo INCC sem juros remuneratórios.', [
          'incc',
        ]),
      ).toEqual(['juros-remuneratorios']);
    });
  });

  describe('adaptive slider steps and price presets', () => {
    it('caps slider step count at <= 60 across every published launch and bank financing', () => {
      for (const launch of LANCAMENTOS) {
        if (!launch.fluxoDireto) continue;
        const { valorMinimo, valorMaximo } = launch.fluxoDireto;
        const step = computeAdaptiveSliderStep(valorMinimo, valorMaximo);
        const steps = Math.ceil((valorMaximo - valorMinimo) / step);
        expect(steps).toBeLessThanOrEqual(MAX_ADAPTIVE_SLIDER_STEPS);
        expect(steps).toBeGreaterThanOrEqual(40);
      }

      const bankStep = computeAdaptiveSliderStep(MIN_PROPERTY_VALUE, MAX_PROPERTY_VALUE);
      const bankSteps = Math.ceil((MAX_PROPERTY_VALUE - MIN_PROPERTY_VALUE) / bankStep);
      expect(bankSteps).toBeLessThanOrEqual(MAX_ADAPTIVE_SLIDER_STEPS);
      expect(bankSteps).toBeGreaterThanOrEqual(40);
    });

    it('derives typology presets from Upside Square floor plans and quartiles when prices are absent', () => {
      const upside = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
      const upsidePresets = buildPricePresets(
        upside.plantas,
        upside.fluxoDireto!.valorMinimo,
        upside.fluxoDireto!.valorMaximo,
      );
      expect(upsidePresets.map((p) => p.value)).toEqual([596_403, 895_839, 1_097_902, 1_979_666]);

      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const quartilePresets = buildPricePresets(
        primeView.plantas,
        primeView.fluxoDireto!.valorMinimo,
        primeView.fluxoDireto!.valorMaximo,
      );
      expect(quartilePresets.length).toBe(4);
      expect(quartilePresets.at(0)?.value).toBe(primeView.fluxoDireto!.valorMinimo);
      expect(quartilePresets.at(-1)?.value).toBe(primeView.fluxoDireto!.valorMaximo);
    });

    it('parses BRL currency digits and formats compact preset prices', () => {
      expect(parseCurrencyDigits('R$ 895.839')).toBe(895_839);
      expect(parseCurrencyDigits('596403')).toBe(596_403);
      expect(parseCurrencyDigits('abc')).toBeNull();
      expect(formatCompactPresetPrice(596_403)).toBe('R$ 596 mil');
      expect(formatCompactPresetPrice(1_097_902)).toBe('R$ 1,10 mi');
    });
  });

  describe('resolveDirectPlanConfig', () => {
    it('defaults safely to hybrid-only when plan fields are omitted or config is nullish', () => {
      expect(resolveDirectPlanConfig(undefined)).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
      expect(resolveDirectPlanConfig(null)).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
      expect(resolveDirectPlanConfig({})).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
    });

    it('resolves single-plan and dual-plan configurations and respects planoPadrao', () => {
      expect(
        resolveDirectPlanConfig({ planosDisponiveis: ['hybrid'], planoPadrao: 'hybrid' }),
      ).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
      expect(resolveDirectPlanConfig({ planosDisponiveis: ['equal'] })).toEqual({
        availablePlans: ['equal'],
        defaultPlan: 'equal',
      });
      expect(
        resolveDirectPlanConfig({ planosDisponiveis: ['equal', 'hybrid'], planoPadrao: 'equal' }),
      ).toEqual({
        availablePlans: ['equal', 'hybrid'],
        defaultPlan: 'equal',
      });
      expect(
        resolveDirectPlanConfig({ planosDisponiveis: ['equal', 'hybrid'], planoPadrao: 'hybrid' }),
      ).toEqual({
        availablePlans: ['equal', 'hybrid'],
        defaultPlan: 'hybrid',
      });
    });

    it('falls back safely when planoPadrao is not in planosDisponiveis or duplicates exist', () => {
      expect(
        resolveDirectPlanConfig({ planosDisponiveis: ['hybrid', 'hybrid'], planoPadrao: 'equal' }),
      ).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
      expect(resolveDirectPlanConfig({ planoPadrao: 'equal' })).toEqual({
        availablePlans: ['hybrid'],
        defaultPlan: 'hybrid',
      });
    });
  });
});
