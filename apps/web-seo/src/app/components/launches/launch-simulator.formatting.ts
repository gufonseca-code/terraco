import {
  formatCurrencyBRL,
  normalizeSearchText,
  type DirectPlanType,
  type Lancamento,
  type LaunchDirectFlowConfig,
} from '../../core';

export function formatDirectTermSummary(prazosMeses: readonly number[]): string {
  if (prazosMeses.length === 0) return '';
  if (prazosMeses.length === 1) return `${prazosMeses[0]} meses`;
  if (prazosMeses.length === 2) return `${prazosMeses[0]} ou ${prazosMeses[1]} meses`;
  const head = prazosMeses.slice(0, -1).join(', ');
  return `${head} ou ${prazosMeses[prazosMeses.length - 1]} meses`;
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
