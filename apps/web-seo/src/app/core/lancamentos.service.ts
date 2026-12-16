import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
  computed,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { FirestoreCatalogStore } from './firestore-catalog.store';
import { pickNonEmptyArray, pickNonEmptyString, serializeTimestamp } from './firestore.utils';
import { FirebaseService } from './firebase.service';
import {
  type Lancamento,
  type LancamentoListSummary,
  type LaunchDirectFlowConfig,
  type LaunchDocItem,
  type LaunchEntornoItem,
  type LaunchFloorPlan,
  type LaunchMarketBenchmarkItem,
  type LaunchMediaItem,
  type LaunchNeighborhoodContext,
  type LaunchPilarGroup,
  type LaunchRentalStudy,
  type LaunchSortOrder,
  type PriceTierFilter,
  LANCAMENTOS,
  QUICK_NEIGHBORHOODS,
  filterLancamentos,
  normalizeLaunchSortOrder,
  normalizeObjetivoFilter,
  normalizePriceTierFilter,
  toLancamentoListSummary,
} from './lancamentos.data';

export interface ServerLaunchesReader {
  loadList(): Promise<Lancamento[]>;
  loadBySlug(slug: string): Promise<Lancamento | undefined>;
}

export const SERVER_LAUNCHES_READER = new InjectionToken<ServerLaunchesReader>(
  'terraco.server.launchesReader',
);

const LAUNCHES_COLLECTION = 'launches';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<LancamentoListSummary[]>(
  'terraco:firestore:launches:list',
);
const LAUNCHES_DETAIL_STATE_KEY_PREFIX = 'terraco:firestore:launches:detail:';

export function normalizeLancamento(slug: string, raw: Record<string, unknown>): Lancamento {
  const resolvedSlug = typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug;

  const corCapaRaw = raw['corCapa'];
  const corCapa: Lancamento['corCapa'] =
    corCapaRaw === 'moss' || corCapaRaw === 'ipe' || corCapaRaw === 'guava' ? corCapaRaw : 'moss';

  const construtora = pickNonEmptyString(raw['construtora']).trim();
  const estrutura = pickNonEmptyString(raw['estrutura']);
  const projetos = pickNonEmptyString(raw['projetos']);
  const registro = pickNonEmptyString(raw['registro']);
  const secondaryBadge =
    pickNonEmptyString(raw['secondaryBadge']) ||
    (resolvedSlug === 'brumadinho-165' ? 'Investidores' : '');
  const entrega = pickNonEmptyString(raw['entrega']);
  const precoMetroQuadrado = pickNonEmptyString(raw['precoMetroQuadrado']);
  const precoObservacao = pickNonEmptyString(raw['precoObservacao']);
  const plantasObservacao = pickNonEmptyString(raw['plantasObservacao']);
  const comparativoObservacao = pickNonEmptyString(raw['comparativoObservacao']);
  const bookUrl = pickNonEmptyString(raw['bookUrl']);

  const pilares = pickNonEmptyArray<LaunchPilarGroup>(raw['pilares']);
  const entorno = pickNonEmptyArray<LaunchEntornoItem>(raw['entorno']);
  const condicoesEspeciais = pickNonEmptyArray<string>(raw['condicoesEspeciais']);
  const comparativoMercado = pickNonEmptyArray<LaunchMarketBenchmarkItem>(
    raw['comparativoMercado'],
  );
  const avisosLegais = pickNonEmptyArray<string>(raw['avisosLegais']).map(String);
  const galeria = pickNonEmptyArray<LaunchMediaItem>(raw['galeria']);
  const plantas = pickNonEmptyArray<LaunchFloorPlan>(raw['plantas']);
  const plantasUrls = pickNonEmptyArray<LaunchDocItem>(raw['plantasUrls']);

  const fluxoDiretoRaw =
    raw['fluxoDireto'] && typeof raw['fluxoDireto'] === 'object'
      ? (raw['fluxoDireto'] as Record<string, unknown>)
      : undefined;
  const fluxoDireto = fluxoDiretoRaw
    ? ({
        ...(fluxoDiretoRaw as unknown as LaunchDirectFlowConfig),
        ...(typeof fluxoDiretoRaw['tabelaReferencia'] === 'string' &&
        fluxoDiretoRaw['tabelaReferencia'].trim()
          ? { tabelaReferencia: fluxoDiretoRaw['tabelaReferencia'].trim() }
          : {}),
        ...(typeof fluxoDiretoRaw['tabelaValidaAte'] === 'string' &&
        fluxoDiretoRaw['tabelaValidaAte'].trim()
          ? { tabelaValidaAte: fluxoDiretoRaw['tabelaValidaAte'].trim() }
          : {}),
      } satisfies LaunchDirectFlowConfig)
    : undefined;
  const potencialLocacao =
    raw['potencialLocacao'] && typeof raw['potencialLocacao'] === 'object'
      ? (raw['potencialLocacao'] as LaunchRentalStudy)
      : undefined;
  const contextoBairro =
    raw['contextoBairro'] && typeof raw['contextoBairro'] === 'object'
      ? (raw['contextoBairro'] as LaunchNeighborhoodContext)
      : undefined;

  const precoAPartirDe =
    typeof raw['precoAPartirDe'] === 'number' ? raw['precoAPartirDe'] : undefined;
  const entradaMinima = typeof raw['entradaMinima'] === 'number' ? raw['entradaMinima'] : undefined;

  return {
    slug: resolvedSlug,
    nome: pickNonEmptyString(raw['nome']),
    ...(construtora ? { construtora } : {}),
    tagline: pickNonEmptyString(raw['tagline']),
    bairro: pickNonEmptyString(raw['bairro']),
    cidade: pickNonEmptyString(raw['cidade']),
    uf: pickNonEmptyString(raw['uf']),
    endereco: pickNonEmptyString(raw['endereco']),
    ...(estrutura ? { estrutura } : {}),
    ...(projetos ? { projetos } : {}),
    ...(registro ? { registro } : {}),
    badge: pickNonEmptyString(raw['badge']) || 'Lançamento',
    ...(secondaryBadge ? { secondaryBadge } : {}),
    tags: pickNonEmptyArray<string>(raw['tags']).map(String),
    quartos: pickNonEmptyString(raw['quartos']),
    metragem: pickNonEmptyString(raw['metragem']),
    tipologias: pickNonEmptyString(raw['tipologias']),
    vagas: pickNonEmptyString(raw['vagas']),
    ...(typeof precoAPartirDe === 'number' ? { precoAPartirDe } : {}),
    ...(typeof entradaMinima === 'number' ? { entradaMinima } : {}),
    ...(precoMetroQuadrado ? { precoMetroQuadrado } : {}),
    ...(precoObservacao ? { precoObservacao } : {}),
    ...(entrega ? { entrega } : {}),
    resumo: pickNonEmptyString(raw['resumo']),
    corCapa,
    imagem: pickNonEmptyString(raw['imagem']),
    imagemWidth: typeof raw['imagemWidth'] === 'number' ? raw['imagemWidth'] : 1024,
    imagemHeight: typeof raw['imagemHeight'] === 'number' ? raw['imagemHeight'] : 614,
    imagemAlt: pickNonEmptyString(raw['imagemAlt']),
    diferenciais: pickNonEmptyArray<string>(raw['diferenciais']).map(String),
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
    ...(bookUrl ? { bookUrl } : {}),
    ...(plantasUrls.length > 0 ? { plantasUrls } : {}),
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
    ...(raw['updatedAt'] !== undefined ? { updatedAt: serializeTimestamp(raw['updatedAt']) } : {}),
  };
}

@Injectable({ providedIn: 'root' })
export class LancamentosService {
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);

  private readonly store = new FirestoreCatalogStore<Lancamento, LancamentoListSummary>({
    platformId: inject(PLATFORM_ID),
    transferState: inject(TransferState),
    firebase: inject(FirebaseService),
    serverReader: inject(SERVER_LAUNCHES_READER, { optional: true }),
    collectionName: LAUNCHES_COLLECTION,
    listStateKey: LAUNCHES_LIST_STATE_KEY,
    detailStateKeyPrefix: LAUNCHES_DETAIL_STATE_KEY_PREFIX,
    initialData: LANCAMENTOS,
    normalizeDoc: normalizeLancamento,
    toSummary: toLancamentoListSummary,
    isLoadingList: this.isLoadingList,
    isLoadingDetail: this.isLoadingDetail,
  });

  readonly lancamentos = this.store.items;
  readonly searchQuery = signal<string>('');
  readonly bairroFilter = signal<string>('Todos');
  readonly activeFilter = signal<string>('Todos');
  readonly tipologiaFilter = signal<string>('Todas');
  readonly objetivoFilter = signal<string | null>(null);
  readonly priceRangeFilter = signal<PriceTierFilter>('all');
  readonly sortOrder = signal<LaunchSortOrder>('relevancia');

  readonly quickNeighborhoods = computed<string[]>(() => {
    const items = this.lancamentos();
    if (items.length === 0) {
      return QUICK_NEIGHBORHOODS;
    }
    return Array.from(new Set(items.map((item) => item.bairro.trim()).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, 'pt-BR'),
    );
  });

  readonly filteredLancamentos = computed(() =>
    filterLancamentos(
      this.searchQuery(),
      this.activeFilter(),
      this.lancamentos(),
      this.tipologiaFilter(),
      this.objetivoFilter(),
      this.bairroFilter(),
      this.priceRangeFilter(),
      this.sortOrder(),
    ),
  );

  /**
   * Loads published launches with zero Firestore reads in the browser:
   * checks in-memory cache and SSR TransferState first, then commits bundled
   * static catalog data. On SSR (`isPlatformServer`), reads live Cloud Firestore
   * and populates TransferState for initial page hydration.
   */
  loadLancamentos(): Promise<LancamentoListSummary[]> {
    return this.store.loadList();
  }

  /**
   * Loads full published launch records (including `updatedAt` and `published`)
   * for server-side sitemap generation without mutating list `TransferState`.
   */
  loadFullLancamentos(): Promise<Lancamento[]> {
    return this.store.loadFullList();
  }

  /**
   * Loads a single launch by slug, checking in-memory cache, SSR TransferState,
   * and bundled static catalog data in the browser before falling back to
   * Cloud Firestore (`getDoc`, 1 read max) for unknown/unbundled slugs.
   */
  loadBySlug(slug: string): Promise<Lancamento | undefined> {
    return this.store.loadBySlug(slug);
  }

  setSearchQuery(q: string): void {
    this.searchQuery.set(q);
  }

  setBairroFilter(bairro: string): void {
    const normalized = bairro.trim();
    this.bairroFilter.set(normalized.length > 0 ? normalized : 'Todos');
  }

  setActiveFilter(filter: string): void {
    const normalized = filter.trim();
    this.activeFilter.set(normalized.length > 0 ? normalized : 'Todos');
  }

  setTipologiaFilter(tipologia: string): void {
    this.tipologiaFilter.set(tipologia || 'Todas');
  }

  setObjetivoFilter(objetivo: string | null): void {
    this.objetivoFilter.set(normalizeObjetivoFilter(objetivo));
  }

  setPriceRangeFilter(priceTier: string | null | undefined): void {
    this.priceRangeFilter.set(normalizePriceTierFilter(priceTier));
  }

  setSortOrder(order: string | null | undefined): void {
    this.sortOrder.set(normalizeLaunchSortOrder(order));
  }

  getBySlug(slug: string): Lancamento | undefined {
    return this.store.getBySlug(slug);
  }
}
