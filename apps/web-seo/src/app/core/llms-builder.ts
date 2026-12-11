import { ARD_SPEC_VERSION } from './ai-discovery-builder';
import type { BairroGuide } from './bairros.types';
import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from './format.utils';
import {
  buildWhatsAppUrl,
  isValidGeoCoordinates,
  resolveLancamentoMaxPrice,
  type DirectPlanType,
  type Lancamento,
  type LaunchPilarGroup,
} from './lancamentos.helpers';

const PT_BR_PERCENT_NUMBER_FORMATTER = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 2,
});

function formatPercent(value: number): string {
  return `${PT_BR_PERCENT_NUMBER_FORMATTER.format(value)}%`;
}

function formatDirectPlanLabel(plan: DirectPlanType): string {
  return plan === 'equal' ? 'Mensais iguais (equal)' : 'Híbrido (hybrid)';
}

export interface BuildLlmsArtifactsOptions {
  readonly fallbackLastModified?: Date;
}

export interface LlmsArtifacts {
  readonly llmsTxt: string;
  readonly llmsFullTxt: string;
  readonly launchesBySlug: ReadonlyMap<string, string>;
  readonly bairrosBySlug: ReadonlyMap<string, string>;
  readonly lastModified: Date;
  readonly lastModifiedHeader: string;
}

function getPublishedLaunches(lancamentos: readonly Lancamento[]): Lancamento[] {
  return lancamentos.filter((item) => item.published !== false && item.slug.trim().length > 0);
}

function getPublishedBairros(bairros: readonly BairroGuide[]): BairroGuide[] {
  return bairros.filter((bairro) => bairro.published !== false && bairro.slug.trim().length > 0);
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Formats a positive finite BRL currency value using plain ASCII spaces
 * (e.g. `R$ 596.403`) so plain-text and markdown outputs stay clean for AI agents.
 */
export function formatCurrencyBrlPlain(value: number | undefined): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return BRL_CURRENCY_FORMATTER.format(value).replace(/\u00a0/g, ' ');
}

function parseValidTimestampMs(value: string | null | undefined): number | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  const candidate = dateOnlyMatch?.[1] ? `${dateOnlyMatch[1]}T00:00:00.000Z` : trimmed;
  const parsed = new Date(candidate);
  const ms = parsed.getTime();
  if (Number.isNaN(ms)) {
    return null;
  }
  if (dateOnlyMatch?.[1] && !parsed.toISOString().startsWith(dateOnlyMatch[1])) {
    return null;
  }
  return ms;
}

/**
 * Computes the latest valid `updatedAt` timestamp across published launches
 * and neighborhoods, falling back to `fallbackDate` when none are present.
 */
export function computeCatalogLastModified(
  lancamentos: readonly Pick<Lancamento, 'published' | 'slug' | 'updatedAt'>[],
  bairros: readonly Pick<BairroGuide, 'published' | 'slug' | 'updatedAt'>[],
  fallbackDate: Date = new Date(),
): Date {
  let latestMs: number | null = null;

  for (const item of lancamentos) {
    if (item.published === false || item.slug.trim().length === 0) {
      continue;
    }
    const ms = parseValidTimestampMs(item.updatedAt);
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }

  for (const bairro of bairros) {
    if (bairro.published === false || bairro.slug.trim().length === 0) {
      continue;
    }
    const ms = parseValidTimestampMs(bairro.updatedAt);
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }

  return latestMs !== null ? new Date(latestMs) : fallbackDate;
}

function buildLaunchesByNormalizedBairro(
  publishedLaunches: readonly Lancamento[],
): Map<string, Lancamento[]> {
  const map = new Map<string, Lancamento[]>();
  for (const launch of publishedLaunches) {
    const key = normalizeSearchText(launch.bairro);
    const existing = map.get(key);
    if (existing) {
      existing.push(launch);
    } else {
      map.set(key, [launch]);
    }
  }
  return map;
}

function findDirectBairroLaunches(
  bairro: BairroGuide,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly Lancamento[]>,
): Lancamento[] {
  const matchKeys =
    bairro.matchBairros.length > 0
      ? bairro.matchBairros.map((name) => normalizeSearchText(name)).filter(Boolean)
      : [normalizeSearchText(bairro.nome)];

  const directLaunches: Lancamento[] = [];
  const seenSlugs = new Set<string>();
  for (const key of matchKeys) {
    for (const launch of launchesByNormalizedBairro.get(key) ?? []) {
      if (!seenSlugs.has(launch.slug)) {
        seenSlugs.add(launch.slug);
        directLaunches.push(launch);
      }
    }
  }
  return directLaunches;
}

function formatLaunchIndexLine(baseUrl: string, item: Lancamento): string {
  const slug = item.slug.trim();
  const url = `${baseUrl}/lancamentos/${encodeURIComponent(slug)}`;
  const specParts: string[] = [];

  if (item.quartos.trim()) {
    specParts.push(item.quartos.trim());
  }
  if (item.tipologias.trim()) {
    specParts.push(`tipologias: ${item.tipologias.trim()}`);
  }
  if (item.metragem.trim()) {
    specParts.push(item.metragem.trim());
  }
  if (item.vagas.trim()) {
    specParts.push(item.vagas.trim());
  }
  const startingPrice = formatCurrencyBrlPlain(item.precoAPartirDe);
  if (startingPrice) {
    specParts.push(`a partir de ${startingPrice}`);
  }
  if (item.entrega?.trim()) {
    specParts.push(`entrega prevista para ${item.entrega.trim()}`);
  }
  if (item.construtora?.trim()) {
    specParts.push(item.construtora.trim());
  }

  const specs = specParts.length > 0 ? ensureSentenceEnding(specParts.join(', ')) : '';
  const resumo = ensureSentenceEnding(item.resumo);
  const summary = [specs, resumo].filter(Boolean).join(' ');

  return `- [${item.nome} — ${item.bairro}](${url}): ${summary}`;
}

function formatBairroIndexLine(
  baseUrl: string,
  bairro: BairroGuide,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly Lancamento[]>,
): string {
  const slug = bairro.slug.trim();
  const url = `${baseUrl}/bairros/${encodeURIComponent(slug)}`;
  const directLaunches = findDirectBairroLaunches(bairro, launchesByNormalizedBairro);
  const baseResumo = ensureSentenceEnding(bairro.resumo);

  if (directLaunches.length > 0) {
    const launchNames = directLaunches.map((item) => item.nome).join(', ');
    const label = directLaunches.length === 1 ? 'Lançamento ativo' : 'Lançamentos ativos';
    return `- [${bairro.nome}](${url}): ${baseResumo} ${label}: ${launchNames}.`;
  }

  const nearbyNotes: string[] = [];
  for (const nearbyName of bairro.nearbyBairros ?? []) {
    const trimmedNearby = nearbyName.trim();
    if (!trimmedNearby) {
      continue;
    }
    const nearbyLaunches = launchesByNormalizedBairro.get(normalizeSearchText(trimmedNearby)) ?? [];
    if (nearbyLaunches.length > 0) {
      const names = nearbyLaunches.map((item) => item.nome).join(', ');
      nearbyNotes.push(`${trimmedNearby} (${names})`);
    } else {
      nearbyNotes.push(trimmedNearby);
    }
  }

  const statusNote =
    nearbyNotes.length > 0
      ? `Sem lançamentos ativos no momento dentro do bairro; opções vizinhas em ${nearbyNotes.join(', ')}.`
      : 'Bairro de referência sem lançamentos ativos no momento.';

  return `- [${bairro.nome}](${url}): ${baseResumo} ${statusNote}`;
}

function formatPilarGroup(pilar: LaunchPilarGroup, subHeadingLevel: string): string[] {
  const lines: string[] = [`${subHeadingLevel} ${pilar.label}`, ''];
  for (const item of pilar.itens) {
    const trimmed = item.trim();
    if (trimmed) {
      lines.push(`- ${trimmed}`);
    }
  }
  if (pilar.subgrupos && pilar.subgrupos.length > 0) {
    for (const subgroup of pilar.subgrupos) {
      const title = subgroup.titulo.trim();
      if (title) {
        lines.push('', `**${title}**`);
      }
      for (const subItem of subgroup.itens) {
        const trimmed = subItem.trim();
        if (trimmed) {
          lines.push(`- ${trimmed}`);
        }
      }
    }
  }
  lines.push('');
  return lines;
}

function formatLaunchDetailBody(
  baseUrl: string,
  item: Lancamento,
  headingPrefix: '#' | '###',
): string[] {
  const slug = item.slug.trim();
  const canonicalUrl = `${baseUrl}/lancamentos/${encodeURIComponent(slug)}`;
  const sectionHeading = `${headingPrefix}#`;
  const subHeading = `${headingPrefix}##`;
  const lines: string[] = [`${headingPrefix} ${item.nome} — ${item.bairro}`, ''];

  if (item.tagline.trim()) {
    lines.push(`> ${item.tagline.trim()}`, '');
  }

  const location = [item.bairro, item.cidade, item.uf].filter(Boolean).join(', ');
  lines.push(`- **URL canônica:** ${canonicalUrl}`);
  if (location) {
    lines.push(`- **Localização:** ${location}`);
  }
  if (item.endereco.trim()) {
    lines.push(`- **Endereço:** ${item.endereco.trim()}`);
  }
  if (isValidGeoCoordinates(item.geo)) {
    lines.push(`- **Coordenadas:** ${item.geo.lat}, ${item.geo.lng}`);
  }
  if (item.construtora?.trim()) {
    lines.push(`- **Construtora / Incorporadora:** ${item.construtora.trim()}`);
  }
  if (item.badge.trim()) {
    lines.push(`- **Status:** ${item.badge.trim()}`);
  }
  if (item.quartos.trim()) {
    lines.push(`- **Quartos / Unidades:** ${item.quartos.trim()}`);
  }
  if (item.tipologias.trim()) {
    lines.push(`- **Tipologias:** ${item.tipologias.trim()}`);
  }
  if (item.metragem.trim()) {
    lines.push(`- **Metragem:** ${item.metragem.trim()}`);
  }
  if (item.vagas.trim()) {
    lines.push(`- **Vagas:** ${item.vagas.trim()}`);
  }

  const startingPrice = formatCurrencyBrlPlain(item.precoAPartirDe);
  if (startingPrice) {
    lines.push(`- **Preço a partir de:** ${startingPrice}`);
  }
  const maxPrice = formatCurrencyBrlPlain(resolveLancamentoMaxPrice(item));
  if (maxPrice) {
    lines.push(`- **Preço até:** ${maxPrice}`);
  }
  const minDownPayment = formatCurrencyBrlPlain(item.entradaMinima);
  if (minDownPayment) {
    lines.push(`- **Entrada mínima estimada:** ${minDownPayment}`);
  }
  if (item.precoMetroQuadrado?.trim()) {
    lines.push(`- **Preço por m²:** ${item.precoMetroQuadrado.trim()}`);
  }
  if (item.entrega?.trim()) {
    lines.push(`- **Previsão de entrega:** ${item.entrega.trim()}`);
  }
  if (item.estrutura?.trim()) {
    lines.push(`- **Estrutura:** ${item.estrutura.trim()}`);
  }
  if (item.projetos?.trim()) {
    lines.push(`- **Projetos assinados:** ${item.projetos.trim()}`);
  }
  if (item.registro?.trim()) {
    lines.push(`- **Registro de incorporação:** ${item.registro.trim()}`);
  }
  if (item.visita) {
    const visitParts: string[] = [];
    if (typeof item.visita.decoradoDisponivel === 'boolean') {
      visitParts.push(
        item.visita.decoradoDisponivel
          ? 'Apartamento decorado disponível para visita presencial'
          : 'Sem apartamento decorado disponível (atendimento sob consulta)',
      );
    }
    if (item.visita.localPresencial?.trim()) {
      visitParts.push(`Local presencial: ${item.visita.localPresencial.trim()}`);
    }
    if (visitParts.length > 0) {
      lines.push(`- **Visitas:** ${visitParts.join(' · ')}`);
    }
  }
  if (parseValidTimestampMs(item.updatedAt) !== null && item.updatedAt) {
    lines.push(`- **Atualizado em:** ${item.updatedAt.trim()}`);
  }
  const contactMessage = item.whatsappMensagem?.trim();
  if (contactMessage) {
    lines.push(`- **Contato via WhatsApp:** ${buildWhatsAppUrl(contactMessage)}`);
  }
  lines.push('');

  if (item.resumo.trim()) {
    lines.push(`${sectionHeading} Resumo`, '', item.resumo.trim(), '');
  }

  if (item.diferenciais.length > 0) {
    lines.push(`${sectionHeading} Diferenciais`, '');
    for (const diff of item.diferenciais) {
      const trimmed = diff.trim();
      if (trimmed) {
        lines.push(`- ${trimmed}`);
      }
    }
    lines.push('');
  }

  if (item.pilares && item.pilares.length > 0) {
    lines.push(`${sectionHeading} Lazer e Infraestrutura`, '');
    for (const pilar of item.pilares) {
      lines.push(...formatPilarGroup(pilar, subHeading));
    }
  }

  if (item.plantas && item.plantas.length > 0) {
    lines.push(`${sectionHeading} Plantas`, '');
    for (const planta of item.plantas) {
      const details: string[] = [planta.categoria, planta.metragem, planta.quartos, planta.banhos]
        .map((part) => part.trim())
        .filter(Boolean);
      if (planta.unidades?.trim()) {
        details.push(planta.unidades.trim());
      }
      const planPrice = formatCurrencyBrlPlain(planta.precoAPartirDe);
      if (planPrice) {
        details.push(`a partir de ${planPrice}`);
      }
      const planDownPayment = formatCurrencyBrlPlain(planta.entradaExemplo);
      if (planDownPayment) {
        details.push(`entrada exemplo ${planDownPayment}`);
      }
      if (planta.parcelaExemplo?.trim()) {
        details.push(planta.parcelaExemplo.trim());
      }
      if (planta.destaque?.trim()) {
        details.push(planta.destaque.trim());
      }
      lines.push(`- **${planta.titulo.trim()}**: ${details.join(' · ')}`);
    }
    if (item.plantasObservacao?.trim()) {
      lines.push('', `_${item.plantasObservacao.trim()}_`);
    }
    lines.push('');
  }

  if (item.entorno && item.entorno.length > 0) {
    lines.push(`${sectionHeading} Entorno e Mobilidade`, '');
    for (const place of item.entorno) {
      const modeLabel = place.modo === 'a-pe' ? 'a pé' : place.modo === 'carro' ? 'de carro' : '';
      const travel = [place.tempo.trim(), modeLabel].filter(Boolean).join(' ');
      lines.push(`- ${place.local.trim()}${travel ? ` (${travel})` : ''}`);
    }
    lines.push('');
  }

  if ((item.condicoesEspeciais && item.condicoesEspeciais.length > 0) || item.fluxoDireto) {
    lines.push(`${sectionHeading} Condições Especiais e Pagamento`, '');
    for (const condition of item.condicoesEspeciais ?? []) {
      const trimmed = condition.trim();
      if (trimmed) {
        lines.push(`- ${trimmed}`);
      }
    }
    if (item.fluxoDireto) {
      const flow = item.fluxoDireto;
      const minVal = formatCurrencyBrlPlain(flow.valorMinimo);
      const maxVal = formatCurrencyBrlPlain(flow.valorMaximo);
      const range = minVal && maxVal ? ` (${minVal} a ${maxVal})` : '';
      lines.push(`- **Modelo:** ${flow.modelo.trim()}${range}`);

      if (
        typeof flow.sinalPercentual === 'number' &&
        Number.isFinite(flow.sinalPercentual) &&
        flow.sinalPercentual > 0
      ) {
        const parcelasNote =
          typeof flow.sinalParcelas === 'number' &&
          Number.isFinite(flow.sinalParcelas) &&
          flow.sinalParcelas > 0
            ? flow.sinalParcelas === 1
              ? ' (à vista / 1 parcela)'
              : ` em ${flow.sinalParcelas} parcelas`
            : '';
        lines.push(`- **Sinal:** ${formatPercent(flow.sinalPercentual)}${parcelasNote}`);
      }

      if (flow.prazosMeses.length > 0) {
        const prazos = flow.prazosMeses.map((months) => `${months} meses`).join(', ');
        lines.push(`- **Prazos disponíveis:** ${prazos}`);
      }

      if (flow.planosDisponiveis && flow.planosDisponiveis.length > 0) {
        const plans = flow.planosDisponiveis.map(formatDirectPlanLabel).join(', ');
        lines.push(`- **Planos disponíveis:** ${plans}`);
      }

      if (flow.planoPadrao) {
        lines.push(`- **Plano padrão:** ${formatDirectPlanLabel(flow.planoPadrao)}`);
      }

      const hybridParts: string[] = [];
      if (
        typeof flow.planoHibridoMensalPercentual === 'number' &&
        Number.isFinite(flow.planoHibridoMensalPercentual) &&
        flow.planoHibridoMensalPercentual > 0
      ) {
        hybridParts.push(`${formatPercent(flow.planoHibridoMensalPercentual)} em parcelas mensais`);
      }
      if (
        typeof flow.planoHibridoAnualPercentual === 'number' &&
        Number.isFinite(flow.planoHibridoAnualPercentual) &&
        flow.planoHibridoAnualPercentual > 0
      ) {
        const monthsNote =
          flow.planoHibridoAnuaisMeses.length > 0
            ? ` (meses ${flow.planoHibridoAnuaisMeses.join(', ')})`
            : '';
        hybridParts.push(
          `${formatPercent(flow.planoHibridoAnualPercentual)} por parcela intermediária/anual${monthsNote}`,
        );
      }
      if (
        typeof flow.planoHibridoChavesPercentual === 'number' &&
        Number.isFinite(flow.planoHibridoChavesPercentual) &&
        flow.planoHibridoChavesPercentual > 0
      ) {
        hybridParts.push(`${formatPercent(flow.planoHibridoChavesPercentual)} nas chaves`);
      }
      if (hybridParts.length > 0) {
        lines.push(`- **Composição do plano híbrido:** ${hybridParts.join(' · ')}`);
      }

      if (
        typeof flow.inccSimuladoAnual === 'number' &&
        Number.isFinite(flow.inccSimuladoAnual) &&
        flow.inccSimuladoAnual >= 0
      ) {
        lines.push(
          `- **INCC simulado anual:** ${formatPercent(flow.inccSimuladoAnual * 100)} a.a.`,
        );
      }

      if (flow.tabelaValidadeAte?.trim()) {
        lines.push(`- **Validade da tabela de referência:** ${flow.tabelaValidadeAte.trim()}`);
      }

      if (flow.observacao.trim()) {
        lines.push(`- ${flow.observacao.trim()}`);
      }
    }
    lines.push('');
  }

  if (item.potencialLocacao) {
    const rental = item.potencialLocacao;
    lines.push(`${sectionHeading} Potencial de Locação`, '');

    if (rental.longaDuracao.length > 0) {
      lines.push(`${subHeading} Locação de Longa Duração`, '');
      for (const option of rental.longaDuracao) {
        const monthly = formatCurrencyBrlPlain(option.mensalBruto);
        const annual = formatCurrencyBrlPlain(option.anualBruto);
        const values = [monthly ? `${monthly}/mês bruto` : '', annual ? `${annual}/ano bruto` : '']
          .filter(Boolean)
          .join(' · ');
        const detail = option.detalhe?.trim() ? ` (${option.detalhe.trim()})` : '';
        lines.push(`- **${option.configuracao.trim()}**: ${values}${detail}`);
      }
      lines.push('');
    }

    if (rental.curtaDuracao) {
      const shortStay = rental.curtaDuracao;
      lines.push(`${subHeading} Premissas de Curta Duração (Short-Stay)`, '');
      if (shortStay.fonteMercado.trim()) {
        lines.push(`- **Fonte de mercado:** ${shortStay.fonteMercado.trim()}`);
      }
      lines.push(
        `- **Anúncios ativos em BH:** ${shortStay.anunciosAtivosBh} (crescimento anual de oferta: ${formatPercent(shortStay.crescimentoOfertaAnualPct)})`,
      );
      const avgDailyRate = formatCurrencyBrlPlain(shortStay.diariaMediaBh);
      const dailyOptions = shortStay.diariasOpcoes
        .map((value) => formatCurrencyBrlPlain(value))
        .filter((value): value is string => Boolean(value));
      if (avgDailyRate) {
        const optionsNote =
          dailyOptions.length > 0 ? ` (opções simuladas: ${dailyOptions.join(', ')})` : '';
        lines.push(`- **Diária média em BH:** ${avgDailyRate}${optionsNote}`);
      }
      const occupancyOptions = shortStay.ocupacoesOpcoesPct.map(formatPercent).join(', ');
      lines.push(
        `- **Ocupação base em BH:** ${formatPercent(shortStay.ocupacaoBaseBhPct)} · **Ocupação padrão simulada:** ${formatPercent(shortStay.ocupacaoPadraoPct)}${occupancyOptions ? ` (opções: ${occupancyOptions})` : ''}`,
      );
      const refValue = formatCurrencyBrlPlain(shortStay.valorReferenciaPadrao);
      const refOptions = shortStay.valoresReferenciaOpcoes
        .map((value) => formatCurrencyBrlPlain(value))
        .filter((value): value is string => Boolean(value));
      if (refValue) {
        const optionsNote = refOptions.length > 0 ? ` (opções: ${refOptions.join(', ')})` : '';
        lines.push(`- **Valor de referência padrão:** ${refValue}${optionsNote}`);
      }
      lines.push(
        `- **Despesas operacionais (OpEx) padrão:** ${formatPercent(shortStay.opexPadraoPct)} · **Base mensal:** ${shortStay.diasPorMes} dias/mês`,
      );
      lines.push('');
    }

    if (rental.avisoConformidade.trim()) {
      lines.push(`_${rental.avisoConformidade.trim()}_`, '');
    }
  }

  if (
    (item.comparativoMercado && item.comparativoMercado.length > 0) ||
    item.comparativoObservacao?.trim()
  ) {
    lines.push(`${sectionHeading} Comparativo de Mercado`, '');
    for (const benchmark of item.comparativoMercado ?? []) {
      const highlight = benchmark.destaque ? ' [referência]' : '';
      const parts = [
        benchmark.areaReferencia.trim(),
        benchmark.precoMetroQuadrado.trim(),
        benchmark.detalhe?.trim() ?? '',
      ].filter(Boolean);
      lines.push(
        `- **${benchmark.nome.trim()}** (${benchmark.bairro.trim()})${highlight}: ${parts.join(' · ')}`,
      );
    }
    if (item.comparativoObservacao?.trim()) {
      lines.push('', `_${item.comparativoObservacao.trim()}_`);
    }
    lines.push('');
  }

  if (item.contextoBairro) {
    const context = item.contextoBairro;
    lines.push(`${sectionHeading} Contexto do Bairro`, '');
    if (context.titulo.trim()) {
      lines.push(`- **Título:** ${context.titulo.trim()}`);
    }
    if (context.fonte.trim()) {
      lines.push(`- **Fonte:** ${context.fonte.trim()}`);
    }
    for (const indicator of context.indicadores) {
      const value = indicator.valor.trim();
      const label = indicator.rotulo.trim();
      if (value || label) {
        lines.push(`- **${value}** — ${label}`);
      }
    }
    if (context.resumoDemanda.trim()) {
      lines.push('', context.resumoDemanda.trim());
    }
    lines.push('');
  }

  if (item.faqs && item.faqs.length > 0) {
    lines.push(`${sectionHeading} Perguntas Frequentes`, '');
    for (const faq of item.faqs) {
      lines.push(`${subHeading} ${faq.pergunta.trim()}`, '', faq.resposta.trim(), '');
    }
  }

  if (item.avisosLegais && item.avisosLegais.length > 0) {
    lines.push(`${sectionHeading} Avisos Legais`, '');
    for (const notice of item.avisosLegais) {
      const trimmed = notice.trim();
      if (trimmed) {
        lines.push(`- ${trimmed}`);
      }
    }
    lines.push('');
  }

  return lines;
}

function formatBairroDetailBody(
  baseUrl: string,
  bairro: BairroGuide,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly Lancamento[]>,
  headingPrefix: '#' | '###',
): string[] {
  const slug = bairro.slug.trim();
  const canonicalUrl = `${baseUrl}/bairros/${encodeURIComponent(slug)}`;
  const sectionHeading = `${headingPrefix}#`;
  const subHeading = `${headingPrefix}##`;
  const directLaunches = findDirectBairroLaunches(bairro, launchesByNormalizedBairro);

  const lines: string[] = [
    `${headingPrefix} ${bairro.nome} — ${bairro.cidade} (${bairro.uf})`,
    '',
    `- **URL canônica:** ${canonicalUrl}`,
    `- **Região:** ${bairro.regiao}`,
  ];

  if (isValidGeoCoordinates(bairro.geo)) {
    lines.push(`- **Coordenadas:** ${bairro.geo.lat}, ${bairro.geo.lng}`);
  }
  if (parseValidTimestampMs(bairro.updatedAt) !== null && bairro.updatedAt) {
    lines.push(`- **Atualizado em:** ${bairro.updatedAt.trim()}`);
  }

  lines.push(
    '',
    `${sectionHeading} Visão Geral`,
    '',
    bairro.resumo.trim(),
    '',
    `${sectionHeading} Mobilidade`,
    '',
    bairro.mobilidade.trim(),
    '',
    `${sectionHeading} Serviços e Comércio`,
    '',
    bairro.servicos.trim(),
    '',
    `${sectionHeading} Perfil dos Imóveis`,
    '',
    bairro.perfilImoveis.trim(),
    '',
  );

  lines.push(`${sectionHeading} Lançamentos no Bairro`, '');
  if (directLaunches.length > 0) {
    for (const launch of directLaunches) {
      lines.push(formatLaunchIndexLine(baseUrl, launch));
    }
  } else {
    const nearby = (bairro.nearbyBairros ?? []).map((n) => n.trim()).filter(Boolean);
    if (nearby.length > 0) {
      lines.push(
        `Sem lançamentos ativos no momento dentro do bairro. Opções próximas disponíveis em: ${nearby.join(', ')}.`,
      );
    } else {
      lines.push('Bairro de referência sem lançamentos ativos no momento.');
    }
  }
  lines.push('');

  if (bairro.faqs.length > 0) {
    lines.push(`${sectionHeading} Perguntas Frequentes`, '');
    for (const faq of bairro.faqs) {
      lines.push(`${subHeading} ${faq.pergunta.trim()}`, '', faq.resposta.trim(), '');
    }
  }

  return lines;
}

/**
 * Builds the concise `/llms.txt` markdown index from published launches and
 * neighborhood guides, including unit types, typologies, area range, parking,
 * BRL starting price, delivery date, summary, and `/llms-full.txt` link.
 */
export function buildLlmsIndexMarkdown(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);
  const launchesByNormalizedBairro = buildLaunchesByNormalizedBairro(publishedLaunches);

  const launchLines = publishedLaunches.map((item) => formatLaunchIndexLine(baseUrl, item));
  const bairroLines = publishedBairros.map((bairro) =>
    formatBairroIndexLine(baseUrl, bairro, launchesByNormalizedBairro),
  );

  const sections: string[] = [
    '# Terraço',
    '',
    '> Curadoria de lançamentos imobiliários residenciais em Belo Horizonte (MG), com plantas claras, informações transparentes de metragem, vagas, preços e entrega, e atendimento direto no WhatsApp.',
    '',
    'O Terraço reúne lançamentos selecionados em bairros estratégicos de Belo Horizonte, permitindo comparar tipologias, áreas privativas, diferenciais de lazer e condições direto pelo site ou com um especialista via WhatsApp.',
    '',
    '## Páginas Principais',
    '',
    `- [Início](${baseUrl}/): Busca rápida por bairro ou lançamento e destaques selecionados em Belo Horizonte.`,
    `- [Catálogo de Lançamentos](${baseUrl}/lancamentos): Lista completa de empreendimentos com filtros via query string (\`q\`, \`bairro\`, \`tipologia\`, \`objetivo\`).`,
    `- [Guia de Bairros](${baseUrl}/bairros): Panorama dos bairros com lançamentos ativos e bairros de referência em Belo Horizonte.`,
    '',
    '## Lançamentos em Belo Horizonte',
    '',
    ...launchLines,
    '',
    '## Bairros Atendidos',
    '',
    ...bairroLines,
    '',
    '## Descoberta para Agentes de IA',
    '',
    `- [Catálogo Completo em Markdown (llms-full.txt)](${baseUrl}/llms-full.txt): Versão completa com endereços, coordenadas, plantas, pilares de lazer, entorno, fluxo direto, potencial de locação, comparativo de mercado, contexto do bairro, condições especiais e FAQs de todos os lançamentos e bairros.`,
    `- **Rotas Markdown por item:** \`${baseUrl}/lancamentos/:slug.md\` e \`${baseUrl}/bairros/:slug.md\` retornam a ficha completa em Markdown de cada lançamento ou guia de bairro.`,
    `- **Negociação de conteúdo:** Envie \`Accept: text/markdown\` (com peso superior a \`text/html\`) em \`/lancamentos/:slug\` ou \`/bairros/:slug\` para receber diretamente a versão em Markdown.`,
    `- [ARD Manifest](${baseUrl}/.well-known/ard.json): Catálogo Agentic Resource Discovery (ARD v${ARD_SPEC_VERSION}) com os recursos estruturados do domínio.`,
    `- [AI Catalog](${baseUrl}/.well-known/ai-catalog.json): Espelho estruturado do catálogo ARD v${ARD_SPEC_VERSION} para agentes de IA.`,
    `- [Sitemap XML](${baseUrl}/sitemap.xml): Mapa completo de URLs indexáveis do Terraço.`,
    '',
  ];

  return sections.join('\n');
}

/**
 * Builds a complete standalone markdown document for a single published launch.
 */
export function buildLaunchMarkdown(siteUrl: string, launch: Lancamento): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  return formatLaunchDetailBody(baseUrl, launch, '#').join('\n');
}

/**
 * Builds a complete standalone markdown document for a single published neighborhood guide.
 */
export function buildBairroMarkdown(
  siteUrl: string,
  bairro: BairroGuide,
  lancamentos: readonly Lancamento[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const launchesByNormalizedBairro = buildLaunchesByNormalizedBairro(publishedLaunches);
  return formatBairroDetailBody(baseUrl, bairro, launchesByNormalizedBairro, '#').join('\n');
}

/**
 * Builds the full `/llms-full.txt` markdown document containing complete details
 * for every published launch and neighborhood guide.
 */
export function buildLlmsFullMarkdown(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);
  const launchesByNormalizedBairro = buildLaunchesByNormalizedBairro(publishedLaunches);

  const lines: string[] = [
    '# Terraço — Catálogo Completo em Markdown',
    '',
    '> Catálogo completo de lançamentos imobiliários e guias de bairros em Belo Horizonte (MG) publicados pelo Terraço.',
    '',
    `- **Site oficial:** ${baseUrl}/`,
    `- **Índice resumido:** ${baseUrl}/llms.txt`,
    `- **ARD Manifest:** ${baseUrl}/.well-known/ard.json`,
    '',
    '## Lançamentos em Belo Horizonte',
    '',
  ];

  for (const launch of publishedLaunches) {
    lines.push(...formatLaunchDetailBody(baseUrl, launch, '###'));
  }

  lines.push('## Guias de Bairros em Belo Horizonte', '');

  for (const bairro of publishedBairros) {
    lines.push(...formatBairroDetailBody(baseUrl, bairro, launchesByNormalizedBairro, '###'));
  }

  return lines.join('\n');
}

/**
 * Builds all markdown artifacts (`/llms.txt`, `/llms-full.txt`, per-launch and
 * per-bairro markdown lookup maps, and `Last-Modified` metadata) from live catalog data.
 */
export function buildLlmsArtifacts(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
  options?: BuildLlmsArtifactsOptions,
): LlmsArtifacts {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);
  const launchesByNormalizedBairro = buildLaunchesByNormalizedBairro(publishedLaunches);

  const launchesBySlug = new Map<string, string>();
  for (const launch of publishedLaunches) {
    const slug = launch.slug.trim().toLowerCase();
    launchesBySlug.set(slug, formatLaunchDetailBody(baseUrl, launch, '#').join('\n'));
  }

  const bairrosBySlug = new Map<string, string>();
  for (const bairro of publishedBairros) {
    const slug = bairro.slug.trim().toLowerCase();
    bairrosBySlug.set(
      slug,
      formatBairroDetailBody(baseUrl, bairro, launchesByNormalizedBairro, '#').join('\n'),
    );
  }

  const lastModified = computeCatalogLastModified(
    publishedLaunches,
    publishedBairros,
    options?.fallbackLastModified ?? new Date(),
  );

  return {
    llmsTxt: buildLlmsIndexMarkdown(baseUrl, publishedLaunches, publishedBairros),
    llmsFullTxt: buildLlmsFullMarkdown(baseUrl, publishedLaunches, publishedBairros),
    launchesBySlug,
    bairrosBySlug,
    lastModified,
    lastModifiedHeader: lastModified.toUTCString(),
  };
}
