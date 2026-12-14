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
  isFirestorePermissionDenied,
  pickNonEmptyArray,
  pickNonEmptyString,
  serializeTimestamp,
  withTimeout,
} from './firestore.utils';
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
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly firebase = inject(FirebaseService);
  private readonly serverReader = inject(SERVER_LAUNCHES_READER, {
    optional: true,
  });
  private readonly initialData: Lancamento[] = LANCAMENTOS.filter((l) => l.published !== false);

  readonly lancamentos = signal<LancamentoListSummary[]>([]);
  readonly isLoadingList = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);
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

  private listLoaded = false;
  private listInFlight: Promise<LancamentoListSummary[]> | null = null;
  private activeDetailLoads = 0;
  private readonly detailCache = signal<ReadonlyMap<string, Lancamento | null>>(new Map());
  private readonly detailInFlight = new Map<string, Promise<Lancamento | undefined>>();

  constructor() {
    // Hydrate immediately from SSR TransferState on browser with 0 Firestore reads.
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
   * Loads published launches with zero Firestore reads in the browser:
   * checks in-memory cache and SSR TransferState first, then commits bundled
   * static catalog data. On SSR (`isPlatformServer`), reads live Cloud Firestore
   * and populates TransferState for initial page hydration.
   */
  async loadLancamentos(): Promise<LancamentoListSummary[]> {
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

    if (isPlatformBrowser(this.platformId) && this.initialData.length > 0) {
      return this.commitListResult([...this.initialData]);
    }

    const request = this.fetchLancamentosFromFirestore().finally(() => {
      this.listInFlight = null;
    });
    this.listInFlight = request;
    return request;
  }

  /**
   * Loads full published launch records (including `updatedAt` and `published`)
   * for server-side sitemap generation without mutating list `TransferState`.
   */
  async loadFullLancamentos(): Promise<Lancamento[]> {
    return this.resolveFullLancamentos();
  }

  /**
   * Loads a single launch by slug, checking in-memory cache, SSR TransferState,
   * and bundled static catalog data in the browser before falling back to
   * Cloud Firestore (`getDoc`, 1 read max) for unknown/unbundled slugs.
   */
  async loadBySlug(slug: string): Promise<Lancamento | undefined> {
    if (!slug) {
      return undefined;
    }

    const cached = this.detailCache();
    if (cached.has(slug)) {
      return cached.get(slug) ?? undefined;
    }

    const stateKey = launchDetailStateKey(slug);
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(stateKey)) {
      const transferred = this.transferState.get(stateKey, null);
      this.transferState.remove(stateKey);
      this.setDetailCacheEntry(slug, transferred);
      if (transferred) {
        this.upsertIntoSignal(transferred);
      }
      return transferred ?? undefined;
    }

    if (isPlatformBrowser(this.platformId)) {
      const staticMatch = this.initialData.find((item) => item.slug === slug);
      if (staticMatch) {
        return this.commitDetailResult(slug, staticMatch);
      }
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
    if (!slug) {
      return undefined;
    }
    return this.detailCache().get(slug) ?? undefined;
  }

  private mergeWithInitialData(items: Lancamento[]): Lancamento[] {
    const mergedBySlug = new Map<string, Lancamento>();
    for (const fallbackItem of this.initialData) {
      if (fallbackItem.published !== false) {
        mergedBySlug.set(fallbackItem.slug, fallbackItem);
      }
    }
    for (const remoteItem of items) {
      mergedBySlug.set(remoteItem.slug, remoteItem);
    }
    const merged = Array.from(mergedBySlug.values()).sort(
      (a, b) => (a.order ?? 999) - (b.order ?? 999),
    );
    return merged.length > 0 ? merged : this.initialData;
  }

  private async resolveFullLancamentos(): Promise<Lancamento[]> {
    if (isPlatformServer(this.platformId) && this.serverReader) {
      this.isLoadingList.set(true);
      try {
        const items = await withTimeout(this.serverReader.loadList(), FIRESTORE_READ_TIMEOUT_MS);
        return this.mergeWithInitialData(items);
      } catch {
        // Fall through to Web SDK / initialData fallback if Admin ADC is unavailable locally.
      } finally {
        this.isLoadingList.set(false);
      }
    }

    const db = await this.firebase.getFirestore();
    if (!db) {
      return this.initialData;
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
        // Fallback when composite index is still building: filter by published == true and sort in memory.
        const publishedQuery = query(colRef, where('published', '==', true));
        const snap = await withTimeout(getDocs(publishedQuery), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs
          .map((docSnap) =>
            normalizeLancamento(docSnap.id, docSnap.data() as Record<string, unknown>),
          )
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }

      return this.mergeWithInitialData(items);
    } catch {
      return this.initialData;
    } finally {
      this.isLoadingList.set(false);
    }
  }

  private async fetchLancamentosFromFirestore(): Promise<LancamentoListSummary[]> {
    const items = await this.resolveFullLancamentos();
    return this.commitListResult(items);
  }

  private async fetchLaunchBySlugFromFirestore(slug: string): Promise<Lancamento | undefined> {
    this.activeDetailLoads++;
    this.isLoadingDetail.set(true);
    try {
      if (isPlatformServer(this.platformId) && this.serverReader) {
        try {
          const item = await withTimeout(
            this.serverReader.loadBySlug(slug),
            FIRESTORE_READ_TIMEOUT_MS,
          );
          const resolved =
            item ??
            this.initialData.find(
              (fallback: Lancamento) => fallback.slug === slug && fallback.published !== false,
            ) ??
            null;
          return this.commitDetailResult(slug, resolved);
        } catch {
          // Fall through to Web SDK / initialData fallback if Admin ADC is unavailable locally.
        }
      }

      const db = await this.firebase.getFirestore();
      if (!db) {
        const fallback = this.initialData.find((item: Lancamento) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }

      try {
        const { doc, getDoc } = await import('firebase/firestore');
        const docRef = doc(db, LAUNCHES_COLLECTION, slug);
        const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

        if (!snap.exists()) {
          // Check static fallback only if the catalog has not been seeded yet for a known static slug.
          const staticFallback =
            this.initialData.find((item: Lancamento) => item.slug === slug) ?? null;
          return this.commitDetailResult(slug, staticFallback);
        }

        const raw = snap.data() as Record<string, unknown>;
        if (raw['published'] === false) {
          return this.commitDetailResult(slug, null);
        }

        const normalized = normalizeLancamento(snap.id, raw);
        return this.commitDetailResult(slug, normalized);
      } catch (error) {
        if (
          isFirestorePermissionDenied(error) &&
          this.firebase.canDistinguishPermissionDenied !== false
        ) {
          return this.commitDetailResult(slug, null);
        }
        const fallback = this.initialData.find((item: Lancamento) => item.slug === slug) ?? null;
        return fallback ? this.commitDetailResult(slug, fallback) : undefined;
      }
    } finally {
      this.activeDetailLoads = Math.max(0, this.activeDetailLoads - 1);
      this.isLoadingDetail.set(this.activeDetailLoads > 0);
    }
  }

  private commitListResult(items: Lancamento[]): LancamentoListSummary[] {
    const summaries = items.map(toLancamentoListSummary);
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
    this.setDetailCacheEntry(slug, item);
    if (item) {
      this.upsertIntoSignal(item);
    }

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(launchDetailStateKey(slug), item);
    }

    return item ?? undefined;
  }

  private setDetailCacheEntry(slug: string, item: Lancamento | null): void {
    this.detailCache.update((current) => {
      const next = new Map(current);
      next.set(slug, item);
      return next;
    });
  }

  private upsertIntoSignal(item: Lancamento): void {
    const summary = toLancamentoListSummary(item);
    this.lancamentos.update((current) => {
      const idx = current.findIndex((existing) => existing.slug === summary.slug);
      if (idx === -1) {
        return [...current, summary];
      }
      const next = [...current];
      next[idx] = summary;
      return next;
    });
  }
}
