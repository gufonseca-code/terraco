import type { BairroSummary } from './bairros.types';
import type { LancamentoSummary } from './lancamentos.helpers';
import {
  WEBMCP_LAUNCH_CAPABILITIES,
  WEBMCP_NEIGHBORHOOD_CAPABILITIES,
  type WebMcpToolName,
} from './webmcp.providers';

export const ARD_SPEC_VERSION = '1.0' as const;

export const ARD_CATALOG_QUERY_PARAMETERS = ['q', 'bairro', 'tipologia', 'objetivo'] as const;

export interface ArdContentNegotiation {
  readonly acceptHeader: 'text/markdown';
  readonly description: string;
}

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
    readonly markdownUrlTemplate: string;
    readonly contentNegotiation: ArdContentNegotiation;
    readonly queryParameters: readonly string[];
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
    readonly markdownUrlTemplate: string;
    readonly contentNegotiation: ArdContentNegotiation;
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

export interface BuildAiDiscoveryArtifactsOptions {
  readonly lastModified?: Date;
}

export interface AiDiscoveryArtifacts {
  readonly ardManifest: ArdManifest;
  readonly ardJson: string;
  readonly lastModified: Date;
  readonly lastModifiedHeader: string;
}

function getPublishedLaunches(lancamentos: readonly LancamentoSummary[]): LancamentoSummary[] {
  return lancamentos.filter((item) => item.published !== false && item.slug.trim().length > 0);
}

function getPublishedBairros(bairros: readonly BairroSummary[]): BairroSummary[] {
  return bairros.filter((bairro) => bairro.published !== false && bairro.slug.trim().length > 0);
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
          markdownUrlTemplate: `${baseUrl}/lancamentos/:slug.md`,
          contentNegotiation: {
            acceptHeader: 'text/markdown',
            description:
              'Send Accept: text/markdown on /lancamentos/:slug or append .md to receive the full launch markdown document.',
          },
          queryParameters: [...ARD_CATALOG_QUERY_PARAMETERS],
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
          markdownUrlTemplate: `${baseUrl}/bairros/:slug.md`,
          contentNegotiation: {
            acceptHeader: 'text/markdown',
            description:
              'Send Accept: text/markdown on /bairros/:slug or append .md to receive the full neighborhood markdown guide.',
          },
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

export function buildAiDiscoveryArtifacts(
  siteUrl: string,
  lancamentos: readonly LancamentoSummary[],
  bairros: readonly BairroSummary[],
  options?: BuildAiDiscoveryArtifactsOptions,
): AiDiscoveryArtifacts {
  const ardManifest = buildArdManifest(siteUrl, lancamentos, bairros);
  const lastModified = options?.lastModified ?? new Date();
  return {
    ardManifest,
    ardJson: `${JSON.stringify(ardManifest, null, 2)}\n`,
    lastModified,
    lastModifiedHeader: lastModified.toUTCString(),
  };
}
