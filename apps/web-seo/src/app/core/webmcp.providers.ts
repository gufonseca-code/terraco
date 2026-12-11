import {
  type EnvironmentProviders,
  Injector,
  inject,
  provideExperimentalWebMcpTools,
} from '@angular/core';
import {
  indexLaunchesByNormalizedBairro,
  resolveActiveLaunchSlugsForBairro,
} from './bairro-launches.utils';
import type { BairroMedia } from './bairros.types';
import { COMPARISON_QUERY_PARAM } from './favorites.service';
import {
  type DirectPlanType,
  type GeoCoordinates,
  type Lancamento,
  buildWhatsAppUrl,
  filterLancamentos,
  isValidGeoCoordinates,
  resolveLancamentoMaxPrice,
  resolveParkingInfo,
} from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';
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
  compareLaunches: 'compare_launches',
  simulateBankFinancing: 'simulate_bank_financing',
  simulatePaymentFlow: 'simulate_payment_flow',
  listNeighborhoods: 'list_neighborhoods',
  getNeighborhoodDetails: 'get_neighborhood_details',
} as const;

export const WEBMCP_LAUNCH_CAPABILITIES = [
  WEBMCP_TOOL_NAMES.listLaunches,
  WEBMCP_TOOL_NAMES.getLaunchDetails,
  WEBMCP_TOOL_NAMES.compareLaunches,
  WEBMCP_TOOL_NAMES.simulateBankFinancing,
  WEBMCP_TOOL_NAMES.simulatePaymentFlow,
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

const MIN_COMPARE_SLUGS = 2;
const MAX_COMPARE_SLUGS = 4;
const DEFAULT_DOWN_PAYMENT_PERCENT = 20;
const DEFAULT_FGTS_AMOUNT = 0;
const DEFAULT_TERM_YEARS = 30;

function toNormalizedGeo(geo: unknown): GeoCoordinates | null {
  return isValidGeoCoordinates(geo) ? { lat: geo.lat, lng: geo.lng } : null;
}

function toNullableAbsoluteUrl(pathOrUrl: string | undefined): string | null {
  return pathOrUrl?.trim() ? toAbsoluteUrl(pathOrUrl) : null;
}

function toNullableUpdatedAt(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function toAbsoluteBairroMedia(media: BairroMedia | undefined): BairroMedia | null {
  if (!media) {
    return null;
  }
  return {
    ...media,
    url: toAbsoluteUrl(media.url),
    ...(media.ogImage?.trim() ? { ogImage: toAbsoluteUrl(media.ogImage) } : {}),
  };
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPercentageNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

export interface CompareLaunchesInput {
  slugs?: unknown;
}

export interface SimulateBankFinancingToolInput {
  slug?: unknown;
  propertyValue?: unknown;
  downPaymentPercent?: unknown;
  fgtsAmount?: unknown;
  termYears?: unknown;
  amortizationSystem?: unknown;
  annualInterestRate?: unknown;
}

export interface SimulatePaymentFlowToolInput {
  slug?: unknown;
  mode?: unknown;
  propertyValue?: unknown;
  planType?: unknown;
  termMonths?: unknown;
  inccRate?: unknown;
  acquisitionValue?: unknown;
  adr?: unknown;
  occupancyPct?: unknown;
  opexPct?: unknown;
  daysPerMonth?: unknown;
}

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
      const lancamentosService = inject(LancamentosService);
      const all = await lancamentosService.loadLancamentos();
      const query = typeof input?.query === 'string' ? input.query.trim() : '';
      const bairro = typeof input?.bairro === 'string' ? input.bairro.trim() : '';

      const filtered = filterLancamentos(query, 'Todos', all, 'Todas', null, bairro);
      return JSON.stringify(
        filtered.map((item) => ({
          slug: item.slug,
          nome: item.nome,
          construtora: item.construtora ?? null,
          bairro: item.bairro,
          cidade: item.cidade,
          geo: toNormalizedGeo(item.geo),
          badge: item.badge,
          quartos: item.quartos,
          metragem: item.metragem,
          tipologias: item.tipologias,
          vagas: item.vagas,
          parkingPolicy: resolveParkingInfo(item).policy,
          entrega: item.entrega ?? null,
          precoAPartirDe: item.precoAPartirDe ?? null,
          precoMaximo: resolveLancamentoMaxPrice(item) ?? null,
          resumo: item.resumo,
          imagem: toNullableAbsoluteUrl(item.imagem),
          updatedAt: toNullableUpdatedAt(item.updatedAt),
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
      const lancamentosService = inject(LancamentosService);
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
        resumo: item.resumo,
        bairro: item.bairro,
        cidade: item.cidade,
        endereco: item.endereco,
        geo: toNormalizedGeo(item.geo),
        visita: item.visita ?? null,
        estrutura: item.estrutura ?? null,
        registro: item.registro ?? null,
        quartos: item.quartos,
        metragem: item.metragem,
        tipologias: item.tipologias,
        vagas: item.vagas,
        parkingPolicy: resolveParkingInfo(item).policy,
        entrega: item.entrega ?? null,
        precoAPartirDe: item.precoAPartirDe ?? null,
        precoMaximo: resolveLancamentoMaxPrice(item) ?? null,
        entradaMinima: item.entradaMinima ?? null,
        precoMetroQuadrado: item.precoMetroQuadrado ?? null,
        condicoesEspeciais: item.condicoesEspeciais ?? [],
        diferenciais: item.diferenciais,
        imagem: toNullableAbsoluteUrl(item.imagem),
        galeria: (item.galeria ?? []).map((media) => ({
          ...media,
          url: toAbsoluteUrl(media.url),
        })),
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
        faqs: item.faqs ?? [],
        avisosLegais: item.avisosLegais ?? [],
        bookUrl: toNullableAbsoluteUrl(item.bookUrl),
        plantasUrls: (item.plantasUrls ?? []).map((doc) => ({
          ...doc,
          url: toAbsoluteUrl(doc.url),
        })),
        whatsappUrl: item.whatsappMensagem?.trim() ? buildWhatsAppUrl(item.whatsappMensagem) : null,
        updatedAt: toNullableUpdatedAt(item.updatedAt),
        url: `${SITE_URL}/lancamentos/${item.slug}`,
      });
    },
  };

  const compareLaunchesTool = {
    name: WEBMCP_TOOL_NAMES.compareLaunches,
    description:
      'Compara de 2 a 4 lançamentos imobiliários lado a lado por faixa de preço, metragem, política de vagas, entrega e diferenciais, retornando também a URL compartilhável de /comparar.',
    inputSchema: {
      type: 'object',
      properties: {
        slugs: {
          type: 'array',
          items: { type: 'string' },
          minItems: MIN_COMPARE_SLUGS,
          maxItems: MAX_COMPARE_SLUGS,
          description:
            'Lista de 2 a 4 slugs únicos de lançamentos (ex: ["prime-view", "upside-square"]).',
        },
      },
      required: ['slugs'],
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: CompareLaunchesInput) => {
      const lancamentosService = inject(LancamentosService);
      if (!Array.isArray(input?.slugs)) {
        return JSON.stringify({
          error: 'Informe uma lista de 2 a 4 slugs de lançamentos para comparar.',
        });
      }

      const normalizedSlugs: string[] = [];
      const seen = new Set<string>();
      for (const raw of input.slugs) {
        if (typeof raw !== 'string') {
          return JSON.stringify({
            error: 'Todos os slugs informados devem ser strings não vazias.',
          });
        }
        const trimmed = raw.trim();
        if (!trimmed) {
          continue;
        }
        if (!seen.has(trimmed)) {
          seen.add(trimmed);
          normalizedSlugs.push(trimmed);
        }
      }

      if (
        normalizedSlugs.length < MIN_COMPARE_SLUGS ||
        normalizedSlugs.length > MAX_COMPARE_SLUGS
      ) {
        return JSON.stringify({
          error: `Informe entre ${MIN_COMPARE_SLUGS} e ${MAX_COMPARE_SLUGS} slugs únicos de lançamentos para comparar.`,
        });
      }

      const loaded = await lancamentosService.loadBySlugs(normalizedSlugs);
      const bySlug = new Map(loaded.map((item) => [item.slug, item]));
      const launches = normalizedSlugs
        .map((slug) => bySlug.get(slug))
        .filter((item): item is Lancamento => item !== undefined);
      const missingSlugs = normalizedSlugs.filter((slug) => !bySlug.has(slug));
      const resolvedSlugs = launches.map((item) => item.slug);
      const comparisonUrl =
        resolvedSlugs.length > 0
          ? `${SITE_URL}/comparar?${COMPARISON_QUERY_PARAM}=${resolvedSlugs.map((slug) => encodeURIComponent(slug)).join(',')}`
          : null;

      return JSON.stringify({
        requestedSlugs: normalizedSlugs,
        missingSlugs,
        comparisonUrl,
        launches: launches.map((item) => ({
          slug: item.slug,
          nome: item.nome,
          construtora: item.construtora ?? null,
          bairro: item.bairro,
          cidade: item.cidade,
          badge: item.badge,
          quartos: item.quartos,
          metragem: item.metragem,
          tipologias: item.tipologias,
          vagas: item.vagas,
          parkingPolicy: resolveParkingInfo(item).policy,
          entrega: item.entrega ?? null,
          precoAPartirDe: item.precoAPartirDe ?? null,
          precoMaximo: resolveLancamentoMaxPrice(item) ?? null,
          entradaMinima: item.entradaMinima ?? null,
          precoMetroQuadrado: item.precoMetroQuadrado ?? null,
          condicoesEspeciais: item.condicoesEspeciais ?? [],
          diferenciais: item.diferenciais,
          hasDirectFlow: Boolean(item.fluxoDireto),
          hasRentalStudy: Boolean(item.potencialLocacao?.curtaDuracao),
          imagem: toNullableAbsoluteUrl(item.imagem),
          updatedAt: toNullableUpdatedAt(item.updatedAt),
          url: `${SITE_URL}/lancamentos/${item.slug}`,
        })),
      });
    },
  };

  const simulateBankFinancingTool = {
    name: WEBMCP_TOOL_NAMES.simulateBankFinancing,
    description:
      'Simula financiamento bancário imobiliário (Tabela SAC ou Price) com estimativa de parcelas, renda familiar sugerida e custos de documentação em Belo Horizonte (ITBI, registro e vistoria).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description:
            'Slug opcional do lançamento para usar como valor de referência (ex: "prime-view"). Obrigatório se propertyValue não for informado.',
        },
        propertyValue: {
          type: 'number',
          description:
            'Valor do imóvel em reais (BRL). Sobrescreve o preço de referência do lançamento quando ambos são informados.',
        },
        downPaymentPercent: {
          type: 'number',
          description: 'Percentual de entrada em recursos próprios (0 a 100). Padrão: 20.',
        },
        fgtsAmount: {
          type: 'number',
          description: 'Valor de FGTS utilizado na entrada em reais (BRL). Padrão: 0.',
        },
        termYears: {
          type: 'number',
          description: 'Prazo do financiamento em anos (ex: 10, 20, 30, 35). Padrão: 30.',
        },
        amortizationSystem: {
          type: 'string',
          enum: ['sac', 'price'],
          description: 'Sistema de amortização: "sac" (padrão) ou "price".',
        },
        annualInterestRate: {
          type: 'number',
          description:
            'Taxa de juros anual nominal em decimal (ex: 0.0999 para 9,99% a.a.). Opcional.',
        },
      },
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: SimulateBankFinancingToolInput) => {
      const lancamentosService = inject(LancamentosService);

      if (input !== undefined && (typeof input !== 'object' || input === null)) {
        return JSON.stringify({ error: 'Parâmetros inválidos para simulação de financiamento.' });
      }

      const hasSlug = input?.slug !== undefined;
      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      if (hasSlug && typeof input?.slug !== 'string') {
        return JSON.stringify({ error: 'slug deve ser uma string válida.' });
      }

      const hasExplicitPropertyValue = input?.propertyValue !== undefined;
      if (hasExplicitPropertyValue && !isPositiveFiniteNumber(input?.propertyValue)) {
        return JSON.stringify({ error: 'propertyValue deve ser um número positivo em reais.' });
      }

      if (!slug && !hasExplicitPropertyValue) {
        return JSON.stringify({
          error: 'Informe o slug de um lançamento ou um propertyValue positivo em reais.',
        });
      }

      const downPaymentPercent =
        input?.downPaymentPercent === undefined
          ? DEFAULT_DOWN_PAYMENT_PERCENT
          : input.downPaymentPercent;
      if (!isPercentageNumber(downPaymentPercent)) {
        return JSON.stringify({
          error: 'downPaymentPercent deve ser um número entre 0 e 100.',
        });
      }

      const fgtsAmount = input?.fgtsAmount === undefined ? DEFAULT_FGTS_AMOUNT : input.fgtsAmount;
      if (!isNonNegativeFiniteNumber(fgtsAmount)) {
        return JSON.stringify({ error: 'fgtsAmount deve ser um número maior ou igual a 0.' });
      }

      const termYears = input?.termYears === undefined ? DEFAULT_TERM_YEARS : input.termYears;
      if (!isPositiveFiniteNumber(termYears)) {
        return JSON.stringify({ error: 'termYears deve ser um número positivo de anos.' });
      }

      if (
        input?.amortizationSystem !== undefined &&
        input.amortizationSystem !== 'sac' &&
        input.amortizationSystem !== 'price'
      ) {
        return JSON.stringify({
          error: 'amortizationSystem deve ser "sac" ou "price".',
        });
      }

      if (
        input?.annualInterestRate !== undefined &&
        !isPositiveFiniteNumber(input.annualInterestRate)
      ) {
        return JSON.stringify({
          error: 'annualInterestRate deve ser um número positivo em formato decimal (ex: 0.0999).',
        });
      }

      let launch: Lancamento | undefined;
      if (slug) {
        launch = await lancamentosService.loadBySlug(slug);
        if (!launch) {
          return JSON.stringify({ error: `Lançamento não encontrado: ${slug}` });
        }
      }

      const resolvedPropertyValue = hasExplicitPropertyValue
        ? (input!.propertyValue as number)
        : (launch?.precoAPartirDe ?? launch?.fluxoDireto?.valorPadrao);

      if (!isPositiveFiniteNumber(resolvedPropertyValue)) {
        return JSON.stringify({
          error: `Não foi possível determinar um valor de imóvel válido para o lançamento: ${slug}`,
        });
      }

      const { calculateBankFinancing, DEFAULT_AMORTIZATION_SYSTEM } =
        await import('../components/launches/launch-bank-financing.calculations');

      const amortizationSystem = input?.amortizationSystem ?? DEFAULT_AMORTIZATION_SYSTEM;
      const annualInterestRate =
        input?.annualInterestRate !== undefined ? (input.annualInterestRate as number) : undefined;

      const result = calculateBankFinancing({
        propertyValue: resolvedPropertyValue,
        downPaymentPercent,
        fgtsAmount,
        termYears,
        amortizationSystem,
        ...(annualInterestRate !== undefined ? { annualInterestRate } : {}),
      });

      return JSON.stringify({
        launch: launch
          ? {
              slug: launch.slug,
              nome: launch.nome,
              bairro: launch.bairro,
              url: `${SITE_URL}/lancamentos/${launch.slug}`,
            }
          : null,
        inputs: {
          propertyValue: resolvedPropertyValue,
          downPaymentPercent,
          fgtsAmount,
          termYears,
          amortizationSystem: result.amortizationSystem,
          annualInterestRate: result.annualInterestRate,
        },
        result,
      });
    },
  };

  const simulatePaymentFlowTool = {
    name: WEBMCP_TOOL_NAMES.simulatePaymentFlow,
    description:
      'Simula o fluxo de pagamento direto com a construtora (mode="direct") ou o potencial de locação short-stay (mode="rental") de um lançamento específico.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: {
          type: 'string',
          description:
            'Slug do lançamento (ex: "prime-view", "upside-square", "horizon", "brumadinho-165").',
        },
        mode: {
          type: 'string',
          enum: ['direct', 'rental'],
          description:
            'Modo de simulação: "direct" (fluxo direto com a construtora) ou "rental" (estudo de locação curta duração).',
        },
        propertyValue: {
          type: 'number',
          description: 'Opcional (mode="direct"): valor de referência da unidade em reais.',
        },
        planType: {
          type: 'string',
          enum: ['equal', 'hybrid'],
          description: 'Opcional (mode="direct"): tipo de plano ("equal" ou "hybrid").',
        },
        termMonths: {
          type: 'number',
          description: 'Opcional (mode="direct"): prazo em meses para parcelas mensais.',
        },
        inccRate: {
          type: 'number',
          description:
            'Opcional (mode="direct"): taxa anual simulada do INCC em decimal (ex: 0.06 ou 0 para nominal).',
        },
        acquisitionValue: {
          type: 'number',
          description: 'Opcional (mode="rental"): valor de aquisição da unidade em reais.',
        },
        adr: {
          type: 'number',
          description: 'Opcional (mode="rental"): diária média estimada (ADR) em reais.',
        },
        occupancyPct: {
          type: 'number',
          description: 'Opcional (mode="rental"): taxa de ocupação estimada em % (0 a 100).',
        },
        opexPct: {
          type: 'number',
          description:
            'Opcional (mode="rental"): percentual de custos operacionais sobre a receita bruta (0 a 100).',
        },
        daysPerMonth: {
          type: 'number',
          description: 'Opcional (mode="rental"): número de dias por mês considerado no cálculo.',
        },
      },
      required: ['slug', 'mode'],
      additionalProperties: false,
    } as const,
    annotations: {
      readOnlyHint: true,
    },
    execute: async (input?: SimulatePaymentFlowToolInput) => {
      const lancamentosService = inject(LancamentosService);

      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      if (!slug) {
        return JSON.stringify({ error: `Lançamento não encontrado: ${slug}` });
      }

      if (input?.mode !== 'direct' && input?.mode !== 'rental') {
        return JSON.stringify({ error: 'mode deve ser "direct" ou "rental".' });
      }

      const launch = await lancamentosService.loadBySlug(slug);
      if (!launch) {
        return JSON.stringify({ error: `Lançamento não encontrado: ${slug}` });
      }

      const { calculateDirectFlow, calculateShortStayRental, resolveDirectPlanConfig } =
        await import('../components/launches/launch-simulator.calculations');

      if (input.mode === 'direct') {
        const config = launch.fluxoDireto;
        if (!config) {
          return JSON.stringify({
            error: `Fluxo direto não disponível para o lançamento: ${launch.slug}`,
          });
        }

        const resolvedPlanConfig = resolveDirectPlanConfig(config);
        const propertyValue =
          input.propertyValue === undefined ? config.valorPadrao : input.propertyValue;
        if (!isPositiveFiniteNumber(propertyValue)) {
          return JSON.stringify({ error: 'propertyValue deve ser um número positivo em reais.' });
        }

        const planType: DirectPlanType =
          input.planType === undefined
            ? resolvedPlanConfig.defaultPlan
            : (input.planType as DirectPlanType);
        if (planType !== 'equal' && planType !== 'hybrid') {
          return JSON.stringify({ error: 'planType deve ser "equal" ou "hybrid".' });
        }
        if (!resolvedPlanConfig.availablePlans.includes(planType)) {
          return JSON.stringify({
            error: `Plano "${planType}" não disponível para o lançamento ${launch.slug}. Planos disponíveis: ${resolvedPlanConfig.availablePlans.join(', ')}.`,
          });
        }

        const termMonths =
          input.termMonths === undefined ? (config.prazosMeses[0] ?? 36) : input.termMonths;
        if (!isPositiveFiniteNumber(termMonths)) {
          return JSON.stringify({ error: 'termMonths deve ser um número positivo de meses.' });
        }

        const inccRate = input.inccRate === undefined ? config.inccSimuladoAnual : input.inccRate;
        if (!isNonNegativeFiniteNumber(inccRate)) {
          return JSON.stringify({
            error: 'inccRate deve ser um número maior ou igual a 0 em formato decimal.',
          });
        }

        const result = calculateDirectFlow({
          propertyValue,
          planType,
          termMonths,
          inccRate,
          config,
        });

        return JSON.stringify({
          mode: 'direct',
          launch: {
            slug: launch.slug,
            nome: launch.nome,
            bairro: launch.bairro,
            url: `${SITE_URL}/lancamentos/${launch.slug}`,
          },
          inputs: {
            propertyValue,
            planType,
            termMonths,
            inccRate,
          },
          config: {
            modelo: config.modelo,
            sinalPercentual: config.sinalPercentual,
            sinalParcelas: config.sinalParcelas,
            prazosMeses: config.prazosMeses,
            planosDisponiveis: resolvedPlanConfig.availablePlans,
            observacao: config.observacao,
            tabelaValidadeAte: config.tabelaValidadeAte ?? null,
          },
          result,
        });
      }

      const rentalStudy = launch.potencialLocacao;
      const shortStay = rentalStudy?.curtaDuracao;
      if (!rentalStudy || !shortStay) {
        return JSON.stringify({
          error: `Estudo de locação curta duração não disponível para o lançamento: ${launch.slug}`,
        });
      }

      const acquisitionValue =
        input.acquisitionValue === undefined
          ? shortStay.valorReferenciaPadrao
          : input.acquisitionValue;
      if (!isPositiveFiniteNumber(acquisitionValue)) {
        return JSON.stringify({ error: 'acquisitionValue deve ser um número positivo em reais.' });
      }

      const adr = input.adr === undefined ? shortStay.diariaMediaBh : input.adr;
      if (!isPositiveFiniteNumber(adr)) {
        return JSON.stringify({ error: 'adr deve ser um número positivo em reais.' });
      }

      const occupancyPct =
        input.occupancyPct === undefined ? shortStay.ocupacaoPadraoPct : input.occupancyPct;
      if (!isPercentageNumber(occupancyPct)) {
        return JSON.stringify({ error: 'occupancyPct deve ser um número entre 0 e 100.' });
      }

      const opexPct = input.opexPct === undefined ? shortStay.opexPadraoPct : input.opexPct;
      if (!isPercentageNumber(opexPct)) {
        return JSON.stringify({ error: 'opexPct deve ser um número entre 0 e 100.' });
      }

      const daysPerMonth =
        input.daysPerMonth === undefined ? shortStay.diasPorMes : input.daysPerMonth;
      if (!isPositiveFiniteNumber(daysPerMonth)) {
        return JSON.stringify({ error: 'daysPerMonth deve ser um número positivo.' });
      }

      const result = calculateShortStayRental({
        acquisitionValue,
        adr,
        occupancyPct,
        opexPct,
        daysPerMonth,
      });

      return JSON.stringify({
        mode: 'rental',
        launch: {
          slug: launch.slug,
          nome: launch.nome,
          bairro: launch.bairro,
          url: `${SITE_URL}/lancamentos/${launch.slug}`,
        },
        inputs: {
          acquisitionValue,
          adr,
          occupancyPct,
          opexPct,
          daysPerMonth,
        },
        longTermOptions: rentalStudy.longaDuracao,
        complianceNotice: rentalStudy.avisoConformidade,
        result,
      });
    },
  };

  const listNeighborhoodsTool = {
    name: WEBMCP_TOOL_NAMES.listNeighborhoods,
    description:
      'Lista os guias de bairros de Belo Horizonte cobertos pelo Terraço, com resumo, mobilidade, geolocalização, mídia e lançamentos ativos.',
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
      const lancamentosService = inject(LancamentosService);
      const { BairrosService } = await import('./bairros.service');
      const bairrosService = injector.get(BairrosService);
      const [bairros, launches] = await Promise.all([
        bairrosService.loadBairros(),
        lancamentosService.loadLancamentos(),
      ]);
      const launchesByBairro = indexLaunchesByNormalizedBairro(launches);

      return JSON.stringify(
        bairros.map((b) => ({
          slug: b.slug,
          nome: b.nome,
          regiao: b.regiao,
          cidade: b.cidade,
          geo: toNormalizedGeo(b.geo),
          resumo: b.resumo,
          mobilidade: b.mobilidade,
          matchBairros: b.matchBairros,
          nearbyBairros: b.nearbyBairros ?? [],
          media: toAbsoluteBairroMedia(b.media),
          activeLaunchSlugs: resolveActiveLaunchSlugsForBairro(b, launchesByBairro),
          updatedAt: toNullableUpdatedAt(b.updatedAt),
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
      const lancamentosService = inject(LancamentosService);
      const slug = typeof input?.slug === 'string' ? input.slug.trim() : '';
      if (!slug) {
        return JSON.stringify({ error: `Bairro não encontrado: ${slug}` });
      }
      const { BairrosService } = await import('./bairros.service');
      const bairrosService = injector.get(BairrosService);
      const [bairro, launches] = await Promise.all([
        bairrosService.loadBySlug(slug),
        lancamentosService.loadLancamentos(),
      ]);
      if (!bairro) {
        return JSON.stringify({ error: `Bairro não encontrado: ${slug}` });
      }
      const launchesByBairro = indexLaunchesByNormalizedBairro(launches);

      return JSON.stringify({
        slug: bairro.slug,
        nome: bairro.nome,
        regiao: bairro.regiao,
        cidade: bairro.cidade,
        uf: bairro.uf,
        geo: toNormalizedGeo(bairro.geo),
        resumo: bairro.resumo,
        mobilidade: bairro.mobilidade,
        servicos: bairro.servicos,
        perfilImoveis: bairro.perfilImoveis,
        matchBairros: bairro.matchBairros,
        nearbyBairros: bairro.nearbyBairros ?? [],
        media: toAbsoluteBairroMedia(bairro.media),
        activeLaunchSlugs: resolveActiveLaunchSlugsForBairro(bairro, launchesByBairro),
        faqs: bairro.faqs,
        updatedAt: toNullableUpdatedAt(bairro.updatedAt),
        url: `${SITE_URL}/bairros/${bairro.slug}`,
      });
    },
  };

  return [
    listLaunchesTool,
    getLaunchDetailsTool,
    compareLaunchesTool,
    simulateBankFinancingTool,
    simulatePaymentFlowTool,
    listNeighborhoodsTool,
    getNeighborhoodDetailsTool,
  ] as [
    typeof listLaunchesTool,
    typeof getLaunchDetailsTool,
    typeof compareLaunchesTool,
    typeof simulateBankFinancingTool,
    typeof simulatePaymentFlowTool,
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
