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

export interface LaunchVisitCapabilities {
  /** Whether a decorated model apartment is available for in-person visits. */
  readonly decoradoDisponivel?: boolean;
  /** Optional custom in-person venue label (falls back to launch address when omitted). */
  readonly localPresencial?: string;
}

export interface LaunchFaqItem {
  readonly pergunta: string;
  readonly resposta: string;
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

export type DirectPlanType = 'equal' | 'hybrid';

export interface LaunchDirectFlowConfig {
  readonly modelo: string;
  readonly valorPadrao: number;
  readonly valorMinimo: number;
  readonly valorMaximo: number;
  readonly passo: number;
  readonly sinalPercentual: number;
  readonly sinalParcelas: number;
  readonly prazosMeses: readonly number[];
  readonly planosDisponiveis?: readonly DirectPlanType[];
  readonly planoPadrao?: DirectPlanType;
  readonly planoHibridoMensalPercentual: number;
  readonly planoHibridoAnualPercentual: number;
  readonly planoHibridoAnuaisMeses: readonly number[];
  readonly planoHibridoChavesPercentual: number;
  readonly inccSimuladoAnual: number;
  readonly tabelaValidadeAte?: string;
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

export type LancamentoParkingPolicy = 'included' | 'optional' | 'on-request' | 'none';

export type LancamentoStageSlug =
  'pre-lancamento' | 'lancamento' | 'em-construcao' | 'pronto-para-morar';

export const CANONICAL_STAGE_SLUGS: readonly LancamentoStageSlug[] = [
  'pre-lancamento',
  'lancamento',
  'em-construcao',
  'pronto-para-morar',
] as const;

export type LancamentoAmenitySlug =
  'piscina' | 'academia' | 'coworking' | 'pet-place' | 'espaco-gourmet' | 'portaria-24h';

export const CANONICAL_AMENITY_SLUGS: readonly LancamentoAmenitySlug[] = [
  'piscina',
  'academia',
  'coworking',
  'pet-place',
  'espaco-gourmet',
  'portaria-24h',
] as const;

export interface LaunchSpecBand {
  readonly minArea: number;
  readonly maxArea: number;
  readonly minPrice?: number;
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
  stageSlug?: LancamentoStageSlug;
  tags: string[];
  amenitySlugs?: readonly LancamentoAmenitySlug[];
  quartos: string;
  maxSuites?: number;
  maxBathrooms?: number;
  metragem: string;
  tipologias: string;
  vagas: string;
  parkingPolicy?: LancamentoParkingPolicy;
  maxIncludedParkingSpots?: number;
  specBands?: readonly LaunchSpecBand[];
  precoAPartirDe?: number;
  precoMaximo?: number;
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
  faqs?: readonly LaunchFaqItem[];
  bookUrl?: string;
  plantasUrls?: LaunchDocItem[];
  visita?: LaunchVisitCapabilities;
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

export function buildLaunchSpecBands(
  item: Pick<LancamentoSummary, 'specBands'> & { plantas?: readonly LaunchFloorPlan[] },
): LaunchSpecBand[] | undefined {
  if ('plantas' in item && Array.isArray(item.plantas) && item.plantas.length > 0) {
    const byAreaKey = new Map<string, { minArea: number; maxArea: number; minPrice?: number }>();
    for (const planta of item.plantas) {
      const { minArea, maxArea } = parseAreaRange(planta.metragem);
      if (minArea === null || maxArea === null) {
        continue;
      }
      const validPrice =
        typeof planta.precoAPartirDe === 'number' &&
        Number.isFinite(planta.precoAPartirDe) &&
        planta.precoAPartirDe > 0
          ? planta.precoAPartirDe
          : undefined;
      const key = `${minArea}:${maxArea}`;
      const existing = byAreaKey.get(key);
      if (!existing) {
        byAreaKey.set(key, {
          minArea,
          maxArea,
          ...(validPrice !== undefined ? { minPrice: validPrice } : {}),
        });
      } else if (
        validPrice !== undefined &&
        (existing.minPrice === undefined || validPrice < existing.minPrice)
      ) {
        existing.minPrice = validPrice;
      }
    }
    const bands = Array.from(byAreaKey.values());
    return bands.length > 0 ? bands : undefined;
  }

  if (Array.isArray(item.specBands) && item.specBands.length > 0) {
    const bands = item.specBands
      .filter(
        (band) =>
          typeof band.minArea === 'number' &&
          Number.isFinite(band.minArea) &&
          band.minArea > 0 &&
          typeof band.maxArea === 'number' &&
          Number.isFinite(band.maxArea) &&
          band.maxArea >= band.minArea,
      )
      .map((band) => ({
        minArea: band.minArea,
        maxArea: band.maxArea,
        ...(typeof band.minPrice === 'number' && Number.isFinite(band.minPrice) && band.minPrice > 0
          ? { minPrice: band.minPrice }
          : {}),
      }));
    return bands.length > 0 ? bands : undefined;
  }

  return undefined;
}

export function resolveParkingInfo(
  item: Pick<LancamentoSummary, 'vagas' | 'parkingPolicy' | 'maxIncludedParkingSpots'>,
): ParsedParkingInfo {
  const parsed = parseParkingInfo(item.vagas);
  const policy: LancamentoParkingPolicy = item.parkingPolicy ?? parsed.policy;

  if (policy !== 'included') {
    return {
      policy,
      maxIncludedParkingSpots: 0,
      hasParking: false,
      hasMultipleParking: false,
    };
  }

  const maxIncludedParkingSpots =
    typeof item.maxIncludedParkingSpots === 'number' &&
    Number.isFinite(item.maxIncludedParkingSpots) &&
    item.maxIncludedParkingSpots >= 0
      ? Math.floor(item.maxIncludedParkingSpots)
      : Math.max(1, parsed.maxIncludedParkingSpots);

  return {
    policy: 'included',
    maxIncludedParkingSpots,
    hasParking: maxIncludedParkingSpots >= 1,
    hasMultipleParking: maxIncludedParkingSpots >= 2,
  };
}

function resolveLancamentoMaxPrice(item: Lancamento | LancamentoSummary): number | undefined {
  if (
    typeof item.precoMaximo === 'number' &&
    Number.isFinite(item.precoMaximo) &&
    item.precoMaximo > 0
  ) {
    return item.precoMaximo;
  }
  if ('fluxoDireto' in item) {
    const flowMax = item.fluxoDireto?.valorMaximo;
    if (typeof flowMax === 'number' && Number.isFinite(flowMax) && flowMax > 0) {
      return flowMax;
    }
  }
  return undefined;
}

function estimateUnpricedBandMinPrice(
  targetArea: number,
  buildingBasePrice: number,
  buildingMaxPrice: number | null,
  minArea: number | null,
  maxArea: number | null,
): number | null {
  if (minArea === null || minArea <= 0) {
    return null;
  }

  if (
    buildingMaxPrice !== null &&
    buildingMaxPrice >= buildingBasePrice &&
    maxArea !== null &&
    maxArea > minArea
  ) {
    const ratio = Math.min(1, Math.max(0, (targetArea - minArea) / (maxArea - minArea)));
    return buildingBasePrice + ratio * (buildingMaxPrice - buildingBasePrice);
  }

  const scale = Math.max(1, targetArea / minArea);
  return buildingBasePrice * scale;
}

const STAGE_SLUG_SET = new Set<string>(CANONICAL_STAGE_SLUGS);
const AMENITY_SLUG_SET = new Set<string>(CANONICAL_AMENITY_SLUGS);

const AMENITY_MATCHERS: readonly {
  readonly slug: LancamentoAmenitySlug;
  readonly pattern: RegExp;
}[] = [
  { slug: 'piscina', pattern: /\bpiscinas?\b/ },
  { slug: 'academia', pattern: /\b(?:academia|fitness|crossfit)\b/ },
  { slug: 'coworking', pattern: /\bcoworking\b/ },
  { slug: 'pet-place', pattern: /\b(?:pet\s*place|espaco\s*pet|pet\s*care)\b/ },
  {
    slug: 'espaco-gourmet',
    pattern: /\b(?:espaco\s*gourmet|terraco\s*gourmet|area\s*gourmet|gourmet)\b/,
  },
  { slug: 'portaria-24h', pattern: /\b(?:portaria|guarita)\s*24\s*h?\b/ },
] as const;

const AMENITY_PILAR_IDS = new Set<LaunchPilarGroup['id']>(['lazer', 'praticidade', 'seguranca']);

export function isLancamentoStageSlug(value: unknown): value is LancamentoStageSlug {
  return typeof value === 'string' && STAGE_SLUG_SET.has(value);
}

export function isLancamentoAmenitySlug(value: unknown): value is LancamentoAmenitySlug {
  return typeof value === 'string' && AMENITY_SLUG_SET.has(value);
}

export function parseStageSlug(badge: string | null | undefined): LancamentoStageSlug | undefined {
  const normalized = normalizeSearchText(badge ?? '');
  if (!normalized) {
    return undefined;
  }
  if (normalized.includes('pre-lancamento') || normalized.includes('pre lancamento')) {
    return 'pre-lancamento';
  }
  if (
    normalized.includes('em construcao') ||
    normalized.includes('em-construcao') ||
    normalized.includes('em obras') ||
    normalized.includes('obras')
  ) {
    return 'em-construcao';
  }
  if (normalized.includes('pronto')) {
    return 'pronto-para-morar';
  }
  if (normalized.includes('lancamento')) {
    return 'lancamento';
  }
  return undefined;
}

export function extractAmenitySlugs(
  item: Pick<LancamentoSummary, 'tags' | 'amenitySlugs'> & {
    pilares?: readonly LaunchPilarGroup[];
  },
): LancamentoAmenitySlug[] {
  const matched = new Set<LancamentoAmenitySlug>();

  if (Array.isArray(item.amenitySlugs)) {
    for (const slug of item.amenitySlugs) {
      if (isLancamentoAmenitySlug(slug)) {
        matched.add(slug);
      }
    }
  }

  const texts: string[] = [...item.tags];
  if ('pilares' in item && Array.isArray(item.pilares)) {
    for (const pilar of item.pilares) {
      if (!AMENITY_PILAR_IDS.has(pilar.id)) {
        continue;
      }
      texts.push(...pilar.itens);
      if (Array.isArray(pilar.subgrupos)) {
        for (const subgrupo of pilar.subgrupos) {
          texts.push(...subgrupo.itens);
        }
      }
    }
  }

  if (texts.length > 0) {
    const haystack = normalizeSearchText(texts.join(' '));
    for (const { slug, pattern } of AMENITY_MATCHERS) {
      if (pattern.test(haystack)) {
        matched.add(slug);
      }
    }
  }

  return CANONICAL_AMENITY_SLUGS.filter((slug) => matched.has(slug));
}

export function parseSuitesCount(raw: string | null | undefined): number {
  const normalized = normalizeSearchText(raw ?? '');
  if (!normalized || !/\bsuites?\b/.test(normalized)) {
    return 0;
  }
  let maxCount = 0;
  for (const match of normalized.matchAll(/\b(\d+)\s*suites?\b/g)) {
    const count = Number.parseInt(match[1] ?? '', 10);
    if (Number.isFinite(count) && count > maxCount) {
      maxCount = count;
    }
  }
  return maxCount > 0 ? maxCount : 1;
}

export function resolveMaxSuites(
  item: Pick<LancamentoSummary, 'quartos' | 'maxSuites'> & {
    plantas?: readonly LaunchFloorPlan[];
  },
): number {
  let maxSuites = parseSuitesCount(item.quartos);
  if (
    typeof item.maxSuites === 'number' &&
    Number.isFinite(item.maxSuites) &&
    item.maxSuites >= 0
  ) {
    maxSuites = Math.max(maxSuites, Math.floor(item.maxSuites));
  }
  if ('plantas' in item && Array.isArray(item.plantas)) {
    for (const planta of item.plantas) {
      maxSuites = Math.max(maxSuites, parseSuitesCount(planta.quartos));
    }
  }
  return maxSuites;
}

export function parseBathroomsCount(raw: string | null | undefined): number {
  const normalized = normalizeSearchText(raw ?? '');
  if (!normalized) {
    return 0;
  }
  let baseCount = 0;
  for (const match of normalized.matchAll(/\b(\d+)\s*(?:banhos?|banheiros?)\b/g)) {
    const count = Number.parseInt(match[1] ?? '', 10);
    if (Number.isFinite(count) && count > baseCount) {
      baseCount = count;
    }
  }
  const hasLavabo = /\blavabos?\b/.test(normalized);
  if (baseCount > 0) {
    return hasLavabo ? baseCount + 1 : baseCount;
  }
  return hasLavabo ? 1 : 0;
}

export function resolveMaxBathrooms(
  item: Pick<LancamentoSummary, 'maxBathrooms'> & {
    plantas?: readonly LaunchFloorPlan[];
  },
): number | undefined {
  let maxBathrooms: number | undefined =
    typeof item.maxBathrooms === 'number' &&
    Number.isFinite(item.maxBathrooms) &&
    item.maxBathrooms >= 0
      ? Math.floor(item.maxBathrooms)
      : undefined;

  if ('plantas' in item && Array.isArray(item.plantas) && item.plantas.length > 0) {
    for (const planta of item.plantas) {
      const count = parseBathroomsCount(planta.banhos);
      if (count > 0) {
        maxBathrooms = maxBathrooms === undefined ? count : Math.max(maxBathrooms, count);
      }
    }
  }
  return maxBathrooms;
}

export function toLancamentoSummary(item: Lancamento | LancamentoSummary): LancamentoSummary {
  const searchTokens = buildLancamentoSearchTokens(item);
  const parkingInfo = resolveParkingInfo(item);
  const specBands = buildLaunchSpecBands(item);
  const precoMaximo = resolveLancamentoMaxPrice(item);
  const stageSlug = isLancamentoStageSlug(item.stageSlug)
    ? item.stageSlug
    : parseStageSlug(item.badge);
  const amenitySlugs = extractAmenitySlugs(item);
  const maxSuites = resolveMaxSuites(item);
  const maxBathrooms = resolveMaxBathrooms(item);
  return {
    slug: item.slug,
    nome: item.nome,
    ...(item.construtora ? { construtora: item.construtora } : {}),
    bairro: item.bairro,
    cidade: item.cidade,
    ...(isValidGeoCoordinates(item.geo) ? { geo: { lat: item.geo.lat, lng: item.geo.lng } } : {}),
    badge: item.badge,
    ...(stageSlug ? { stageSlug } : {}),
    tags: [...item.tags],
    ...(amenitySlugs.length > 0 ? { amenitySlugs } : {}),
    quartos: item.quartos,
    maxSuites,
    ...(maxBathrooms !== undefined ? { maxBathrooms } : {}),
    metragem: item.metragem,
    tipologias: item.tipologias,
    vagas: item.vagas,
    parkingPolicy: parkingInfo.policy,
    maxIncludedParkingSpots: parkingInfo.maxIncludedParkingSpots,
    ...(specBands ? { specBands } : {}),
    ...(typeof item.precoAPartirDe === 'number' ? { precoAPartirDe: item.precoAPartirDe } : {}),
    ...(precoMaximo !== undefined ? { precoMaximo } : {}),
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

export type LancamentoParkingFilter = 'todas' | 'com-vaga' | 'com-vaga-ou-opcional' | '2-ou-mais';

export type LancamentoSortBy =
  'relevancia' | 'menor-preco' | 'maior-preco' | 'maior-metragem' | 'entrega-proxima';

export interface LancamentoFilterOptions {
  readonly minPrice?: number | null;
  readonly maxPrice?: number | null;
  readonly minArea?: number | null;
  readonly parking?: LancamentoParkingFilter;
  readonly deliveryYear?: number | null;
  readonly stage?: LancamentoStageSlug | null;
  readonly amenities?: readonly LancamentoAmenitySlug[];
  readonly minSuites?: number | null;
  readonly minBathrooms?: number | null;
  readonly sortBy?: LancamentoSortBy;
}

export interface ParsedAreaRange {
  readonly minArea: number | null;
  readonly maxArea: number | null;
}

export interface ParsedParkingInfo {
  readonly policy: LancamentoParkingPolicy;
  readonly maxIncludedParkingSpots: number;
  readonly hasParking: boolean;
  readonly hasMultipleParking: boolean;
}

export interface ParsedDeliveryInfo {
  readonly deliveryYear: number | null;
  readonly deliverySortKey: number | null;
}

const PT_MONTH_NUMBERS: Readonly<Record<string, number>> = {
  jan: 1,
  janeiro: 1,
  fev: 2,
  fevereiro: 2,
  mar: 3,
  marco: 3,
  abr: 4,
  abril: 4,
  mai: 5,
  maio: 5,
  jun: 6,
  junho: 6,
  jul: 7,
  julho: 7,
  ago: 8,
  agosto: 8,
  set: 9,
  setembro: 9,
  out: 10,
  outubro: 10,
  nov: 11,
  novembro: 11,
  dez: 12,
  dezembro: 12,
};

export function parseAreaRange(metragem: string | null | undefined): ParsedAreaRange {
  if (!metragem) {
    return { minArea: null, maxArea: null };
  }
  const matches = metragem.match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length === 0) {
    return { minArea: null, maxArea: null };
  }
  const values = matches
    .map((token) => Number.parseFloat(token.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (values.length === 0) {
    return { minArea: null, maxArea: null };
  }
  return {
    minArea: Math.min(...values),
    maxArea: Math.max(...values),
  };
}

export function parseParkingInfo(vagas: string | null | undefined): ParsedParkingInfo {
  const normalized = normalizeSearchText(vagas ?? '');
  if (!normalized || /^sem\s+vagas?\b/.test(normalized) || /^0\s+vagas?\b/.test(normalized)) {
    return {
      policy: 'none',
      maxIncludedParkingSpots: 0,
      hasParking: false,
      hasMultipleParking: false,
    };
  }

  if (
    normalized.includes('sob consulta') ||
    normalized.includes('a confirmar') ||
    normalized.includes('consultar')
  ) {
    return {
      policy: 'on-request',
      maxIncludedParkingSpots: 0,
      hasParking: false,
      hasMultipleParking: false,
    };
  }

  const isOptionalParking =
    /\bopciona(?:l|is)\b/.test(normalized) ||
    /\b[1-9]\d*\s*(?:carros?|motos?|garagens?)\b/.test(normalized);
  if (isOptionalParking) {
    return {
      policy: 'optional',
      maxIncludedParkingSpots: 0,
      hasParking: false,
      hasMultipleParking: false,
    };
  }

  const hasUnitVaga =
    /\b[1-9]\d*\s*(?:(?:e|a|ou|-)\s*\d+\s*)?vagas?\b/.test(normalized) ||
    /\bcom\s+vagas?\b/.test(normalized);

  if (!hasUnitVaga) {
    return {
      policy: 'none',
      maxIncludedParkingSpots: 0,
      hasParking: false,
      hasMultipleParking: false,
    };
  }

  let maxIncludedParkingSpots = 1;
  for (const match of normalized.matchAll(/\b(\d+)\s*(?:vagas?|nas?\s+)/g)) {
    const count = Number.parseInt(match[1] ?? '', 10);
    if (Number.isFinite(count) && count > maxIncludedParkingSpots) {
      maxIncludedParkingSpots = count;
    }
  }
  for (const match of normalized.matchAll(/\b(?:e|a|ou|-)\s*(\d+)\s*vagas?\b/g)) {
    const count = Number.parseInt(match[1] ?? '', 10);
    if (Number.isFinite(count) && count > maxIncludedParkingSpots) {
      maxIncludedParkingSpots = count;
    }
  }

  return {
    policy: 'included',
    maxIncludedParkingSpots,
    hasParking: true,
    hasMultipleParking: maxIncludedParkingSpots >= 2,
  };
}

export function parseDeliveryInfo(entrega: string | null | undefined): ParsedDeliveryInfo {
  const normalized = normalizeSearchText(entrega ?? '');
  if (!normalized) {
    return { deliveryYear: null, deliverySortKey: null };
  }

  const yearMatch = /\b(20\d{2})\b/.exec(normalized);
  const yearToken = yearMatch?.[1];
  if (!yearToken) {
    return { deliveryYear: null, deliverySortKey: null };
  }

  const deliveryYear = Number.parseInt(yearToken, 10);
  if (!Number.isFinite(deliveryYear)) {
    return { deliveryYear: null, deliverySortKey: null };
  }

  let month: number | null = null;

  const words = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  for (const word of words) {
    const mapped = PT_MONTH_NUMBERS[word];
    if (mapped !== undefined) {
      month = mapped;
      break;
    }
  }

  if (month === null) {
    const numericMonthMatch = /\b(0?[1-9]|1[0-2])\s*[/.-]\s*20\d{2}\b/.exec(normalized);
    if (numericMonthMatch?.[1]) {
      month = Number.parseInt(numericMonthMatch[1], 10);
    }
  }

  if (month === null) {
    if (/\b1o?\s*semestre\b/.test(normalized)) {
      month = 6;
    } else if (/\b2o?\s*semestre\b/.test(normalized)) {
      month = 12;
    }
  }

  const resolvedMonth = month ?? 12;
  return {
    deliveryYear,
    deliverySortKey: deliveryYear * 100 + resolvedMonth,
  };
}

interface NormalizedLancamentoIndex {
  readonly bairro: string;
  readonly quartos: string;
  readonly tags: ReadonlySet<string>;
  readonly tipologiaHaystack: string;
  readonly searchable: string;
  readonly objectiveHaystack: string;
  readonly minArea: number | null;
  readonly maxArea: number | null;
  readonly specBands: readonly LaunchSpecBand[];
  readonly parkingPolicy: LancamentoParkingPolicy;
  readonly maxIncludedParkingSpots: number;
  readonly hasParking: boolean;
  readonly hasMultipleParking: boolean;
  readonly deliveryYear: number | null;
  readonly deliverySortKey: number | null;
  readonly stageSlug: LancamentoStageSlug | undefined;
  readonly amenitySlugs: ReadonlySet<LancamentoAmenitySlug>;
  readonly maxSuites: number;
  readonly maxBathrooms: number | null;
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

export function buildCanonicalTipologiaHaystack(rawText: string): string {
  const normalized = normalizeSearchText(rawText);
  const canonicalTokens: string[] = [];
  if (/\b1\s+suite\b/.test(normalized) || /\b1\s+e\s+\d+\s+quartos?\b/.test(normalized)) {
    canonicalTokens.push('1 quarto');
  }
  if (/\b2\s+suites?\b/.test(normalized)) {
    canonicalTokens.push('2 quartos');
  }
  return canonicalTokens.length > 0 ? `${normalized} ${canonicalTokens.join(' ')}` : normalized;
}

function getNormalizedLancamentoIndex(
  item: LancamentoSummary | Lancamento,
): NormalizedLancamentoIndex {
  let cached = normalizedLancamentoCache.get(item);
  if (!cached) {
    const tipologiaHaystack = buildCanonicalTipologiaHaystack(
      `${item.quartos} ${item.tipologias} ${item.resumo} ${item.tags.join(' ')}`,
    );

    const { minArea, maxArea } = parseAreaRange(item.metragem);
    const specBands = buildLaunchSpecBands(item) ?? [];
    const {
      policy: parkingPolicy,
      maxIncludedParkingSpots,
      hasParking,
      hasMultipleParking,
    } = resolveParkingInfo(item);
    const { deliveryYear, deliverySortKey } = parseDeliveryInfo(item.entrega);
    const stageSlug = isLancamentoStageSlug(item.stageSlug)
      ? item.stageSlug
      : parseStageSlug(item.badge);
    const amenitySlugs = new Set<LancamentoAmenitySlug>(extractAmenitySlugs(item));
    const maxSuites = resolveMaxSuites(item);
    const maxBathrooms = resolveMaxBathrooms(item) ?? null;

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
      minArea,
      maxArea,
      specBands,
      parkingPolicy,
      maxIncludedParkingSpots,
      hasParking,
      hasMultipleParking,
      deliveryYear,
      deliverySortKey,
      stageSlug,
      amenitySlugs,
      maxSuites,
      maxBathrooms,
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

export function sortLancamentos<T extends LancamentoSummary>(
  items: readonly T[],
  sortBy: LancamentoSortBy = 'relevancia',
  objetivoFilter: string | null | undefined = null,
): T[] {
  if (sortBy === 'relevancia') {
    return rankLancamentosByObjetivo(items, objetivoFilter);
  }

  return items
    .map((item, index) => {
      const normalized = getNormalizedLancamentoIndex(item);
      const validPrice =
        typeof item.precoAPartirDe === 'number' &&
        Number.isFinite(item.precoAPartirDe) &&
        item.precoAPartirDe > 0
          ? item.precoAPartirDe
          : null;
      return {
        item,
        index,
        price: validPrice,
        maxArea: normalized.maxArea,
        minArea: normalized.minArea,
        deliverySortKey: normalized.deliverySortKey,
      };
    })
    .sort((a, b) => {
      if (sortBy === 'menor-preco') {
        if (a.price === null && b.price === null) return a.index - b.index;
        if (a.price === null) return 1;
        if (b.price === null) return -1;
        return a.price - b.price || a.index - b.index;
      }

      if (sortBy === 'maior-preco') {
        if (a.price === null && b.price === null) return a.index - b.index;
        if (a.price === null) return 1;
        if (b.price === null) return -1;
        return b.price - a.price || a.index - b.index;
      }

      if (sortBy === 'maior-metragem') {
        if (a.maxArea === null && b.maxArea === null) return a.index - b.index;
        if (a.maxArea === null) return 1;
        if (b.maxArea === null) return -1;
        if (b.maxArea !== a.maxArea) return b.maxArea - a.maxArea;
        if (a.minArea !== null && b.minArea !== null && b.minArea !== a.minArea) {
          return b.minArea - a.minArea;
        }
        return a.index - b.index;
      }

      if (sortBy === 'entrega-proxima') {
        if (a.deliverySortKey === null && b.deliverySortKey === null) return a.index - b.index;
        if (a.deliverySortKey === null) return 1;
        if (b.deliverySortKey === null) return -1;
        return a.deliverySortKey - b.deliverySortKey || a.index - b.index;
      }

      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

export function filterLancamentos<T extends LancamentoSummary>(
  query: string,
  activeFilter: string,
  items: readonly T[],
  tipologiaFilter = 'Todas',
  objetivoFilter: string | null = null,
  bairroFilter = '',
  options?: LancamentoFilterOptions,
): T[] {
  const queryKeywords = expandRegiaoKeywords(query);
  const isAllFilter = activeFilter === 'Todos';
  const normalizedActiveFilter = isAllFilter ? '' : normalizeSearchText(activeFilter);
  const tipologiaKeywords = expandTipologiaKeywords(tipologiaFilter);
  const hasTipologiaFilter = tipologiaKeywords.length > 0;
  const bairroKeywords = expandRegiaoKeywords(bairroFilter);
  const hasBairroFilter = bairroKeywords.length > 0;

  const minPrice =
    typeof options?.minPrice === 'number' &&
    Number.isFinite(options.minPrice) &&
    options.minPrice > 0
      ? options.minPrice
      : null;
  const maxPrice =
    typeof options?.maxPrice === 'number' &&
    Number.isFinite(options.maxPrice) &&
    options.maxPrice > 0
      ? options.maxPrice
      : null;
  const minArea =
    typeof options?.minArea === 'number' && Number.isFinite(options.minArea) && options.minArea > 0
      ? options.minArea
      : null;
  const parking: LancamentoParkingFilter = options?.parking ?? 'todas';
  const deliveryYear =
    typeof options?.deliveryYear === 'number' &&
    Number.isFinite(options.deliveryYear) &&
    options.deliveryYear > 0
      ? options.deliveryYear
      : null;
  const stage = isLancamentoStageSlug(options?.stage) ? options.stage : null;
  const amenities = Array.isArray(options?.amenities)
    ? Array.from(new Set(options.amenities.filter(isLancamentoAmenitySlug)))
    : [];
  const minSuites =
    typeof options?.minSuites === 'number' &&
    Number.isFinite(options.minSuites) &&
    options.minSuites > 0
      ? Math.floor(options.minSuites)
      : null;
  const minBathrooms =
    typeof options?.minBathrooms === 'number' &&
    Number.isFinite(options.minBathrooms) &&
    options.minBathrooms > 0
      ? Math.floor(options.minBathrooms)
      : null;
  const sortBy: LancamentoSortBy = options?.sortBy ?? 'relevancia';
  const hasExtraFilters =
    minPrice !== null ||
    maxPrice !== null ||
    minArea !== null ||
    parking !== 'todas' ||
    deliveryYear !== null ||
    stage !== null ||
    amenities.length > 0 ||
    minSuites !== null ||
    minBathrooms !== null;

  if (
    isAllFilter &&
    !hasTipologiaFilter &&
    !hasBairroFilter &&
    queryKeywords.length === 0 &&
    !hasExtraFilters
  ) {
    return sortLancamentos(items, sortBy, objetivoFilter);
  }

  const filtered = items.filter((item) => {
    const index = getNormalizedLancamentoIndex(item);
    const matchesFilter =
      isAllFilter ||
      index.bairro === normalizedActiveFilter ||
      index.quartos.includes(normalizedActiveFilter) ||
      index.tags.has(normalizedActiveFilter);

    if (!matchesFilter) return false;

    if (hasBairroFilter && !bairroKeywords.some((keyword) => index.bairro === keyword)) {
      return false;
    }

    if (hasTipologiaFilter && !matchesTipologiaFilter(index.tipologiaHaystack, tipologiaKeywords)) {
      return false;
    }

    if (stage !== null && index.stageSlug !== stage) {
      return false;
    }

    if (amenities.length > 0 && !amenities.every((slug) => index.amenitySlugs.has(slug))) {
      return false;
    }

    if (minSuites !== null && index.maxSuites < minSuites) {
      return false;
    }

    if (
      minBathrooms !== null &&
      (index.maxBathrooms === null || index.maxBathrooms < minBathrooms)
    ) {
      return false;
    }

    if (
      (minPrice !== null || maxPrice !== null) &&
      minArea !== null &&
      index.specBands.length > 0
    ) {
      const buildingBasePrice =
        typeof item.precoAPartirDe === 'number' &&
        Number.isFinite(item.precoAPartirDe) &&
        item.precoAPartirDe > 0
          ? item.precoAPartirDe
          : null;
      const buildingMaxPrice = resolveLancamentoMaxPrice(item) ?? null;
      if (minPrice !== null && buildingMaxPrice !== null && buildingMaxPrice < minPrice) {
        return false;
      }
      const hasMatchingBand = index.specBands.some((band) => {
        if (band.maxArea < minArea) {
          return false;
        }
        const hasExplicitPrice =
          typeof band.minPrice === 'number' && Number.isFinite(band.minPrice) && band.minPrice > 0;
        if (hasExplicitPrice) {
          const bandPrice = band.minPrice as number;
          if (maxPrice !== null && bandPrice > maxPrice) {
            return false;
          }
          if (minPrice !== null && bandPrice < minPrice) {
            return false;
          }
          return true;
        }

        const targetArea = Math.max(band.minArea, minArea);
        const estimatedMinPrice =
          buildingBasePrice !== null
            ? estimateUnpricedBandMinPrice(
                targetArea,
                buildingBasePrice,
                buildingMaxPrice,
                index.minArea,
                index.maxArea,
              )
            : null;
        const estimatedMaxPrice =
          buildingBasePrice !== null
            ? estimateUnpricedBandMinPrice(
                band.maxArea,
                buildingBasePrice,
                buildingMaxPrice,
                index.minArea,
                index.maxArea,
              )
            : null;

        if (maxPrice !== null) {
          const satisfiesMax =
            (buildingMaxPrice !== null && buildingMaxPrice <= maxPrice) ||
            (buildingBasePrice !== null &&
              buildingBasePrice <= maxPrice &&
              estimatedMinPrice !== null &&
              estimatedMinPrice <= maxPrice);
          if (!satisfiesMax) {
            return false;
          }
        }

        if (minPrice !== null) {
          const bandCeiling =
            estimatedMaxPrice ?? estimatedMinPrice ?? buildingMaxPrice ?? buildingBasePrice;
          if (bandCeiling === null || bandCeiling < minPrice) {
            return false;
          }
        }

        return true;
      });
      if (!hasMatchingBand) {
        return false;
      }
    } else {
      const buildingBasePrice =
        typeof item.precoAPartirDe === 'number' &&
        Number.isFinite(item.precoAPartirDe) &&
        item.precoAPartirDe > 0
          ? item.precoAPartirDe
          : null;
      const buildingMaxPrice = resolveLancamentoMaxPrice(item) ?? null;

      if (maxPrice !== null) {
        if (buildingBasePrice === null || buildingBasePrice > maxPrice) {
          return false;
        }
      }

      if (minPrice !== null) {
        const effectiveMax = buildingMaxPrice ?? buildingBasePrice;
        if (effectiveMax === null || effectiveMax < minPrice) {
          return false;
        }
      }

      if (minArea !== null) {
        if (index.maxArea === null || index.maxArea < minArea) {
          return false;
        }
      }
    }

    if (parking === 'com-vaga' && index.parkingPolicy !== 'included') {
      return false;
    }

    if (parking === 'com-vaga-ou-opcional' && index.parkingPolicy === 'none') {
      return false;
    }

    if (
      parking === '2-ou-mais' &&
      (index.parkingPolicy !== 'included' || index.maxIncludedParkingSpots < 2)
    ) {
      return false;
    }

    if (deliveryYear !== null) {
      if (index.deliveryYear === null || index.deliveryYear > deliveryYear) {
        return false;
      }
    }

    if (queryKeywords.length === 0) return true;

    return queryKeywords.some((keyword) => index.searchable.includes(keyword));
  });

  return sortLancamentos(filtered, sortBy, objetivoFilter);
}
