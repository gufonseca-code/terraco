import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CatalogStore, type ServerCatalogReader } from './catalog-store';
import { pickNonEmptyArray, pickNonEmptyString, serializeTimestamp } from './firestore.utils';
import { FirebaseService } from './firebase.service';
import {
  type Lancamento,
  type LancamentoSummary,
  type LaunchDirectFlowConfig,
  type LaunchDocItem,
  type LaunchEntornoItem,
  type LaunchFloorPlan,
  type LaunchMarketBenchmarkItem,
  type LaunchMediaItem,
  type LaunchNeighborhoodContext,
  type LaunchPilarGroup,
  type LaunchRentalStudy,
  QUICK_NEIGHBORHOODS,
  filterLancamentos,
  toLancamentoSummary,
} from './lancamentos.helpers';

export type ServerLaunchesReader = ServerCatalogReader<Lancamento>;

export const SERVER_LAUNCHES_READER = new InjectionToken<ServerLaunchesReader>(
  'terraco.server.launchesReader',
);

const LAUNCHES_COLLECTION = 'launches';

export function normalizeLancamento(slug: string, raw: Record<string, unknown>): Lancamento {
  const resolvedSlug = typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug;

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

  const fluxoDireto =
    raw['fluxoDireto'] && typeof raw['fluxoDireto'] === 'object'
      ? (raw['fluxoDireto'] as LaunchDirectFlowConfig)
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
  const ogImage = pickNonEmptyString(raw['ogImage']);
  const ogImageWidth = typeof raw['ogImageWidth'] === 'number' ? raw['ogImageWidth'] : undefined;
  const ogImageHeight = typeof raw['ogImageHeight'] === 'number' ? raw['ogImageHeight'] : undefined;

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
    tags: pickNonEmptyArray<string>(raw['tags']).map(String),
    quartos: pickNonEmptyString(raw['quartos']),
    metragem: pickNonEmptyString(raw['metragem']),
    tipologias: pickNonEmptyString(raw['tipologias']),
    vagas: pickNonEmptyString(raw['vagas']),
    ...(typeof precoAPartirDe === 'number' ? { precoAPartirDe } : {}),
    ...(typeof entradaMinima === 'number' ? { entradaMinima } : {}),
    ...(precoMetroQuadrado ? { precoMetroQuadrado } : {}),
    ...(entrega ? { entrega } : {}),
    resumo: pickNonEmptyString(raw['resumo']),
    corCapa,
    imagem: pickNonEmptyString(raw['imagem']),
    imagemWidth: typeof raw['imagemWidth'] === 'number' ? raw['imagemWidth'] : 1024,
    imagemHeight: typeof raw['imagemHeight'] === 'number' ? raw['imagemHeight'] : 614,
    imagemAlt: pickNonEmptyString(raw['imagemAlt']),
    ...(ogImage ? { ogImage } : {}),
    ...(typeof ogImageWidth === 'number' ? { ogImageWidth } : {}),
    ...(typeof ogImageHeight === 'number' ? { ogImageHeight } : {}),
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
  private readonly store = new CatalogStore<Lancamento, LancamentoSummary>({
    collection: LAUNCHES_COLLECTION,
    platformId: inject(PLATFORM_ID),
    transferState: inject(TransferState),
    firebase: inject(FirebaseService),
    serverReader: inject(SERVER_LAUNCHES_READER, { optional: true }),
    normalize: normalizeLancamento,
    toSummary: toLancamentoSummary,
    loadStaticFallback: () =>
      import('./lancamentos.data').then((module) =>
        module.LANCAMENTOS.filter((l) => l.published !== false),
      ),
    browserStrategy: 'firestore-first',
  });

  readonly lancamentos = this.store.items;
  readonly isLoadingList = this.store.isLoadingList;
  readonly isLoadingDetail = this.store.isLoadingDetail;
  readonly searchQuery = signal<string>('');
  readonly activeFilter = signal<string>('Todos');
  readonly tipologiaFilter = signal<string>('Todas');
  readonly objetivoFilter = signal<string | null>(null);

  readonly quickNeighborhoods = computed<string[]>(() => {
    const items = this.lancamentos();
    if (items.length === 0) {
      return QUICK_NEIGHBORHOODS;
    }
    return Array.from(new Set(items.map((item) => item.bairro.trim()).filter(Boolean)));
  });

  readonly filteredLancamentos = computed<LancamentoSummary[]>(() =>
    filterLancamentos(
      this.searchQuery(),
      this.activeFilter(),
      this.lancamentos(),
      this.tipologiaFilter(),
      this.objetivoFilter(),
    ),
  );

  /**
   * Loads published launches from Cloud Firestore using a single `getDocs` call
   * (no `onSnapshot` listeners) with Angular TransferState + in-memory cache
   * to guarantee 0 duplicate reads on browser hydration.
   */
  loadLancamentos(): Promise<LancamentoSummary[]> {
    return this.store.loadList();
  }

  /**
   * Loads a single launch by slug using `getDoc` (1 document read max, no
   * `onSnapshot`), checking in-memory cache and SSR TransferState first so
   * browser hydration performs 0 Firestore reads.
   */
  loadBySlug(slug: string): Promise<Lancamento | undefined> {
    return this.store.loadBySlug(slug);
  }

  setSearchQuery(q: string): void {
    this.searchQuery.set(q);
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

  getBySlug(slug: string): Lancamento | undefined {
    return this.store.getBySlug(slug);
  }
}
