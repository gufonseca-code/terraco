import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
  computed,
  inject,
  makeStateKey,
  signal,
  type StateKey,
} from '@angular/core';
import { FirebaseService } from './firebase.service';
import {
  type CatalogListLoadOptions,
  type CatalogLoadStatus,
  FirestoreCatalogRepository,
  type ServerCatalogReader,
} from './firestore-catalog.repository';
import {
  isFiniteNumber,
  isNonEmptyString,
  isPublishedDocument,
  isRecord,
  normalizeSlug,
  pickNonEmptyString,
  pickValidArray,
  serializeTimestamp,
} from './firestore.utils';
import {
  type DirectPlanType,
  type Lancamento,
  type LancamentoParkingFilter,
  type LancamentoParkingPolicy,
  type LancamentoSortBy,
  type LancamentoSummary,
  type LaunchDirectFlowConfig,
  type LaunchDocItem,
  type LaunchEntornoItem,
  type LaunchFaqItem,
  type LaunchFloorPlan,
  type LaunchMarketBenchmarkItem,
  type LaunchMediaItem,
  type LaunchNeighborhoodContext,
  type LaunchNeighborhoodStat,
  type LaunchPilarGroup,
  type LaunchPilarSubgroup,
  type LaunchRentalOption,
  type LaunchRentalStudy,
  type LaunchShortStayConfig,
  type LaunchSpecBand,
  type LaunchVisitCapabilities,
  QUICK_NEIGHBORHOODS,
  filterLancamentos,
  isValidGeoCoordinates,
  toLancamentoSummary,
} from './lancamentos.helpers';

export type ServerLaunchesReader = ServerCatalogReader<Lancamento>;

export const SERVER_LAUNCHES_READER = new InjectionToken<ServerLaunchesReader>(
  'terraco.server.launchesReader',
);

const LAUNCHES_COLLECTION = 'launches';

function isLancamentoParkingPolicy(value: unknown): value is LancamentoParkingPolicy {
  return value === 'included' || value === 'optional' || value === 'on-request' || value === 'none';
}

function isLaunchSpecBand(value: unknown): value is LaunchSpecBand {
  return (
    isRecord(value) &&
    isFiniteNumber(value['minArea']) &&
    value['minArea'] > 0 &&
    isFiniteNumber(value['maxArea']) &&
    value['maxArea'] >= value['minArea'] &&
    (value['minPrice'] === undefined ||
      (isFiniteNumber(value['minPrice']) && value['minPrice'] > 0))
  );
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

function isLaunchPilarId(value: unknown): value is LaunchPilarGroup['id'] {
  return (
    value === 'lazer' ||
    value === 'praticidade' ||
    value === 'seguranca' ||
    value === 'acabamentos' ||
    value === 'uso'
  );
}

function isLaunchPilarSubgroup(value: unknown): value is LaunchPilarSubgroup {
  return (
    isRecord(value) &&
    isNonEmptyString(value['titulo']) &&
    Array.isArray(value['itens']) &&
    value['itens'].every(isNonEmptyString)
  );
}

function isLaunchPilarGroup(value: unknown): value is LaunchPilarGroup {
  return (
    isRecord(value) &&
    isLaunchPilarId(value['id']) &&
    isNonEmptyString(value['label']) &&
    Array.isArray(value['itens']) &&
    value['itens'].every(isNonEmptyString) &&
    (value['subgrupos'] === undefined ||
      (Array.isArray(value['subgrupos']) && value['subgrupos'].every(isLaunchPilarSubgroup)))
  );
}

function isLaunchEntornoItem(value: unknown): value is LaunchEntornoItem {
  return (
    isRecord(value) &&
    isNonEmptyString(value['local']) &&
    isNonEmptyString(value['tempo']) &&
    (value['modo'] === undefined || value['modo'] === 'a-pe' || value['modo'] === 'carro')
  );
}

function isLaunchMarketBenchmarkItem(value: unknown): value is LaunchMarketBenchmarkItem {
  return (
    isRecord(value) &&
    isNonEmptyString(value['nome']) &&
    isNonEmptyString(value['bairro']) &&
    isNonEmptyString(value['areaReferencia']) &&
    isNonEmptyString(value['precoMetroQuadrado']) &&
    (value['detalhe'] === undefined || typeof value['detalhe'] === 'string') &&
    (value['destaque'] === undefined || typeof value['destaque'] === 'boolean')
  );
}

function isLaunchMediaItem(value: unknown): value is LaunchMediaItem {
  return (
    isRecord(value) &&
    isNonEmptyString(value['url']) &&
    typeof value['alt'] === 'string' &&
    (value['width'] === undefined || isFiniteNumber(value['width'])) &&
    (value['height'] === undefined || isFiniteNumber(value['height']))
  );
}

function isLaunchFloorPlan(value: unknown): value is LaunchFloorPlan {
  return (
    isRecord(value) &&
    isNonEmptyString(value['id']) &&
    isNonEmptyString(value['titulo']) &&
    isNonEmptyString(value['categoria']) &&
    isNonEmptyString(value['metragem']) &&
    isNonEmptyString(value['quartos']) &&
    isNonEmptyString(value['banhos']) &&
    (value['unidades'] === undefined || typeof value['unidades'] === 'string') &&
    (value['destaque'] === undefined || typeof value['destaque'] === 'string') &&
    (value['precoAPartirDe'] === undefined || isFiniteNumber(value['precoAPartirDe'])) &&
    (value['entradaExemplo'] === undefined || isFiniteNumber(value['entradaExemplo'])) &&
    (value['parcelaExemplo'] === undefined || typeof value['parcelaExemplo'] === 'string') &&
    isNonEmptyString(value['imagem']) &&
    isFiniteNumber(value['width']) &&
    isFiniteNumber(value['height']) &&
    typeof value['alt'] === 'string'
  );
}

function isLaunchDocItem(value: unknown): value is LaunchDocItem {
  return isRecord(value) && isNonEmptyString(value['titulo']) && isNonEmptyString(value['url']);
}

function isLaunchFaqItem(value: unknown): value is LaunchFaqItem {
  return (
    isRecord(value) && isNonEmptyString(value['pergunta']) && isNonEmptyString(value['resposta'])
  );
}

function isDirectPlanType(value: unknown): value is DirectPlanType {
  return value === 'equal' || value === 'hybrid';
}

function isLaunchDirectFlowConfig(value: unknown): value is LaunchDirectFlowConfig {
  if (!isRecord(value)) {
    return false;
  }

  const planosDisponiveis = value['planosDisponiveis'];
  const hasValidPlanosDisponiveis =
    planosDisponiveis === undefined ||
    (Array.isArray(planosDisponiveis) &&
      planosDisponiveis.length > 0 &&
      planosDisponiveis.every(isDirectPlanType));

  const planoPadrao = value['planoPadrao'];
  const hasValidPlanoPadrao =
    planoPadrao === undefined ||
    (isDirectPlanType(planoPadrao) &&
      (planosDisponiveis === undefined ||
        (Array.isArray(planosDisponiveis) && planosDisponiveis.includes(planoPadrao))));

  return (
    isNonEmptyString(value['modelo']) &&
    isFiniteNumber(value['valorPadrao']) &&
    isFiniteNumber(value['valorMinimo']) &&
    isFiniteNumber(value['valorMaximo']) &&
    isFiniteNumber(value['passo']) &&
    isFiniteNumber(value['sinalPercentual']) &&
    isFiniteNumber(value['sinalParcelas']) &&
    isFiniteNumberArray(value['prazosMeses']) &&
    value['prazosMeses'].length > 0 &&
    hasValidPlanosDisponiveis &&
    hasValidPlanoPadrao &&
    isFiniteNumber(value['planoHibridoMensalPercentual']) &&
    isFiniteNumber(value['planoHibridoAnualPercentual']) &&
    isFiniteNumberArray(value['planoHibridoAnuaisMeses']) &&
    isFiniteNumber(value['planoHibridoChavesPercentual']) &&
    isFiniteNumber(value['inccSimuladoAnual']) &&
    (value['tabelaValidadeAte'] === undefined || isNonEmptyString(value['tabelaValidadeAte'])) &&
    typeof value['observacao'] === 'string'
  );
}

function isLaunchRentalOption(value: unknown): value is LaunchRentalOption {
  return (
    isRecord(value) &&
    isNonEmptyString(value['configuracao']) &&
    isFiniteNumber(value['mensalBruto']) &&
    isFiniteNumber(value['anualBruto']) &&
    (value['detalhe'] === undefined || typeof value['detalhe'] === 'string')
  );
}

function isLaunchShortStayConfig(value: unknown): value is LaunchShortStayConfig {
  return (
    isRecord(value) &&
    isNonEmptyString(value['fonteMercado']) &&
    isFiniteNumber(value['anunciosAtivosBh']) &&
    isFiniteNumber(value['crescimentoOfertaAnualPct']) &&
    isFiniteNumber(value['diariaMediaBh']) &&
    isFiniteNumber(value['ocupacaoBaseBhPct']) &&
    isFiniteNumber(value['valorReferenciaPadrao']) &&
    isFiniteNumberArray(value['valoresReferenciaOpcoes']) &&
    value['valoresReferenciaOpcoes'].length > 0 &&
    isFiniteNumberArray(value['diariasOpcoes']) &&
    value['diariasOpcoes'].length > 0 &&
    isFiniteNumberArray(value['ocupacoesOpcoesPct']) &&
    value['ocupacoesOpcoesPct'].length > 0 &&
    isFiniteNumber(value['ocupacaoPadraoPct']) &&
    isFiniteNumber(value['opexPadraoPct']) &&
    isFiniteNumber(value['diasPorMes'])
  );
}

function isLaunchRentalStudy(value: unknown): value is LaunchRentalStudy {
  return (
    isRecord(value) &&
    Array.isArray(value['longaDuracao']) &&
    value['longaDuracao'].every(isLaunchRentalOption) &&
    (value['curtaDuracao'] === undefined || isLaunchShortStayConfig(value['curtaDuracao'])) &&
    typeof value['avisoConformidade'] === 'string'
  );
}

function isLaunchNeighborhoodStat(value: unknown): value is LaunchNeighborhoodStat {
  return isRecord(value) && isNonEmptyString(value['valor']) && isNonEmptyString(value['rotulo']);
}

function isLaunchNeighborhoodContext(value: unknown): value is LaunchNeighborhoodContext {
  return (
    isRecord(value) &&
    isNonEmptyString(value['titulo']) &&
    isNonEmptyString(value['fonte']) &&
    Array.isArray(value['indicadores']) &&
    value['indicadores'].every(isLaunchNeighborhoodStat) &&
    typeof value['resumoDemanda'] === 'string'
  );
}

function normalizeLaunchVisitCapabilities(value: unknown): LaunchVisitCapabilities | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const decoradoDisponivel =
    typeof value['decoradoDisponivel'] === 'boolean' ? value['decoradoDisponivel'] : undefined;
  const localPresencial = pickNonEmptyString(value['localPresencial']).trim();

  if (decoradoDisponivel === undefined && !localPresencial) {
    return undefined;
  }

  return {
    ...(decoradoDisponivel !== undefined ? { decoradoDisponivel } : {}),
    ...(localPresencial ? { localPresencial } : {}),
  };
}

export function normalizeLancamento(slug: string, raw: Record<string, unknown>): Lancamento {
  const resolvedSlug = isNonEmptyString(raw['slug']) ? raw['slug'] : slug;

  const corCapaRaw = raw['corCapa'];
  const corCapa: Lancamento['corCapa'] =
    corCapaRaw === 'moss' || corCapaRaw === 'ipe' || corCapaRaw === 'guava' ? corCapaRaw : 'moss';

  const construtora = pickNonEmptyString(raw['construtora']).trim();
  const estrutura = pickNonEmptyString(raw['estrutura']);
  const projetos = pickNonEmptyString(raw['projetos']);
  const registro = pickNonEmptyString(raw['registro']);
  const entrega = pickNonEmptyString(raw['entrega']);
  const precoMetroQuadrado = pickNonEmptyString(raw['precoMetroQuadrado']);
  const plantasObservacao = pickNonEmptyString(raw['plantasObservacao']);
  const comparativoObservacao = pickNonEmptyString(raw['comparativoObservacao']);
  const bookUrl = pickNonEmptyString(raw['bookUrl']);

  const pilares = pickValidArray(raw['pilares'], isLaunchPilarGroup);
  const entorno = pickValidArray(raw['entorno'], isLaunchEntornoItem);
  const condicoesEspeciais = pickValidArray(raw['condicoesEspeciais'], isNonEmptyString);
  const comparativoMercado = pickValidArray(raw['comparativoMercado'], isLaunchMarketBenchmarkItem);
  const avisosLegais = pickValidArray(raw['avisosLegais'], isNonEmptyString);
  const galeria = pickValidArray(raw['galeria'], isLaunchMediaItem);
  const plantas = pickValidArray(raw['plantas'], isLaunchFloorPlan);
  const faqs = pickValidArray(raw['faqs'], isLaunchFaqItem);
  const plantasUrls = pickValidArray(raw['plantasUrls'], isLaunchDocItem);

  const fluxoDireto = isLaunchDirectFlowConfig(raw['fluxoDireto']) ? raw['fluxoDireto'] : undefined;
  const potencialLocacao = isLaunchRentalStudy(raw['potencialLocacao'])
    ? raw['potencialLocacao']
    : undefined;
  const contextoBairro = isLaunchNeighborhoodContext(raw['contextoBairro'])
    ? raw['contextoBairro']
    : undefined;
  const visita = normalizeLaunchVisitCapabilities(raw['visita']);

  const precoAPartirDe = isFiniteNumber(raw['precoAPartirDe']) ? raw['precoAPartirDe'] : undefined;
  const precoMaximo =
    isFiniteNumber(raw['precoMaximo']) && raw['precoMaximo'] > 0 ? raw['precoMaximo'] : undefined;
  const entradaMinima = isFiniteNumber(raw['entradaMinima']) ? raw['entradaMinima'] : undefined;
  const parkingPolicy = isLancamentoParkingPolicy(raw['parkingPolicy'])
    ? raw['parkingPolicy']
    : undefined;
  const maxIncludedParkingSpots =
    isFiniteNumber(raw['maxIncludedParkingSpots']) && raw['maxIncludedParkingSpots'] >= 0
      ? Math.floor(raw['maxIncludedParkingSpots'])
      : undefined;
  const specBands = pickValidArray(raw['specBands'], isLaunchSpecBand);
  const geo = isValidGeoCoordinates(raw['geo'])
    ? { lat: raw['geo'].lat, lng: raw['geo'].lng }
    : undefined;
  const ogImage = pickNonEmptyString(raw['ogImage']);
  const ogImageWidth = isFiniteNumber(raw['ogImageWidth']) ? raw['ogImageWidth'] : undefined;
  const ogImageHeight = isFiniteNumber(raw['ogImageHeight']) ? raw['ogImageHeight'] : undefined;

  return {
    slug: resolvedSlug,
    nome: pickNonEmptyString(raw['nome']),
    ...(construtora ? { construtora } : {}),
    tagline: pickNonEmptyString(raw['tagline']),
    bairro: pickNonEmptyString(raw['bairro']),
    cidade: pickNonEmptyString(raw['cidade']),
    ...(geo ? { geo } : {}),
    uf: pickNonEmptyString(raw['uf']),
    endereco: pickNonEmptyString(raw['endereco']),
    ...(estrutura ? { estrutura } : {}),
    ...(projetos ? { projetos } : {}),
    ...(registro ? { registro } : {}),
    badge: pickNonEmptyString(raw['badge']) || 'Lançamento',
    tags: pickValidArray(raw['tags'], isNonEmptyString),
    quartos: pickNonEmptyString(raw['quartos']),
    metragem: pickNonEmptyString(raw['metragem']),
    tipologias: pickNonEmptyString(raw['tipologias']),
    vagas: pickNonEmptyString(raw['vagas']),
    ...(parkingPolicy ? { parkingPolicy } : {}),
    ...(maxIncludedParkingSpots !== undefined ? { maxIncludedParkingSpots } : {}),
    ...(specBands.length > 0 ? { specBands } : {}),
    ...(precoAPartirDe !== undefined ? { precoAPartirDe } : {}),
    ...(precoMaximo !== undefined ? { precoMaximo } : {}),
    ...(entradaMinima !== undefined ? { entradaMinima } : {}),
    ...(precoMetroQuadrado ? { precoMetroQuadrado } : {}),
    ...(entrega ? { entrega } : {}),
    resumo: pickNonEmptyString(raw['resumo']),
    corCapa,
    imagem: pickNonEmptyString(raw['imagem']),
    imagemWidth: isFiniteNumber(raw['imagemWidth']) ? raw['imagemWidth'] : 1024,
    imagemHeight: isFiniteNumber(raw['imagemHeight']) ? raw['imagemHeight'] : 614,
    imagemAlt: pickNonEmptyString(raw['imagemAlt']),
    ...(ogImage ? { ogImage } : {}),
    ...(ogImageWidth !== undefined ? { ogImageWidth } : {}),
    ...(ogImageHeight !== undefined ? { ogImageHeight } : {}),
    diferenciais: pickValidArray(raw['diferenciais'], isNonEmptyString),
    ...(pilares.length > 0 ? { pilares } : {}),
    ...(entorno.length > 0 ? { entorno } : {}),
    ...(condicoesEspeciais.length > 0 ? { condicoesEspeciais } : {}),
    ...(plantasObservacao ? { plantasObservacao } : {}),
    ...(fluxoDireto ? { fluxoDireto } : {}),
    ...(potencialLocacao ? { potencialLocacao } : {}),
    ...(comparativoMercado.length > 0 ? { comparativoMercado } : {}),
    ...(comparativoObservacao ? { comparativoObservacao } : {}),
    ...(contextoBairro ? { contextoBairro } : {}),
    ...(avisosLegais.length > 0 ? { avisosLegais } : {}),
    whatsappMensagem: pickNonEmptyString(raw['whatsappMensagem']),
    ...(galeria.length > 0 ? { galeria } : {}),
    ...(plantas.length > 0 ? { plantas } : {}),
    ...(faqs.length > 0 ? { faqs } : {}),
    ...(bookUrl ? { bookUrl } : {}),
    ...(plantasUrls.length > 0 ? { plantasUrls } : {}),
    ...(visita ? { visita } : {}),
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(isFiniteNumber(raw['order']) ? { order: raw['order'] } : {}),
    ...(raw['updatedAt'] !== undefined ? { updatedAt: serializeTimestamp(raw['updatedAt']) } : {}),
  };
}

function stripUnusedLaunchTransferFields(item: Lancamento): Lancamento {
  const detail = { ...item } as Partial<Lancamento>;
  delete detail.specBands;
  delete detail.parkingPolicy;
  delete detail.maxIncludedParkingSpots;
  delete detail.published;
  delete detail.order;
  delete detail.updatedAt;
  delete detail.ogImage;
  delete detail.ogImageWidth;
  delete detail.ogImageHeight;
  delete detail.searchTokens;
  delete detail.precoMaximo;
  delete detail.corCapa;
  delete detail.whatsappMensagem;
  delete detail.tags;
  return detail as Lancamento;
}

function mergeLaunchStaticOgDefaults(remote: Lancamento, fallback: Lancamento): Lancamento {
  const ogImage = remote.ogImage?.trim() || fallback.ogImage?.trim();
  const ogImageWidth =
    isFiniteNumber(remote.ogImageWidth) && remote.ogImageWidth > 0
      ? remote.ogImageWidth
      : fallback.ogImageWidth;
  const ogImageHeight =
    isFiniteNumber(remote.ogImageHeight) && remote.ogImageHeight > 0
      ? remote.ogImageHeight
      : fallback.ogImageHeight;

  if (
    ogImage === remote.ogImage &&
    ogImageWidth === remote.ogImageWidth &&
    ogImageHeight === remote.ogImageHeight
  ) {
    return remote;
  }

  return {
    ...remote,
    ...(ogImage ? { ogImage } : {}),
    ...(ogImageWidth !== undefined ? { ogImageWidth } : {}),
    ...(ogImageHeight !== undefined ? { ogImageHeight } : {}),
  };
}

function mergeStaticLaunchDefaults(item: Lancamento, staticFallback: Lancamento): Lancamento {
  const hasFaqs = Array.isArray(item.faqs) && item.faqs.length > 0;
  if (hasFaqs || !staticFallback.faqs?.length) {
    return item;
  }
  return {
    ...item,
    faqs: staticFallback.faqs,
  };
}

@Injectable({ providedIn: 'root' })
export class LancamentosService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly scopedRelatedLaunchesCache = new Map<string, readonly LancamentoSummary[]>();
  private readonly scopedRelatedVersion = signal<number>(0);

  // On browser navigation, serve lazy-loaded static launches immediately without
  // triggering a Firestore/App Check/reCAPTCHA load. Unknown slugs still fall
  // back to Firestore; live edits are picked up on SSR/prerendered loads.
  private readonly repository = new FirestoreCatalogRepository<Lancamento, LancamentoSummary>({
    collection: LAUNCHES_COLLECTION,
    platformId: this.platformId,
    transferState: this.transferState,
    firebase: inject(FirebaseService),
    serverReader: inject(SERVER_LAUNCHES_READER, { optional: true }),
    normalize: normalizeLancamento,
    toSummary: toLancamentoSummary,
    projectTransferDetail: stripUnusedLaunchTransferFields,
    mergeStaticFallback: mergeLaunchStaticOgDefaults,
    mergeStaticDefaults: mergeStaticLaunchDefaults,
    loadStaticFallback: () =>
      import('./lancamentos.data').then((module) =>
        module.LANCAMENTOS.filter((l) => isPublishedDocument(l)),
      ),
    browserReadPolicy: 'static-first',
  });

  readonly lancamentos = this.repository.items;
  readonly isLoadingList = this.repository.isLoadingList;
  readonly isLoadingDetail = this.repository.isLoadingDetail;
  readonly listError = this.repository.listError;
  readonly searchQuery = signal<string>('');
  readonly bairroFilter = signal<string>('');
  readonly activeFilter = signal<string>('Todos');
  readonly tipologiaFilter = signal<string>('Todas');
  readonly objetivoFilter = signal<string | null>(null);
  readonly maxPriceFilter = signal<number | null>(null);
  readonly minAreaFilter = signal<number | null>(null);
  readonly parkingFilter = signal<LancamentoParkingFilter>('todas');
  readonly deliveryYearFilter = signal<number | null>(null);
  readonly sortBy = signal<LancamentoSortBy>('relevancia');

  readonly quickNeighborhoods = computed<string[]>(() => {
    const items = this.lancamentos();
    if (items.length === 0) {
      return QUICK_NEIGHBORHOODS;
    }
    return Array.from(new Set(items.map((item) => item.bairro.trim()).filter(Boolean)));
  });

  readonly hasActiveFilters = computed<boolean>(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.bairroFilter().trim().length > 0 ||
      this.activeFilter() !== 'Todos' ||
      this.tipologiaFilter() !== 'Todas' ||
      this.objetivoFilter() !== null ||
      this.maxPriceFilter() !== null ||
      this.minAreaFilter() !== null ||
      this.parkingFilter() !== 'todas' ||
      this.deliveryYearFilter() !== null ||
      this.sortBy() !== 'relevancia',
  );

  readonly filteredLancamentos = computed<LancamentoSummary[]>(() =>
    filterLancamentos(
      this.searchQuery(),
      this.activeFilter(),
      this.lancamentos(),
      this.tipologiaFilter(),
      this.objetivoFilter(),
      this.bairroFilter(),
      {
        maxPrice: this.maxPriceFilter(),
        minArea: this.minAreaFilter(),
        parking: this.parkingFilter(),
        deliveryYear: this.deliveryYearFilter(),
        sortBy: this.sortBy(),
      },
    ),
  );

  /**
   * Loads published launches from Cloud Firestore on SSR/prerendering and from
   * TransferState or lazy static fallback on browser hydration/SPA navigation.
   */
  loadLancamentos(options?: CatalogListLoadOptions): Promise<LancamentoSummary[]> {
    return this.repository.loadList(options);
  }

  private relatedLaunchesStateKey(slug: string): StateKey<readonly LancamentoSummary[]> {
    return makeStateKey<readonly LancamentoSummary[]>(`terraco:route:launch-related:${slug}`);
  }

  setScopedRelatedLaunches(slug: string, items: readonly LancamentoSummary[]): void {
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return;
    }
    this.scopedRelatedLaunchesCache.set(resolved, items);
    this.scopedRelatedVersion.update((v) => v + 1);
    if (isPlatformServer(this.platformId)) {
      this.transferState.set(this.relatedLaunchesStateKey(resolved), items);
    }
  }

  getScopedRelatedLaunches(slug: string): readonly LancamentoSummary[] | undefined {
    this.scopedRelatedVersion();
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return undefined;
    }
    if (this.scopedRelatedLaunchesCache.has(resolved)) {
      return this.scopedRelatedLaunchesCache.get(resolved);
    }
    if (isPlatformBrowser(this.platformId)) {
      const key = this.relatedLaunchesStateKey(resolved);
      if (this.transferState.hasKey(key)) {
        const transferred = this.transferState.get(key, []);
        this.transferState.remove(key);
        this.scopedRelatedLaunchesCache.set(resolved, transferred);
        return transferred;
      }
    }
    return undefined;
  }

  /**
   * Loads a single launch by slug, resolving from in-memory cache, SSR
   * TransferState, or the lazy static chunk on the browser before falling back
   * to Firestore for unknown dynamic slugs.
   */
  loadBySlug(slug: string): Promise<Lancamento | undefined> {
    return this.repository.loadBySlug(slug);
  }

  /**
   * Loads multiple launches by slug, resolving cached and bundled static
   * launches in one pass and batching unknown dynamic slugs into Firestore `in`
   * queries (up to 30 slugs per chunk).
   */
  loadBySlugs(slugs: readonly string[]): Promise<Lancamento[]> {
    return this.repository.loadBySlugs(slugs);
  }

  setSearchQuery(q: string): void {
    this.searchQuery.set(q);
  }

  setBairroFilter(bairro: string): void {
    const trimmed = bairro.trim();
    this.bairroFilter.set(trimmed && trimmed.toLowerCase() !== 'todos' ? trimmed : '');
  }

  setActiveFilter(filter: string): void {
    const normalized = filter.trim();
    this.activeFilter.set(normalized.length > 0 ? normalized : 'Todos');
  }

  setTipologiaFilter(tipologia: string): void {
    this.tipologiaFilter.set(tipologia || 'Todas');
  }

  setObjetivoFilter(objetivo: string | null): void {
    const trimmed = objetivo?.trim() ?? '';
    this.objetivoFilter.set(trimmed.length > 0 ? trimmed : null);
  }

  setMaxPriceFilter(maxPrice: number | null): void {
    this.maxPriceFilter.set(
      typeof maxPrice === 'number' && Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : null,
    );
  }

  setMinAreaFilter(minArea: number | null): void {
    this.minAreaFilter.set(
      typeof minArea === 'number' && Number.isFinite(minArea) && minArea > 0 ? minArea : null,
    );
  }

  setParkingFilter(parking: LancamentoParkingFilter): void {
    this.parkingFilter.set(parking || 'todas');
  }

  setDeliveryYearFilter(year: number | null): void {
    this.deliveryYearFilter.set(
      typeof year === 'number' && Number.isFinite(year) && year > 0 ? year : null,
    );
  }

  setSortBy(sortBy: LancamentoSortBy): void {
    this.sortBy.set(sortBy || 'relevancia');
  }

  getBySlug(slug: string): Lancamento | undefined {
    return this.repository.getBySlug(slug);
  }

  getDetailStatus(slug: string): CatalogLoadStatus {
    return this.repository.getDetailStatus(slug);
  }

  retryBySlug(slug: string): Promise<Lancamento | undefined> {
    return this.repository.retryBySlug(slug);
  }

  retryList(): Promise<LancamentoSummary[]> {
    return this.repository.retryList();
  }
}
