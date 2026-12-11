import {
  type EnvironmentProviders,
  Injector,
  inject,
  provideExperimentalWebMcpTools,
} from '@angular/core';
import { SITE_URL } from './site.config';
import { toAbsoluteUrl } from './url.utils';

/**
 * Canonical registry of globally registered imperative WebMCP tools.
 * Page-scoped declarative form tools (such as `search_launches` in
 * `m3-search-bar.component.html`) are intentionally excluded from the global
 * catalog capability list.
 */
export const WEBMCP_TOOL_NAMES = {
  listLaunches: 'list_launches',
  getLaunchDetails: 'get_launch_details',
  listNeighborhoods: 'list_neighborhoods',
  getNeighborhoodDetails: 'get_neighborhood_details',
} as const;

export const WEBMCP_LAUNCH_CAPABILITIES = [
  WEBMCP_TOOL_NAMES.listLaunches,
  WEBMCP_TOOL_NAMES.getLaunchDetails,
] as const;

export const WEBMCP_NEIGHBORHOOD_CAPABILITIES = [
  WEBMCP_TOOL_NAMES.listNeighborhoods,
  WEBMCP_TOOL_NAMES.getNeighborhoodDetails,
] as const;

export const WEBMCP_TOOL_REGISTRY = [
  ...WEBMCP_LAUNCH_CAPABILITIES,
  ...WEBMCP_NEIGHBORHOOD_CAPABILITIES,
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
      'Lista os lançamentos imobiliários selecionados pelo Terraço em Belo Horizonte, com filtro opcional por termo de busca ou bairro.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Termo opcional para filtrar por nome do empreendimento, bairro ou tipologia (ex: "Estoril", "2 quartos", "Prime View").',
        },
        bairro: {
          type: 'string',
          description:
            'Nome opcional do bairro em Belo Horizonte (ex: "Estoril", "Santa Efigênia", "Serrano", "Prado").',
        },
      },
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: { query?: string; bairro?: string }) => {
      const injector = inject(Injector);
      const [{ LancamentosService }, { filterLancamentos }] = await Promise.all([
        import('./lancamentos.service'),
        import('./lancamentos.helpers'),
      ]);
      const lancamentosService = injector.get(LancamentosService);
      const all = await lancamentosService.loadLancamentos();
      const query = typeof input?.query === 'string' ? input.query.trim() : '';
      const bairro = typeof input?.bairro === 'string' ? input.bairro.trim() : '';

      const filtered = filterLancamentos(query, 'Todos', all, 'Todas', null, bairro);
      return JSON.stringify(
        filtered.map((item) => ({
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
        })),
      );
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
      const injector = inject(Injector);
      const [{ LancamentosService }, { buildWhatsAppUrl }] = await Promise.all([
        import('./lancamentos.service'),
        import('./lancamentos.helpers'),
      ]);
      const lancamentosService = injector.get(LancamentosService);
      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      if (!slug) {
        return JSON.stringify({ error: `Lançamento não encontrado: ${slug}` });
      }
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
        estrutura: item.estrutura ?? null,
        registro: item.registro ?? null,
        quartos: item.quartos,
        metragem: item.metragem,
        tipologias: item.tipologias,
        vagas: item.vagas,
        entrega: item.entrega ?? null,
        precoAPartirDe: item.precoAPartirDe ?? null,
        entradaMinima: item.entradaMinima ?? null,
        precoMetroQuadrado: item.precoMetroQuadrado ?? null,
        condicoesEspeciais: item.condicoesEspeciais ?? [],
        diferenciais: item.diferenciais,
        plantas: (item.plantas ?? []).map((planta) => ({
          ...planta,
          imagem: toAbsoluteUrl(planta.imagem),
        })),
        plantasObservacao: item.plantasObservacao ?? null,
        fluxoDireto: item.fluxoDireto ?? null,
        entorno: item.entorno ?? [],
        pilares: item.pilares ?? [],
        potencialLocacao: item.potencialLocacao ?? null,
        comparativoMercado: item.comparativoMercado ?? [],
        comparativoObservacao: item.comparativoObservacao ?? null,
        contextoBairro: item.contextoBairro ?? null,
        avisosLegais: item.avisosLegais ?? [],
        bookUrl: item.bookUrl?.trim() ? toAbsoluteUrl(item.bookUrl) : null,
        plantasUrls: (item.plantasUrls ?? []).map((doc) => ({
          ...doc,
          url: toAbsoluteUrl(doc.url),
        })),
        whatsappUrl: item.whatsappMensagem?.trim() ? buildWhatsAppUrl(item.whatsappMensagem) : null,
        url: `${SITE_URL}/lancamentos/${item.slug}`,
      });
    },
  };

  const listNeighborhoodsTool = {
    name: WEBMCP_TOOL_NAMES.listNeighborhoods,
    description:
      'Lista os guias de bairros de Belo Horizonte cobertos pelo Terraço, com resumo, mobilidade e links para cada bairro.',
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
          cidade: b.cidade,
          resumo: b.resumo,
          mobilidade: b.mobilidade,
          matchBairros: b.matchBairros,
          nearbyBairros: b.nearbyBairros ?? [],
          url: `${SITE_URL}/bairros/${b.slug}`,
        })),
      );
    },
  };

  const getNeighborhoodDetailsTool = {
    name: WEBMCP_TOOL_NAMES.getNeighborhoodDetails,
    description:
      'Retorna o guia completo de um bairro específico de Belo Horizonte pelo slug (ex: "estoril", "prado", "santa-efigenia", "serrano", "buritis").',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description:
            'Identificador slug do bairro (ex: "estoril", "prado", "santa-efigenia", "serrano", "buritis").',
        },
      },
      required: ['slug'],
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: { slug?: string }) => {
      const injector = inject(Injector);
      const { BairrosService } = await import('./bairros.service');
      const bairrosService = injector.get(BairrosService);
      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      if (!slug) {
        return JSON.stringify({ error: `Bairro não encontrado: ${slug}` });
      }
      const bairro = await bairrosService.loadBySlug(slug);
      if (!bairro) {
        return JSON.stringify({ error: `Bairro não encontrado: ${slug}` });
      }
      return JSON.stringify({
        slug: bairro.slug,
        nome: bairro.nome,
        regiao: bairro.regiao,
        cidade: bairro.cidade,
        uf: bairro.uf,
        resumo: bairro.resumo,
        mobilidade: bairro.mobilidade,
        servicos: bairro.servicos,
        perfilImoveis: bairro.perfilImoveis,
        matchBairros: bairro.matchBairros,
        nearbyBairros: bairro.nearbyBairros ?? [],
        faqs: bairro.faqs,
        url: `${SITE_URL}/bairros/${bairro.slug}`,
      });
    },
  };

  return [
    listLaunchesTool,
    getLaunchDetailsTool,
    listNeighborhoodsTool,
    getNeighborhoodDetailsTool,
  ] as [
    typeof listLaunchesTool,
    typeof getLaunchDetailsTool,
    typeof listNeighborhoodsTool,
    typeof getNeighborhoodDetailsTool,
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
