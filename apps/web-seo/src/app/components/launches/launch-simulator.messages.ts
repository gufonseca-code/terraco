import {
  formatCurrencyBRL,
  normalizeSearchText,
  type DirectPlanType,
  type Lancamento,
  type LaunchDirectFlowConfig,
} from '../../core';
import {
  formatDecimalPtBr,
  formatDirectEqualPlanLabel,
  formatDirectHybridPlanLabel,
  formatDirectInccRateLabel,
  type BankFinancingResult,
  type DirectFlowResult,
  type ShortStayResult,
} from './launch-simulator.calculations';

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
