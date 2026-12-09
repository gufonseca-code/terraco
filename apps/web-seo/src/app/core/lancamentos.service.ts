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
} from '@angular/core';
import {
  FIRESTORE_READ_TIMEOUT_MS,
  isValidSlug,
  pickNonEmptyArray,
  pickNonEmptyString,
  serializeTimestamp,
  withTimeout,
} from './firestore.utils';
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

export interface ServerLaunchesReader {
  loadList(): Promise<Lancamento[]>;
  loadBySlug(slug: string): Promise<Lancamento | undefined>;
}

export const SERVER_LAUNCHES_READER = new InjectionToken<ServerLaunchesReader>(
  'terraco.server.launchesReader',
);

const LAUNCHES_COLLECTION = 'launches';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<LancamentoSummary[]>(
  'terraco:firestore:launches:list',
);

function launchDetailStateKey(slug: string) {
  return makeStateKey<Lancamento | null>(`terraco:firestore:launches:detail:${slug}`);
}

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
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly firebase = inject(FirebaseService);
  private readonly serverReader = inject(SERVER_LAUNCHES_READER, {
    optional: true,
  });

  readonly lancamentos = signal<LancamentoSummary[]>([]);
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);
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

  private listLoaded = false;
  private listInFlight: Promise<LancamentoSummary[]> | null = null;
  private staticFallbackPromise: Promise<Lancamento[]> | null = null;
  private readonly detailCache = new Map<string, Lancamento | null>();
  private readonly detailVersion = signal<number>(0);
  private readonly detailInFlight = new Map<string, Promise<Lancamento | undefined>>();

  constructor() {
    // Hydrate immediately from SSR TransferState on browser with 0 Firestore reads.
    // Summary items stay decoupled from detailCache so loadBySlug always resolves full details.
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(LAUNCHES_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(LAUNCHES_LIST_STATE_KEY, []);
      this.transferState.remove(LAUNCHES_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.lancamentos.set(transferred);
        this.listLoaded = true;
      }
    }
  }

  /**
   * Loads published launches from Cloud Firestore using a single `getDocs` call
   * (no `onSnapshot` listeners) with Angular TransferState + in-memory cache
   * to guarantee 0 duplicate reads on browser hydration.
   */
  async loadLancamentos(): Promise<LancamentoSummary[]> {
    if (this.listLoaded) {
      return this.lancamentos();
    }

    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(LAUNCHES_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(LAUNCHES_LIST_STATE_KEY, []);
      this.transferState.remove(LAUNCHES_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.lancamentos.set(transferred);
        this.listLoaded = true;
        return this.lancamentos();
      }
    }

    if (this.listInFlight) {
      return this.listInFlight;
    }

    const request = this.fetchLancamentosFromFirestore().finally(() => {
      this.listInFlight = null;
    });
    this.listInFlight = request;
    return request;
  }

  /**
   * Loads a single launch by slug using `getDoc` (1 document read max, no
   * `onSnapshot`), checking in-memory cache and SSR TransferState first so
   * browser hydration performs 0 Firestore reads.
   */
  async loadBySlug(slug: string): Promise<Lancamento | undefined> {
    if (!isValidSlug(slug)) {
      return undefined;
    }

    if (this.detailCache.has(slug)) {
      return this.detailCache.get(slug) ?? undefined;
    }

    const stateKey = launchDetailStateKey(slug);
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(stateKey)) {
      const transferred = this.transferState.get(stateKey, null);
      this.transferState.remove(stateKey);
      this.detailCache.set(slug, transferred);
      this.detailVersion.update((v) => v + 1);
      if (transferred) {
        this.upsertIntoSignal(toLancamentoSummary(transferred));
      }
      return transferred ?? undefined;
    }

    const existingInFlight = this.detailInFlight.get(slug);
    if (existingInFlight) {
      return existingInFlight;
    }

    const request = this.fetchLaunchBySlugFromFirestore(slug).finally(() => {
      this.detailInFlight.delete(slug);
    });
    this.detailInFlight.set(slug, request);
    return request;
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
    this.detailVersion();
    if (!isValidSlug(slug)) {
      return undefined;
    }
    return this.detailCache.get(slug) ?? undefined;
  }

  private loadStaticFallback(): Promise<Lancamento[]> {
    if (!this.staticFallbackPromise) {
      this.staticFallbackPromise = import('./lancamentos.data').then((module) =>
        module.LANCAMENTOS.filter((l) => l.published !== false),
      );
    }
    return this.staticFallbackPromise;
  }

  private sortByOrder<T extends { order?: number }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }

  private async fetchLancamentosFromFirestore(): Promise<LancamentoSummary[]> {
    if (isPlatformServer(this.platformId) && this.serverReader) {
      this.isLoadingList.set(true);
      try {
        const items = await withTimeout(this.serverReader.loadList(), FIRESTORE_READ_TIMEOUT_MS);
        if (items.length > 0) {
          return this.commitListResult(this.sortByOrder(items));
        }
      } catch {
        // Fall through to Web SDK / lazy static fallback if Admin ADC is unavailable locally.
      } finally {
        this.isLoadingList.set(false);
      }
    }

    const db = await this.firebase.getFirestore();
    if (!db) {
      return this.commitListResult(await this.loadStaticFallback());
    }

    this.isLoadingList.set(true);
    try {
      const { collection, getDocs, orderBy, query, where } = await import('firebase/firestore');
      const colRef = collection(db, LAUNCHES_COLLECTION);
      let items: Lancamento[];

      try {
        const orderedQuery = query(colRef, where('published', '==', true), orderBy('order', 'asc'));
        const snap = await withTimeout(getDocs(orderedQuery), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs.map((docSnap) =>
          normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch {
        // Fallback when composite index is still building: single collection read + in-memory filter/sort.
        const snap = await withTimeout(getDocs(colRef), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs
          .map((docSnap) =>
            normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>),
          )
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }

      if (items.length > 0) {
        return this.commitListResult(this.sortByOrder(items));
      }
      return this.commitListResult(await this.loadStaticFallback());
    } catch {
      return this.commitListResult(await this.loadStaticFallback());
    } finally {
      this.isLoadingList.set(false);
    }
  }

  private async fetchLaunchBySlugFromFirestore(slug: string): Promise<Lancamento | undefined> {
    if (isPlatformServer(this.platformId) && this.serverReader) {
      this.isLoadingDetail.set(true);
      try {
        const item = await withTimeout(
          this.serverReader.loadBySlug(slug),
          FIRESTORE_READ_TIMEOUT_MS,
        );
        if (item) {
          return this.commitDetailResult(slug, item);
        }
        const staticFallback = await this.loadStaticFallback();
        const resolved = staticFallback.find((fallback) => fallback.slug === slug) ?? null;
        return this.commitDetailResult(slug, resolved);
      } catch {
        // Fall through to Web SDK / lazy static fallback if Admin ADC is unavailable locally.
      } finally {
        this.isLoadingDetail.set(false);
      }
    }

    const db = await this.firebase.getFirestore();
    if (!db) {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return this.commitDetailResult(slug, fallback);
    }

    this.isLoadingDetail.set(true);
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, LAUNCHES_COLLECTION, slug);
      const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

      if (!snap.exists()) {
        // Check static fallback only if the catalog has not been seeded yet for a known static slug.
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }

      const raw = snap.data() as Record<string, unknown>;
      if (raw['published'] === false) {
        return this.commitDetailResult(slug, null);
      }

      const normalized = normalizeLancamento(snap.id, raw);
      return this.commitDetailResult(slug, normalized);
    } catch {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return fallback ? this.commitDetailResult(slug, fallback) : undefined;
    } finally {
      this.isLoadingDetail.set(false);
    }
  }

  private commitListResult(
    items: readonly (Lancamento | LancamentoSummary)[],
  ): LancamentoSummary[] {
    const summaries = items.map(toLancamentoSummary);
    this.lancamentos.set(summaries);

    if (summaries.length > 0) {
      this.listLoaded = true;
      if (isPlatformServer(this.platformId)) {
        this.transferState.set(LAUNCHES_LIST_STATE_KEY, summaries);
      }
    }

    return summaries;
  }

  private commitDetailResult(slug: string, item: Lancamento | null): Lancamento | undefined {
    this.detailCache.set(slug, item);
    this.detailVersion.update((v) => v + 1);
    if (item) {
      this.upsertIntoSignal(toLancamentoSummary(item));
    }

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(launchDetailStateKey(slug), item);
    }

    return item ?? undefined;
  }

  private upsertIntoSignal(item: LancamentoSummary): void {
    this.lancamentos.update((current) => {
      const idx = current.findIndex((existing) => existing.slug === item.slug);
      if (idx === -1) {
        return [...current, item];
      }
      const next = [...current];
      next[idx] = item;
      return next;
    });
  }
}
