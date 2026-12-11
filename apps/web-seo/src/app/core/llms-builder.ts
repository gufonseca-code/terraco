import { ARD_SPEC_VERSION } from './ai-discovery-builder';
import type { BairroGuide } from './bairros.types';
import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from './format.utils';
import type { Lancamento, LaunchPilarGroup } from './lancamentos.helpers';
import { LEGAL_DOCUMENTS, type LegalDocumentKind } from './legal.data';

export interface BuildLlmsArtifactsOptions {
  readonly fallbackLastModified?: Date;
}

export interface LlmsArtifacts {
  readonly llmsTxt: string;
  readonly llmsFullTxt: string;
  readonly indexMd: string;
  readonly lancamentosMd: string;
  readonly bairrosMd: string;
  readonly privacidadeMd: string;
  readonly termosMd: string;
  readonly launchesBySlug: ReadonlyMap<string, string>;
  readonly launchesDataBySlug: ReadonlyMap<string, Lancamento>;
  readonly publishedLaunches: readonly Lancamento[];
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
  const maxPrice = formatCurrencyBrlPlain(item.precoMaximo);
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
      const minVal = formatCurrencyBrlPlain(item.fluxoDireto.valorMinimo);
      const maxVal = formatCurrencyBrlPlain(item.fluxoDireto.valorMaximo);
      const range = minVal && maxVal ? ` (${minVal} a ${maxVal})` : '';
      lines.push(`- **Modelo:** ${item.fluxoDireto.modelo.trim()}${range}`);
      if (item.fluxoDireto.observacao.trim()) {
        lines.push(`- ${item.fluxoDireto.observacao.trim()}`);
      }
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
  ];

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
    `- [Catálogo de Lançamentos](${baseUrl}/lancamentos): Lista completa de empreendimentos com filtros por bairro, tipologia e busca textual.`,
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
    `- [Catálogo Completo em Markdown (llms-full.txt)](${baseUrl}/llms-full.txt): Versão completa com endereços, plantas, pilares de lazer, entorno, condições especiais e FAQs de todos os lançamentos e bairros.`,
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
 * Builds the standalone `/index.md` markdown document for the homepage.
 */
export function buildHomeMarkdown(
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
    '# Terraço — Lançamentos Imobiliários em Belo Horizonte',
    '',
    '> Curadoria de lançamentos imobiliários residenciais em Belo Horizonte (MG), com plantas claras, informações transparentes de metragem, vagas, preços e entrega, e atendimento direto no WhatsApp.',
    '',
    `- **URL canônica:** ${baseUrl}`,
    `- **Lançamentos publicados:** ${publishedLaunches.length}`,
    `- **Guias de bairros publicados:** ${publishedBairros.length}`,
    '',
    'O Terraço reúne empreendimentos selecionados em bairros estratégicos de Belo Horizonte, permitindo explorar plantas, áreas privativas, diferenciais de lazer e condições comerciais sem cadastros obrigatórios.',
    '',
    '## Páginas Principais',
    '',
    `- [Catálogo de Lançamentos](${baseUrl}/lancamentos) ([Markdown](${baseUrl}/lancamentos.md)): Lista completa de empreendimentos com filtros por bairro, tipologia e busca textual.`,
    `- [Guia de Bairros](${baseUrl}/bairros) ([Markdown](${baseUrl}/bairros.md)): Panorama dos bairros com lançamentos ativos e bairros de referência em Belo Horizonte.`,
    `- [Comparar Lançamentos](${baseUrl}/comparar) ([Markdown](${baseUrl}/comparar.md)): Comparação lado a lado de metragem, dormitórios, vagas, preços e prazos de entrega.`,
    `- [Política de Privacidade](${baseUrl}/privacidade) ([Markdown](${baseUrl}/privacidade.md)): Transparência sobre dados, cookies opcionais e atendimento via WhatsApp.`,
    `- [Termos de Uso](${baseUrl}/termos) ([Markdown](${baseUrl}/termos.md)): Condições gerais de navegação e caráter informativo do catálogo.`,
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
    `- [Índice LLMs (llms.txt)](${baseUrl}/llms.txt)`,
    `- [Catálogo Completo (llms-full.txt)](${baseUrl}/llms-full.txt)`,
    `- [ARD Manifest](${baseUrl}/.well-known/ard.json)`,
    `- [Sitemap XML](${baseUrl}/sitemap.xml)`,
    '',
  ];

  return sections.join('\n');
}

/**
 * Builds the standalone `/lancamentos.md` markdown document listing all published launches.
 */
export function buildLancamentosIndexMarkdown(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const launchLines = publishedLaunches.map((item) => formatLaunchIndexLine(baseUrl, item));

  const lines: string[] = [
    '# Lançamentos Imobiliários em Belo Horizonte — Terraço',
    '',
    '> Curadoria de lançamentos imobiliários em Belo Horizonte: studios, 1 e 2 quartos com suíte, plantas claras e atendimento direto no WhatsApp.',
    '',
    `- **URL canônica:** ${baseUrl}/lancamentos`,
    `- **Total de lançamentos publicados:** ${publishedLaunches.length}`,
    `- **Comparar lançamentos:** ${baseUrl}/comparar.md`,
    '',
    '## Empreendimentos Publicados',
    '',
    ...(launchLines.length > 0
      ? launchLines
      : ['Nenhum lançamento publicado disponível no momento.']),
    '',
    '## Acesso em Markdown por Empreendimento',
    '',
    ...publishedLaunches.map(
      (item) =>
        `- [${item.nome} (${item.bairro})](${baseUrl}/lancamentos/${encodeURIComponent(item.slug.trim())}.md)`,
    ),
    '',
  ];

  return lines.join('\n');
}

/**
 * Builds the standalone `/bairros.md` markdown document listing all published neighborhood guides.
 */
export function buildBairrosIndexMarkdown(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);
  const launchesByNormalizedBairro = buildLaunchesByNormalizedBairro(publishedLaunches);
  const bairroLines = publishedBairros.map((bairro) =>
    formatBairroIndexLine(baseUrl, bairro, launchesByNormalizedBairro),
  );

  const lines: string[] = [
    '# Guias de Bairros em Belo Horizonte — Terraço',
    '',
    '> Panorama completo dos bairros atendidos em Belo Horizonte, com mobilidade, comércio, perfil dos imóveis e lançamentos ativos.',
    '',
    `- **URL canônica:** ${baseUrl}/bairros`,
    `- **Total de bairros publicados:** ${publishedBairros.length}`,
    '',
    '## Bairros Atendidos',
    '',
    ...(bairroLines.length > 0
      ? bairroLines
      : ['Nenhum guia de bairro publicado disponível no momento.']),
    '',
    '## Acesso em Markdown por Bairro',
    '',
    ...publishedBairros.map(
      (bairro) =>
        `- [${bairro.nome} (${bairro.regiao})](${baseUrl}/bairros/${encodeURIComponent(bairro.slug.trim())}.md)`,
    ),
    '',
  ];

  return lines.join('\n');
}

/**
 * Builds a standalone markdown document for `/privacidade.md` or `/termos.md`
 * from the shared `LEGAL_DOCUMENTS` source of truth.
 */
export function buildLegalMarkdown(siteUrl: string, kind: LegalDocumentKind): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const doc = LEGAL_DOCUMENTS[kind];
  const canonicalUrl = `${baseUrl}/${kind}`;

  const lines: string[] = [
    `# ${doc.title} — Terraço`,
    '',
    `> ${doc.subtitle}`,
    '',
    `- **URL canônica:** ${canonicalUrl}`,
    `- **Atualização:** ${doc.updatedAt}`,
    '',
  ];

  for (const section of doc.sections) {
    lines.push(`## ${section.title}`, '');
    for (const paragraph of section.paragraphs) {
      lines.push(paragraph, '');
    }
  }

  return lines.join('\n');
}

function escapeMarkdownTableCell(value: string | undefined): string {
  const cleaned = (value ?? '').trim().replace(/\s+/g, ' ');
  return cleaned ? cleaned.replace(/\|/g, '\\|') : '—';
}

/**
 * Builds a dynamic `/comparar.md` markdown document comparing the requested
 * launches side by side, or listing available launches when no slugs match or
 * none are provided.
 */
export function buildComparisonMarkdown(
  siteUrl: string,
  matchedLaunches: readonly Lancamento[],
  requestedSlugs: readonly string[],
  allPublishedLaunches: readonly Lancamento[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(allPublishedLaunches);

  if (matchedLaunches.length === 0) {
    const lines: string[] = [
      '# Comparar Lançamentos em Belo Horizonte — Terraço',
      '',
      '> Compare lançamentos imobiliários em Belo Horizonte lado a lado: metragem, dormitórios, vagas, previsão de entrega e condições comerciais.',
      '',
      `- **URL canônica:** ${baseUrl}/comparar`,
      `- **Uso em Markdown:** informe até 6 slugs separados por vírgula via \`${baseUrl}/comparar.md?comparar=slug1,slug2\`.`,
      '',
    ];

    if (requestedSlugs.length > 0) {
      lines.push(
        `Nenhum lançamento encontrado para os slugs informados: ${requestedSlugs.map((slug) => `\`${slug}\``).join(', ')}.`,
        '',
      );
    }

    lines.push('## Lançamentos Disponíveis para Comparação', '');
    if (publishedLaunches.length > 0) {
      for (const launch of publishedLaunches) {
        lines.push(`${formatLaunchIndexLine(baseUrl, launch)} (slug: \`${launch.slug.trim()}\`)`);
      }
    } else {
      lines.push('Nenhum lançamento publicado disponível no momento.');
    }
    lines.push('');

    return lines.join('\n');
  }

  const encodedSlugs = matchedLaunches
    .map((launch) => encodeURIComponent(launch.slug.trim()))
    .join(',');
  const canonicalUrl = `${baseUrl}/comparar?comparar=${encodedSlugs}`;
  const matchedSlugSet = new Set(matchedLaunches.map((launch) => launch.slug.trim().toLowerCase()));
  const missingSlugs = requestedSlugs.filter((slug) => !matchedSlugSet.has(slug.toLowerCase()));
  const names = matchedLaunches.map((launch) => launch.nome).join(' vs ');

  const headerCells = [
    'Critério',
    ...matchedLaunches.map((launch) => escapeMarkdownTableCell(launch.nome)),
  ];
  const dividerCells = headerCells.map(() => '---');
  const rows: readonly [string, (launch: Lancamento) => string | undefined][] = [
    ['Bairro', (launch) => launch.bairro],
    ['Endereço', (launch) => launch.endereco],
    ['Status', (launch) => launch.badge],
    ['Construtora', (launch) => launch.construtora],
    ['Quartos / Unidades', (launch) => launch.quartos],
    ['Tipologias', (launch) => launch.tipologias],
    ['Metragem', (launch) => launch.metragem],
    ['Vagas', (launch) => launch.vagas],
    ['Preço a partir de', (launch) => formatCurrencyBrlPlain(launch.precoAPartirDe)],
    ['Preço por m²', (launch) => launch.precoMetroQuadrado],
    ['Previsão de entrega', (launch) => launch.entrega],
  ];

  const lines: string[] = [
    `# Comparativo: ${names} — Terraço`,
    '',
    `- **URL canônica:** ${canonicalUrl}`,
    `- **Empreendimentos comparados:** ${matchedLaunches.length}`,
    '',
    '## Tabela Comparativa',
    '',
    `| ${headerCells.join(' | ')} |`,
    `| ${dividerCells.join(' | ')} |`,
    ...rows.map(
      ([label, getter]) =>
        `| ${label} | ${matchedLaunches.map((launch) => escapeMarkdownTableCell(getter(launch))).join(' | ')} |`,
    ),
    '',
    '## Fichas Completas em Markdown',
    '',
    ...matchedLaunches.map((launch) => {
      const slug = encodeURIComponent(launch.slug.trim());
      return `- [${launch.nome} — ${launch.bairro}](${baseUrl}/lancamentos/${slug}.md) ([HTML](${baseUrl}/lancamentos/${slug}))`;
    }),
    '',
  ];

  if (missingSlugs.length > 0) {
    lines.push(
      `> Slugs não encontrados no catálogo: ${missingSlugs.map((slug) => `\`${slug}\``).join(', ')}.`,
      '',
    );
  }

  return lines.join('\n');
}

/**
 * Builds all markdown artifacts (`/llms.txt`, `/llms-full.txt`, standalone page
 * markdown documents, per-launch and per-bairro markdown lookup maps, and
 * `Last-Modified` metadata) from live catalog data.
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
  const launchesDataBySlug = new Map<string, Lancamento>();
  for (const launch of publishedLaunches) {
    const slug = launch.slug.trim().toLowerCase();
    launchesBySlug.set(slug, formatLaunchDetailBody(baseUrl, launch, '#').join('\n'));
    launchesDataBySlug.set(slug, launch);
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
    indexMd: buildHomeMarkdown(baseUrl, publishedLaunches, publishedBairros),
    lancamentosMd: buildLancamentosIndexMarkdown(baseUrl, publishedLaunches),
    bairrosMd: buildBairrosIndexMarkdown(baseUrl, publishedLaunches, publishedBairros),
    privacidadeMd: buildLegalMarkdown(baseUrl, 'privacidade'),
    termosMd: buildLegalMarkdown(baseUrl, 'termos'),
    launchesBySlug,
    launchesDataBySlug,
    publishedLaunches,
    bairrosBySlug,
    lastModified,
    lastModifiedHeader: lastModified.toUTCString(),
  };
}
