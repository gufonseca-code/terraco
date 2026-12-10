import type { BairroSummary } from './bairros.types';
import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from './format.utils';
import type { LancamentoSummary } from './lancamentos.helpers';
import {
  WEBMCP_LAUNCH_CAPABILITIES,
  WEBMCP_NEIGHBORHOOD_CAPABILITIES,
  type WebMcpToolName,
} from './webmcp.providers';

export const ARD_SPEC_VERSION = '1.0' as const;

export interface ArdLlmsTxtEntry {
  readonly identifier: string;
  readonly displayName: string;
  readonly type: string;
  readonly url: string;
  readonly representativeQueries: readonly string[];
}

export interface ArdLaunchesCatalogEntry {
  readonly identifier: string;
  readonly displayName: string;
  readonly type: string;
  readonly data: {
    readonly catalogUrl: string;
    readonly city: string;
    readonly state: string;
    readonly launches: readonly {
      readonly slug: string;
      readonly name: string;
      readonly neighborhood: string;
      readonly bedrooms: string;
      readonly area: string;
      readonly parking: string;
      readonly delivery: string | null;
      readonly startingPrice: number | null;
      readonly url: string;
    }[];
  };
  readonly capabilities: readonly WebMcpToolName[];
  readonly representativeQueries: readonly string[];
}

export interface ArdNeighborhoodGuidesEntry {
  readonly identifier: string;
  readonly displayName: string;
  readonly type: string;
  readonly data: {
    readonly indexUrl: string;
    readonly neighborhoods: readonly {
      readonly slug: string;
      readonly name: string;
      readonly url: string;
    }[];
  };
  readonly capabilities: readonly WebMcpToolName[];
  readonly representativeQueries: readonly string[];
}

export type ArdEntry = ArdLlmsTxtEntry | ArdLaunchesCatalogEntry | ArdNeighborhoodGuidesEntry;

export interface ArdManifest {
  readonly specVersion: typeof ARD_SPEC_VERSION;
  readonly entries: readonly ArdEntry[];
}

export interface AiDiscoveryArtifacts {
  readonly ardManifest: ArdManifest;
  readonly ardJson: string;
  readonly llmsTxt: string;
}

function getPublishedLaunches(lancamentos: readonly LancamentoSummary[]): LancamentoSummary[] {
  return lancamentos.filter((item) => item.published !== false && item.slug.trim().length > 0);
}

function getPublishedBairros(bairros: readonly BairroSummary[]): BairroSummary[] {
  return bairros.filter((bairro) => bairro.published !== false && bairro.slug.trim().length > 0);
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function formatLaunchLine(baseUrl: string, item: LancamentoSummary): string {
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
  if (
    typeof item.precoAPartirDe === 'number' &&
    Number.isFinite(item.precoAPartirDe) &&
    item.precoAPartirDe > 0
  ) {
    specParts.push(
      `a partir de ${BRL_CURRENCY_FORMATTER.format(item.precoAPartirDe).replace(/\u00a0/g, ' ')}`,
    );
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

function formatBairroLine(
  baseUrl: string,
  bairro: BairroSummary,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly LancamentoSummary[]>,
): string {
  const slug = bairro.slug.trim();
  const url = `${baseUrl}/bairros/${encodeURIComponent(slug)}`;
  const matchKeys =
    bairro.matchBairros.length > 0
      ? bairro.matchBairros.map((name) => normalizeSearchText(name)).filter(Boolean)
      : [normalizeSearchText(bairro.nome)];

  const directLaunches: LancamentoSummary[] = [];
  const seenDirectSlugs = new Set<string>();
  for (const key of matchKeys) {
    for (const launch of launchesByNormalizedBairro.get(key) ?? []) {
      if (!seenDirectSlugs.has(launch.slug)) {
        seenDirectSlugs.add(launch.slug);
        directLaunches.push(launch);
      }
    }
  }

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

/**
 * Builds the Agentic Resource Discovery (ARD v1.0) manifest shared by
 * `/.well-known/ard.json` and `/.well-known/ai-catalog.json`, deriving all
 * entries from live catalog data and the shared WebMCP tool registry.
 */
export function buildArdManifest(
  siteUrl: string,
  lancamentos: readonly LancamentoSummary[],
  bairros: readonly BairroSummary[],
): ArdManifest {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);

  return {
    specVersion: ARD_SPEC_VERSION,
    entries: [
      {
        identifier: 'urn:air:meuterraco.com.br:web:llms-txt',
        displayName: 'Terraço — Índice de Conteúdo para LLMs (llms.txt)',
        type: 'text/markdown; profile="urn:air:agent-skills"',
        url: `${baseUrl}/llms.txt`,
        representativeQueries: [
          'Quais lançamentos imobiliários estão disponíveis no Terraço em Belo Horizonte?',
          'Resumo dos bairros e empreendimentos residenciais do Terraço em BH',
          'Como funciona o atendimento do Terraço para imóveis na planta em BH?',
        ],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:llms-full-txt',
        displayName: 'Terraço — Catálogo Completo em Markdown para LLMs (llms-full.txt)',
        type: 'text/markdown; profile="urn:air:agent-skills"',
        url: `${baseUrl}/llms-full.txt`,
        representativeQueries: [
          'Plantas, preços, lazer, entorno e endereço completo dos lançamentos do Terraço em BH',
          'Comparar ficha técnica completa de Prime View, Upside Square, Horizon e Brumadinho 165',
          'Guias completos e perguntas frequentes dos bairros atendidos pelo Terraço em Belo Horizonte',
        ],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:launches-catalog',
        displayName: 'Terraço — Catálogo de Lançamentos em Belo Horizonte',
        type: 'application/ai-catalog+json',
        data: {
          catalogUrl: `${baseUrl}/lancamentos`,
          city: 'Belo Horizonte',
          state: 'MG',
          launches: publishedLaunches.map((item) => {
            const slug = item.slug.trim();
            const delivery = item.entrega?.trim() || null;
            const startingPrice =
              typeof item.precoAPartirDe === 'number' && Number.isFinite(item.precoAPartirDe)
                ? item.precoAPartirDe
                : null;
            return {
              slug,
              name: item.nome,
              neighborhood: item.bairro,
              bedrooms: item.quartos,
              area: item.metragem,
              parking: item.vagas,
              delivery,
              startingPrice,
              url: `${baseUrl}/lancamentos/${encodeURIComponent(slug)}`,
            };
          }),
        },
        capabilities: [...WEBMCP_LAUNCH_CAPABILITIES],
        representativeQueries: [
          'Buscar apartamentos de 2 quartos na planta no Estoril em BH',
          'Detalhes de metragem, plantas e vagas do Prime View',
          'Comparar lançamentos imobiliários em Santa Efigênia e Serrano',
        ],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:neighborhood-guides',
        displayName: 'Terraço — Guia de Bairros de Belo Horizonte',
        type: 'application/ai-catalog+json',
        data: {
          indexUrl: `${baseUrl}/bairros`,
          neighborhoods: publishedBairros.map((bairro) => {
            const slug = bairro.slug.trim();
            return {
              slug,
              name: bairro.nome,
              url: `${baseUrl}/bairros/${encodeURIComponent(slug)}`,
            };
          }),
        },
        capabilities: [...WEBMCP_NEIGHBORHOOD_CAPABILITIES],
        representativeQueries: [
          'Como é morar no bairro Estoril em Belo Horizonte?',
          'Guia de bairros com lançamentos imobiliários em BH',
          'Quais bairros o Terraço atende em Belo Horizonte?',
        ],
      },
    ],
  };
}

/**
 * Builds the `/llms.txt` markdown index from live launches and neighborhood
 * guides, keeping unit typologies, active vs reference-only neighborhood
 * status, and ARD version synchronized with the catalog.
 */
export function buildLlmsTxt(
  siteUrl: string,
  lancamentos: readonly LancamentoSummary[],
  bairros: readonly BairroSummary[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = getPublishedLaunches(lancamentos);
  const publishedBairros = getPublishedBairros(bairros);

  const launchesByNormalizedBairro = new Map<string, LancamentoSummary[]>();
  for (const launch of publishedLaunches) {
    const key = normalizeSearchText(launch.bairro);
    const existing = launchesByNormalizedBairro.get(key);
    if (existing) {
      existing.push(launch);
    } else {
      launchesByNormalizedBairro.set(key, [launch]);
    }
  }

  const launchLines = publishedLaunches.map((item) => formatLaunchLine(baseUrl, item));
  const bairroLines = publishedBairros.map((bairro) =>
    formatBairroLine(baseUrl, bairro, launchesByNormalizedBairro),
  );

  const sections: string[] = [
    '# Terraço',
    '',
    '> Curadoria de lançamentos imobiliários residenciais em Belo Horizonte (MG), com plantas claras, informações transparentes de metragem, vagas e entrega, e atendimento direto no WhatsApp.',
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

export function buildAiDiscoveryArtifacts(
  siteUrl: string,
  lancamentos: readonly LancamentoSummary[],
  bairros: readonly BairroSummary[],
): AiDiscoveryArtifacts {
  const ardManifest = buildArdManifest(siteUrl, lancamentos, bairros);
  return {
    ardManifest,
    ardJson: `${JSON.stringify(ardManifest, null, 2)}\n`,
    llmsTxt: buildLlmsTxt(siteUrl, lancamentos, bairros),
  };
}
