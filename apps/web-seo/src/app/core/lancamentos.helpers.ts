import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from './format.utils';
import type { UtmParams } from './utm.service';

export interface LaunchMediaItem {
  url: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface LaunchDocItem {
  titulo: string;
  url: string;
}

export interface LaunchEntornoItem {
  local: string;
  tempo: string;
  modo?: 'a-pe' | 'carro';
}

export interface LaunchPilarSubgroup {
  titulo: string;
  itens: string[];
}

export interface LaunchPilarGroup {
  id: 'lazer' | 'praticidade' | 'seguranca' | 'acabamentos' | 'uso';
  label: string;
  itens: string[];
  subgrupos?: LaunchPilarSubgroup[];
}

export interface LaunchDirectFlowConfig {
  readonly modelo: string;
  readonly valorPadrao: number;
  readonly valorMinimo: number;
  readonly valorMaximo: number;
  readonly passo: number;
  readonly sinalPercentual: number;
  readonly sinalParcelas: number;
  readonly prazosMeses: readonly number[];
  readonly planoHibridoMensalPercentual: number;
  readonly planoHibridoAnualPercentual: number;
  readonly planoHibridoAnuaisMeses: readonly number[];
  readonly planoHibridoChavesPercentual: number;
  readonly inccSimuladoAnual: number;
  readonly observacao: string;
}

export interface LaunchRentalOption {
  readonly configuracao: string;
  readonly mensalBruto: number;
  readonly anualBruto: number;
  readonly detalhe?: string;
}

export interface LaunchShortStayConfig {
  readonly fonteMercado: string;
  readonly anunciosAtivosBh: number;
  readonly crescimentoOfertaAnualPct: number;
  readonly diariaMediaBh: number;
  readonly ocupacaoBaseBhPct: number;
  readonly valorReferenciaPadrao: number;
  readonly valoresReferenciaOpcoes: readonly number[];
  readonly diariasOpcoes: readonly number[];
  readonly ocupacoesOpcoesPct: readonly number[];
  readonly ocupacaoPadraoPct: number;
  readonly opexPadraoPct: number;
  readonly diasPorMes: number;
}

export interface LaunchRentalStudy {
  readonly longaDuracao: readonly LaunchRentalOption[];
  readonly curtaDuracao?: LaunchShortStayConfig;
  readonly avisoConformidade: string;
}

export interface LaunchMarketBenchmarkItem {
  readonly nome: string;
  readonly bairro: string;
  readonly areaReferencia: string;
  readonly precoMetroQuadrado: string;
  readonly detalhe?: string;
  readonly destaque?: boolean;
}

export interface LaunchNeighborhoodStat {
  readonly valor: string;
  readonly rotulo: string;
}

export interface LaunchNeighborhoodContext {
  readonly titulo: string;
  readonly fonte: string;
  readonly indicadores: readonly LaunchNeighborhoodStat[];
  readonly resumoDemanda: string;
}

export interface LaunchFloorPlan {
  id: string;
  titulo: string;
  categoria: string;
  metragem: string;
  quartos: string;
  banhos: string;
  unidades?: string;
  destaque?: string;
  precoAPartirDe?: number;
  entradaExemplo?: number;
  parcelaExemplo?: string;
  imagem: string;
  width: number;
  height: number;
  alt: string;
}

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export function isValidGeoCoordinates(value: unknown): value is GeoCoordinates {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const lat = candidate['lat'];
  const lng = candidate['lng'];
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Lightweight list projection serialized into `TransferState` for catalog,
 * home, and neighborhood list routes. Omits detail-only fields (`pilares`,
 * `galeria`, `plantas`, `fluxoDireto`, `potencialLocacao`, `comparativoMercado`,
 * `entorno`, `diferenciais`, `condicoesEspeciais`, etc.).
 */
export interface LancamentoSummary {
  slug: string;
  nome: string;
  construtora?: string;
  bairro: string;
  cidade: string;
  geo?: GeoCoordinates;
  badge: string;
  tags: string[];
  quartos: string;
  metragem: string;
  tipologias: string;
  vagas: string;
  precoAPartirDe?: number;
  entrega?: string;
  resumo: string;
  imagem: string;
  imagemWidth: number;
  imagemHeight: number;
  imagemAlt: string;
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  order?: number;
  published?: boolean;
  updatedAt?: string | null;
  searchTokens?: string;
}

export interface Lancamento extends LancamentoSummary {
  tagline: string;
  uf: string;
  endereco: string;
  estrutura?: string;
  projetos?: string;
  registro?: string;
  entradaMinima?: number;
  precoMetroQuadrado?: string;
  corCapa: 'moss' | 'ipe' | 'guava';
  diferenciais: string[];
  pilares?: LaunchPilarGroup[];
  entorno?: LaunchEntornoItem[];
  condicoesEspeciais?: string[];
  plantasObservacao?: string;
  fluxoDireto?: LaunchDirectFlowConfig;
  potencialLocacao?: LaunchRentalStudy;
  comparativoMercado?: readonly LaunchMarketBenchmarkItem[];
  comparativoObservacao?: string;
  contextoBairro?: LaunchNeighborhoodContext;
  avisosLegais?: readonly string[];
  whatsappMensagem: string;
  galeria?: LaunchMediaItem[];
  plantas?: LaunchFloorPlan[];
  bookUrl?: string;
  plantasUrls?: LaunchDocItem[];
}

export const WHATSAPP_NUMBER = '5531995519487';

export const QUICK_NEIGHBORHOODS: string[] = ['Estoril', 'Prado', 'Santa Efigênia', 'Serrano'];

const OBJECTIVE_SCORING_KEYWORDS = [
  'repasse caixa',
  'entrada parcelada',
  'itbi',
  'fgts',
  'bonus',
  '1 quarto',
  '2 quartos',
  'cobertura',
  'garden',
  'suite',
  '2 vagas',
  'lazer completo',
  'vista panoramica',
  'varanda',
  'studio',
  'coworking',
  'novomarket',
  'preco de custo',
  'locacao',
  'short-stay',
  'santa efigenia',
  'estoril',
  'prado',
  'edge',
  'patrimar',
] as const;

export function buildLancamentoSearchTokens(
  item: Pick<LancamentoSummary, 'quartos' | 'tipologias' | 'resumo' | 'bairro' | 'tags'> & {
    condicoesEspeciais?: readonly string[];
    diferenciais?: readonly string[];
    searchTokens?: string;
  },
): string | undefined {
  const extraParts: string[] = [];
  if (Array.isArray(item.condicoesEspeciais) && item.condicoesEspeciais.length > 0) {
    extraParts.push(...item.condicoesEspeciais);
  }
  if (Array.isArray(item.diferenciais) && item.diferenciais.length > 0) {
    extraParts.push(...item.diferenciais);
  }
  if (typeof item.searchTokens === 'string' && item.searchTokens.trim().length > 0) {
    extraParts.push(item.searchTokens);
  }

  if (extraParts.length === 0) {
    return undefined;
  }

  const baseHaystack = normalizeSearchText(
    [item.quartos, item.tipologias, item.resumo, item.bairro, ...item.tags].join(' '),
  );
  const extraHaystack = normalizeSearchText(extraParts.join(' '));

  const matched = OBJECTIVE_SCORING_KEYWORDS.filter(
    (keyword) => extraHaystack.includes(keyword) && !baseHaystack.includes(keyword),
  );

  return matched.length > 0 ? matched.join(' ') : undefined;
}

export function toLancamentoSummary(item: Lancamento | LancamentoSummary): LancamentoSummary {
  const searchTokens = buildLancamentoSearchTokens(item);
  return {
    slug: item.slug,
    nome: item.nome,
    ...(item.construtora ? { construtora: item.construtora } : {}),
    bairro: item.bairro,
    cidade: item.cidade,
    ...(isValidGeoCoordinates(item.geo) ? { geo: { lat: item.geo.lat, lng: item.geo.lng } } : {}),
    badge: item.badge,
    tags: [...item.tags],
    quartos: item.quartos,
    metragem: item.metragem,
    tipologias: item.tipologias,
    vagas: item.vagas,
    ...(typeof item.precoAPartirDe === 'number' ? { precoAPartirDe: item.precoAPartirDe } : {}),
    ...(item.entrega ? { entrega: item.entrega } : {}),
    resumo: item.resumo,
    imagem: item.imagem,
    imagemWidth: item.imagemWidth,
    imagemHeight: item.imagemHeight,
    imagemAlt: item.imagemAlt,
    ...(typeof item.order === 'number' ? { order: item.order } : {}),
    ...(item.published === false ? { published: false } : {}),
    ...(typeof item.updatedAt === 'string' && item.updatedAt.length > 0
      ? { updatedAt: item.updatedAt }
      : {}),
    ...(searchTokens ? { searchTokens } : {}),
  };
}

export function buildWhatsAppUrl(mensagem: string, utmParams?: UtmParams): string {
  const params = new URLSearchParams();
  if (utmParams?.utmSource) {
    params.set('utm_source', utmParams.utmSource);
  }
  if (utmParams?.utmMedium) {
    params.set('utm_medium', utmParams.utmMedium);
  }
  if (utmParams?.utmCampaign) {
    params.set('utm_campaign', utmParams.utmCampaign);
  }
  const utmQuery = params.toString();
  const base = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`;
  return utmQuery ? `${base}&${utmQuery}` : base;
}

export function formatCurrencyBRL(value: number): string {
  return BRL_CURRENCY_FORMATTER.format(value);
}

interface NormalizedLancamentoIndex {
  readonly bairro: string;
  readonly quartos: string;
  readonly tags: ReadonlySet<string>;
  readonly tipologiaHaystack: string;
  readonly searchable: string;
  readonly objectiveHaystack: string;
}

const TIPOLOGIA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  '1 quarto': ['1 quarto', '1 suite'],
  '2 quartos': ['2 quartos', '2 suites'],
  'studio ou 1 quarto': ['studio', '1 quarto', '1 suite'],
  '2 quartos com suite': ['2 quartos', '2 suites'],
  'garden ou cobertura': ['garden', 'cobertura'],
};

const REGIAO_PRESET_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  'estoril / buritis': ['estoril', 'buritis'],
  'santa efigenia': ['santa efigenia'],
  'serrano / castelo': ['serrano', 'castelo'],
  'qualquer regiao': [],
};

export function expandTipologiaKeywords(tipologia: string): readonly string[] {
  const normalized = normalizeSearchText(tipologia);
  if (!normalized || normalized === 'todas') {
    return [];
  }
  const expanded = TIPOLOGIA_ALIASES[normalized];
  return expanded ?? [normalized];
}

export function expandRegiaoKeywords(query: string): readonly string[] {
  const trimmed = query.trim();
  if (!trimmed || trimmed.toLowerCase() === 'todos') {
    return [];
  }
  const normalized = normalizeSearchText(trimmed);
  if (!normalized || normalized === 'todos' || normalized === 'qualquer regiao') {
    return [];
  }
  const expanded = REGIAO_PRESET_KEYWORDS[normalized];
  return expanded ?? [normalized];
}

const normalizedLancamentoCache = new WeakMap<LancamentoSummary, NormalizedLancamentoIndex>();

function buildObjectiveHaystack(item: LancamentoSummary | Lancamento): string {
  const extraParts: string[] = [];
  if ('condicoesEspeciais' in item && Array.isArray(item.condicoesEspeciais)) {
    extraParts.push(...item.condicoesEspeciais);
  }
  if ('diferenciais' in item && Array.isArray(item.diferenciais)) {
    extraParts.push(...item.diferenciais);
  }
  if (item.searchTokens) {
    extraParts.push(item.searchTokens);
  }

  return normalizeSearchText(
    [item.quartos, item.tipologias, item.resumo, item.bairro, ...item.tags, ...extraParts].join(
      ' ',
    ),
  );
}

function getNormalizedLancamentoIndex(
  item: LancamentoSummary | Lancamento,
): NormalizedLancamentoIndex {
  let cached = normalizedLancamentoCache.get(item);
  if (!cached) {
    const rawTipologiaHaystack = normalizeSearchText(
      `${item.quartos} ${item.tipologias} ${item.resumo} ${item.tags.join(' ')}`,
    );
    const canonicalTipologiaTokens: string[] = [];
    if (
      /\b1\s+suite\b/.test(rawTipologiaHaystack) ||
      /\b1\s+e\s+\d+\s+quartos?\b/.test(rawTipologiaHaystack)
    ) {
      canonicalTipologiaTokens.push('1 quarto');
    }
    if (/\b2\s+suites?\b/.test(rawTipologiaHaystack)) {
      canonicalTipologiaTokens.push('2 quartos');
    }
    const tipologiaHaystack =
      canonicalTipologiaTokens.length > 0
        ? `${rawTipologiaHaystack} ${canonicalTipologiaTokens.join(' ')}`
        : rawTipologiaHaystack;

    cached = {
      bairro: normalizeSearchText(item.bairro),
      quartos: normalizeSearchText(item.quartos),
      tags: new Set(item.tags.map((tag) => normalizeSearchText(tag))),
      tipologiaHaystack,
      searchable: normalizeSearchText(
        [
          item.nome,
          item.construtora ?? '',
          item.bairro,
          item.cidade,
          item.quartos,
          item.tipologias,
          item.resumo,
          ...item.tags,
        ].join(' '),
      ),
      objectiveHaystack: buildObjectiveHaystack(item),
    };
    normalizedLancamentoCache.set(item, cached);
  }
  return cached;
}

function matchesTipologiaFilter(
  tipologiaHaystack: string,
  tipologiaKeywords: readonly string[],
): boolean {
  return tipologiaKeywords.some((keyword) => tipologiaHaystack.includes(keyword));
}

function scoreNormalizedLancamentoForObjetivo(
  item: LancamentoSummary | Lancamento,
  normalizedObjetivo: string,
  haystack: string,
): number {
  let score = 0;

  if (normalizedObjetivo.includes('aluguel')) {
    if (haystack.includes('repasse caixa') || haystack.includes('entrada parcelada')) {
      score += 3;
    }
    if (haystack.includes('itbi') || haystack.includes('fgts') || haystack.includes('bonus')) {
      score += 2;
    }
    if (typeof item.precoAPartirDe === 'number' && item.precoAPartirDe > 0) {
      if (item.precoAPartirDe <= 450_000) score += 3;
      else if (item.precoAPartirDe <= 650_000) score += 1;
    }
    if (haystack.includes('1 quarto') || haystack.includes('2 quartos')) {
      score += 1;
    }
    return score;
  }

  if (normalizedObjetivo.includes('upgrade')) {
    if (haystack.includes('cobertura') || haystack.includes('garden')) score += 3;
    if (haystack.includes('suite')) score += 2;
    if (haystack.includes('2 vagas') || haystack.includes('lazer completo')) score += 2;
    if (haystack.includes('vista panoramica') || haystack.includes('varanda')) score += 1;
    return score;
  }

  if (normalizedObjetivo.includes('investir')) {
    if (haystack.includes('studio') || haystack.includes('1 quarto')) score += 3;
    if (haystack.includes('coworking') || haystack.includes('novomarket')) score += 2;
    if (
      haystack.includes('preco de custo') ||
      haystack.includes('locacao') ||
      haystack.includes('short-stay')
    ) {
      score += 2;
    }
    if (
      haystack.includes('santa efigenia') ||
      haystack.includes('estoril') ||
      haystack.includes('prado')
    ) {
      score += 2;
    }
    if (haystack.includes('edge') || haystack.includes('patrimar')) score += 1;
    return score;
  }

  return 0;
}

export function scoreLancamentoForObjetivo(
  item: LancamentoSummary | Lancamento,
  objetivo: string | null | undefined,
): number {
  const normalizedObjetivo = normalizeSearchText(objetivo ?? '');
  if (!normalizedObjetivo) {
    return 0;
  }

  const { objectiveHaystack } = getNormalizedLancamentoIndex(item);
  return scoreNormalizedLancamentoForObjetivo(item, normalizedObjetivo, objectiveHaystack);
}

export function rankLancamentosByObjetivo<T extends LancamentoSummary>(
  items: readonly T[],
  objetivo: string | null | undefined,
): T[] {
  const normalizedObjetivo = normalizeSearchText(objetivo ?? '');
  if (!normalizedObjetivo) {
    return [...items];
  }

  return [...items]
    .map((item, index) => ({
      item,
      index,
      score: scoreNormalizedLancamentoForObjetivo(
        item,
        normalizedObjetivo,
        getNormalizedLancamentoIndex(item).objectiveHaystack,
      ),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

export function filterLancamentos<T extends LancamentoSummary>(
  query: string,
  activeFilter: string,
  items: readonly T[],
  tipologiaFilter = 'Todas',
  objetivoFilter: string | null = null,
  bairroFilter = '',
): T[] {
  const queryKeywords = expandRegiaoKeywords(query);
  const isAllFilter = activeFilter === 'Todos';
  const normalizedActiveFilter = isAllFilter ? '' : normalizeSearchText(activeFilter);
  const tipologiaKeywords = expandTipologiaKeywords(tipologiaFilter);
  const hasTipologiaFilter = tipologiaKeywords.length > 0;
  const bairroKeywords = expandRegiaoKeywords(bairroFilter);
  const hasBairroFilter = bairroKeywords.length > 0;

  if (isAllFilter && !hasTipologiaFilter && !hasBairroFilter && queryKeywords.length === 0) {
    return rankLancamentosByObjetivo(items, objetivoFilter);
  }

  const filtered = items.filter((item) => {
    const index = getNormalizedLancamentoIndex(item);
    const matchesFilter =
      isAllFilter ||
      index.quartos.includes(normalizedActiveFilter) ||
      index.tags.has(normalizedActiveFilter);

    if (!matchesFilter) return false;

    if (hasBairroFilter && !bairroKeywords.some((keyword) => index.bairro === keyword)) {
      return false;
    }

    if (hasTipologiaFilter && !matchesTipologiaFilter(index.tipologiaHaystack, tipologiaKeywords)) {
      return false;
    }

    if (queryKeywords.length === 0) return true;

    return queryKeywords.some((keyword) => index.searchable.includes(keyword));
  });

  return rankLancamentosByObjetivo(filtered, objetivoFilter);
}
