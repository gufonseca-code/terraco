import {
  type EnvironmentProviders,
  Injector,
  inject,
  provideExperimentalWebMcpTools,
} from '@angular/core';
import {
  type Lancamento,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  filterLancamentos,
} from './lancamentos.data';
import { LancamentosService } from './lancamentos.service';
import { SITE_URL } from './site.config';

const LIST_LAUNCHES_TIPOLOGIAS = [
  'Todas',
  'Studio',
  '1 quarto',
  '2 quartos',
  'Garden',
  'Cobertura',
  'Studio ou 1 quarto',
  '2 quartos com suíte',
  'Garden ou cobertura',
] as const;

const LIST_LAUNCHES_OBJETIVOS = ['Sair do aluguel', 'Dar um upgrade', 'Investir'] as const;

const LIST_LAUNCHES_PARKING_VALUES = [
  'todas',
  'com-vaga',
  'com-vaga-ou-opcional',
  '2-ou-mais',
] as const;

const LIST_LAUNCHES_SORT_VALUES = [
  'relevancia',
  'menor-preco',
  'maior-preco',
  'maior-metragem',
  'entrega-proxima',
] as const;

const VALID_PARKING_SET = new Set<string>(LIST_LAUNCHES_PARKING_VALUES);
const VALID_SORT_SET = new Set<string>(LIST_LAUNCHES_SORT_VALUES);

export interface WebMcpLaunchSummary {
  readonly slug: string;
  readonly nome: string;
  readonly bairro: string;
  readonly cidade: string;
  readonly badge: string;
  readonly quartos: string;
  readonly metragem: string;
  readonly vagas: string;
  readonly entrega: string | null;
  readonly precoAPartirDe: number | null;
  readonly url: string;
}

export function formatWebMcpLaunchSummaries(items: readonly Lancamento[]): WebMcpLaunchSummary[] {
  return items.map((item) => ({
    slug: item.slug,
    nome: item.nome,
    bairro: item.bairro,
    cidade: item.cidade,
    badge: item.badge,
    quartos: item.quartos,
    metragem: item.metragem,
    vagas: item.vagas,
    entrega: item.entrega ?? null,
    precoAPartirDe: item.precoAPartirDe ?? null,
    url: `${SITE_URL}/lancamentos/${item.slug}`,
  }));
}

export interface ListLaunchesToolInput {
  readonly query?: string;
  readonly bairro?: string;
  readonly tipologia?: (typeof LIST_LAUNCHES_TIPOLOGIAS)[number] | string;
  readonly objetivo?: (typeof LIST_LAUNCHES_OBJETIVOS)[number] | string;
  readonly maxPrice?: number;
  readonly minArea?: number;
  readonly parking?: LancamentoParkingFilter;
  readonly deliveryYear?: number;
  readonly sortBy?: LancamentoSortBy;
}

/**
 * Canonical registry of globally registered imperative WebMCP tools.
 * Page-scoped declarative form tools (such as `search_launches` in
 * `m3-search-bar.component.ts`) are intentionally excluded from the global
 * catalog capability list.
 */
export const WEBMCP_TOOL_NAMES = {
  listLaunches: 'list_launches',
  getLaunchDetails: 'get_launch_details',
  listNeighborhoods: 'list_neighborhoods',
} as const;

export const WEBMCP_TOOL_REGISTRY = [
  WEBMCP_TOOL_NAMES.listLaunches,
  WEBMCP_TOOL_NAMES.getLaunchDetails,
  WEBMCP_TOOL_NAMES.listNeighborhoods,
] as const;

export type WebMcpToolName = (typeof WEBMCP_TOOL_REGISTRY)[number];

/**
 * Builds the read-only WebMCP imperative tool definitions registered by
 * `provideTerracoWebMcpTools`.
 */
export function createTerracoWebMcpTools() {
  const listLaunchesTool = {
    name: WEBMCP_TOOL_NAMES.listLaunches,
    description:
      'Lista os lançamentos imobiliários selecionados pelo Terraço em Belo Horizonte, com filtros opcionais por busca, bairro (nome ou slug), tipologia, objetivo, preço máximo, metragem mínima, vagas, ano de entrega e ordenação.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Termo opcional para filtrar por nome do empreendimento, bairro ou tipologia (ex: "Estoril", "2 quartos Estoril", "Prime View").',
        },
        bairro: {
          type: 'string',
          description:
            'Nome ou slug opcional do bairro em Belo Horizonte (ex: "Estoril", "Santa Efigênia", "santa-efigenia", "Serrano", "Prado").',
        },
        tipologia: {
          type: 'string',
          enum: [...LIST_LAUNCHES_TIPOLOGIAS],
          description:
            'Filtro opcional de tipologia de planta (ex: "Studio", "1 quarto", "2 quartos", "Garden", "Cobertura").',
        },
        objetivo: {
          type: 'string',
          enum: [...LIST_LAUNCHES_OBJETIVOS],
          description:
            'Objetivo opcional do comprador para priorizar o ranqueamento por relevância.',
        },
        maxPrice: {
          type: 'number',
          description: 'Preço máximo em BRL (ex: 500000).',
        },
        minArea: {
          type: 'number',
          description: 'Metragem privativa mínima em m² (ex: 50).',
        },
        parking: {
          type: 'string',
          enum: [...LIST_LAUNCHES_PARKING_VALUES],
          description: 'Política opcional de vagas de garagem.',
        },
        deliveryYear: {
          type: 'integer',
          description: 'Ano máximo de entrega desejado (ex: 2028, 2029, 2030).',
        },
        sortBy: {
          type: 'string',
          enum: [...LIST_LAUNCHES_SORT_VALUES],
          description: 'Critério opcional de ordenação dos lançamentos retornados.',
        },
      },
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: ListLaunchesToolInput) => {
      const lancamentosService = inject(LancamentosService);
      const all = await lancamentosService.loadLancamentos();
      const query = typeof input?.query === 'string' ? input.query.trim() : '';
      const bairro = typeof input?.bairro === 'string' ? input.bairro.trim() : '';
      const tipologia =
        typeof input?.tipologia === 'string' && input.tipologia.trim()
          ? input.tipologia.trim()
          : 'Todas';
      const objetivo =
        typeof input?.objetivo === 'string' && input.objetivo.trim() ? input.objetivo.trim() : null;
      const maxPrice =
        typeof input?.maxPrice === 'number' && Number.isFinite(input.maxPrice) && input.maxPrice > 0
          ? input.maxPrice
          : null;
      const minArea =
        typeof input?.minArea === 'number' && Number.isFinite(input.minArea) && input.minArea > 0
          ? input.minArea
          : null;
      const parking: LancamentoParkingFilter =
        typeof input?.parking === 'string' && VALID_PARKING_SET.has(input.parking)
          ? (input.parking as LancamentoParkingFilter)
          : 'todas';
      const deliveryYear =
        typeof input?.deliveryYear === 'number' &&
        Number.isInteger(input.deliveryYear) &&
        input.deliveryYear > 0
          ? input.deliveryYear
          : null;
      const sortBy: LancamentoSortBy =
        typeof input?.sortBy === 'string' && VALID_SORT_SET.has(input.sortBy)
          ? (input.sortBy as LancamentoSortBy)
          : 'relevancia';

      const filtered = filterLancamentos(query, 'Todos', all, tipologia, objetivo, bairro, {
        maxPrice,
        minArea,
        parking,
        deliveryYear,
        sortBy,
      });
      return JSON.stringify(formatWebMcpLaunchSummaries(filtered));
    },
  };

  const getLaunchDetailsTool = {
    name: WEBMCP_TOOL_NAMES.getLaunchDetails,
    description:
      'Retorna detalhes completos de um lançamento imobiliário específico pelo slug (ex: "prime-view", "upside-square", "horizon", "brumadinho-165").',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description:
            'Identificador slug do lançamento (ex: "prime-view", "upside-square", "horizon", "brumadinho-165").',
        },
      },
      required: ['slug'],
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: { slug?: string }) => {
      const lancamentosService = inject(LancamentosService);
      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      const item = await lancamentosService.loadBySlug(slug);
      if (!item) {
        return JSON.stringify({ error: `Lançamento não encontrado: ${slug}` });
      }
      return JSON.stringify({
        slug: item.slug,
        nome: item.nome,
        construtora: item.construtora ?? null,
        tagline: item.tagline,
        bairro: item.bairro,
        cidade: item.cidade,
        endereco: item.endereco,
        quartos: item.quartos,
        metragem: item.metragem,
        tipologias: item.tipologias,
        vagas: item.vagas,
        entrega: item.entrega ?? null,
        precoAPartirDe: item.precoAPartirDe ?? null,
        precoMetroQuadrado: item.precoMetroQuadrado ?? null,
        condicoesEspeciais: item.condicoesEspeciais ?? [],
        diferenciais: item.diferenciais,
        url: `${SITE_URL}/lancamentos/${item.slug}`,
      });
    },
  };

  const listNeighborhoodsTool = {
    name: WEBMCP_TOOL_NAMES.listNeighborhoods,
    description:
      'Lista os guias de bairros de Belo Horizonte cobertos pelo Terraço, com resumo e links para cada bairro.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async () => {
      const injector = inject(Injector);
      const { BairrosService } = await import('./bairros.service');
      const bairrosService = injector.get(BairrosService);
      const bairros = await bairrosService.loadBairros();
      return JSON.stringify(
        bairros.map((b) => ({
          slug: b.slug,
          nome: b.nome,
          regiao: b.regiao,
          resumo: b.resumo,
          url: `${SITE_URL}/bairros/${b.slug}`,
        })),
      );
    },
  };

  return [listLaunchesTool, getLaunchDetailsTool, listNeighborhoodsTool] as [
    typeof listLaunchesTool,
    typeof getLaunchDetailsTool,
    typeof listNeighborhoodsTool,
  ];
}

/**
 * Registers read-only WebMCP imperative tools via Angular's built-in
 * `provideExperimentalWebMcpTools` so AI agents can query Belo Horizonte
 * real estate launches and neighborhood guides directly.
 */
export function provideTerracoWebMcpTools(): EnvironmentProviders {
  return provideExperimentalWebMcpTools(createTerracoWebMcpTools());
}
