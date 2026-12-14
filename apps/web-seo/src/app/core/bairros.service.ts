import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  Injectable,
  PLATFORM_ID,
  TransferState,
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
  type BairroFaqItem,
  type BairroGuide,
  type BairroListSummary,
  type BairroMedia,
  BAIRROS_BH,
  getBairroBySlug,
  toBairroListSummary,
} from './bairros.data';

const BAIRROS_COLLECTION = 'bairros';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroListSummary[]>('terraco:firestore:bairros:list');

function bairroDetailStateKey(slug: string) {
  return makeStateKey<BairroGuide | null>(`terraco:firestore:bairros:detail:${slug}`);
}

function normalizeBairro(slug: string, raw: Record<string, unknown>): BairroGuide {
  const resolvedSlug = typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug;
  const canonical = getBairroBySlug(resolvedSlug);

  const rawMedia = raw['media'];
  const media: BairroMedia | undefined =
    rawMedia &&
    typeof rawMedia === 'object' &&
    typeof (rawMedia as Record<string, unknown>)['url'] === 'string' &&
    ((rawMedia as Record<string, unknown>)['url'] as string).trim().length > 0
      ? (rawMedia as BairroMedia)
      : canonical?.media;

  const nearbyBairros = pickNonEmptyArray<string>(raw['nearbyBairros'], canonical?.nearbyBairros);

  return {
    slug: resolvedSlug,
    nome: pickNonEmptyString(raw['nome'], canonical?.nome),
    regiao: pickNonEmptyString(raw['regiao'], canonical?.regiao),
    cidade: pickNonEmptyString(raw['cidade'], canonical?.cidade),
    uf: pickNonEmptyString(raw['uf'], canonical?.uf),
    tituloSeo: pickNonEmptyString(raw['tituloSeo'], canonical?.tituloSeo),
    descricaoSeo: pickNonEmptyString(raw['descricaoSeo'], canonical?.descricaoSeo),
    resumo: pickNonEmptyString(raw['resumo'], canonical?.resumo),
    mobilidade: pickNonEmptyString(raw['mobilidade'], canonical?.mobilidade),
    servicos: pickNonEmptyString(raw['servicos'], canonical?.servicos),
    perfilImoveis: pickNonEmptyString(raw['perfilImoveis'], canonical?.perfilImoveis),
    matchBairros: pickNonEmptyArray<string>(raw['matchBairros'], canonical?.matchBairros).map(
      String,
    ),
    ...(nearbyBairros.length > 0 ? { nearbyBairros } : {}),
    ...(media ? { media } : {}),
    faqs: pickNonEmptyArray<BairroFaqItem>(raw['faqs'], canonical?.faqs),
    ...(typeof raw['published'] === 'boolean'
      ? { published: raw['published'] }
      : canonical?.published !== undefined
        ? { published: canonical.published }
        : {}),
    ...(typeof raw['order'] === 'number'
      ? { order: raw['order'] }
      : canonical?.order !== undefined
        ? { order: canonical.order }
        : {}),
    ...(raw['updatedAt'] !== undefined ? { updatedAt: serializeTimestamp(raw['updatedAt']) } : {}),
  };
}

@Injectable({ providedIn: 'root' })
export class BairrosService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly firebase = inject(FirebaseService);
  private readonly initialData: BairroGuide[] = BAIRROS_BH.filter((b) => b.published !== false);

  readonly bairros = signal<BairroListSummary[]>([]);
  readonly isLoadingDetail = signal<boolean>(false);

  private listLoaded = false;
  private listInFlight: Promise<BairroListSummary[]> | null = null;
  private activeDetailLoads = 0;
  private readonly detailCache = signal<ReadonlyMap<string, BairroGuide | null>>(new Map());
  private readonly detailInFlight = new Map<string, Promise<BairroGuide | undefined>>();

  constructor() {
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(BAIRROS_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(BAIRROS_LIST_STATE_KEY, []);
      this.transferState.remove(BAIRROS_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.bairros.set(transferred);
      }
      this.listLoaded = true;
    }
  }

  async loadBairros(): Promise<BairroListSummary[]> {
    if (this.listLoaded) {
      return this.bairros();
    }

    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(BAIRROS_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(BAIRROS_LIST_STATE_KEY, []);
      this.transferState.remove(BAIRROS_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.bairros.set(transferred);
      }
      this.listLoaded = true;
      return this.bairros();
    }

    if (this.listInFlight) {
      return this.listInFlight;
    }

    // On browser navigation, serve bundled static bairros immediately without
    // loading the Firebase SDK or querying Firestore.
    if (isPlatformBrowser(this.platformId) && this.initialData.length > 0) {
      return this.commitListResult([...this.initialData]);
    }

    const request = this.fetchBairrosFromFirestore().finally(() => {
      this.listInFlight = null;
    });
    this.listInFlight = request;
    return request;
  }

  /**
   * Loads full published neighborhood records (including `updatedAt` and `published`)
   * for server-side sitemap generation without mutating list `TransferState`.
   */
  async loadFullBairros(): Promise<BairroGuide[]> {
    return this.resolveFullBairros();
  }

  async loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      return undefined;
    }

    const cached = this.detailCache();
    if (cached.has(normalized)) {
      return cached.get(normalized) ?? undefined;
    }

    const stateKey = bairroDetailStateKey(normalized);
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(stateKey)) {
      const transferred = this.transferState.get(stateKey, null);
      this.transferState.remove(stateKey);
      this.setDetailCacheEntry(normalized, transferred);
      if (transferred) {
        this.upsertIntoSignal(transferred);
      }
      return transferred ?? undefined;
    }

    // On browser navigation, serve known bundled bairro immediately without
    // loading the Firebase SDK or querying Firestore.
    if (isPlatformBrowser(this.platformId)) {
      const staticMatch = this.initialData.find((item) => item.slug === normalized);
      if (staticMatch) {
        return this.commitDetailResult(normalized, staticMatch);
      }
    }
    const existingInFlight = this.detailInFlight.get(normalized);
    if (existingInFlight) {
      return existingInFlight;
    }

    const request = this.fetchBairroBySlugFromFirestore(normalized).finally(() => {
      this.detailInFlight.delete(normalized);
    });
    this.detailInFlight.set(normalized, request);
    return request;
  }

  getBySlug(slug: string): BairroGuide | undefined {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      return undefined;
    }
    const cached = this.detailCache();
    if (cached.has(normalized)) {
      return cached.get(normalized) ?? undefined;
    }
    return getBairroBySlug(normalized);
  }

  private async resolveFullBairros(): Promise<BairroGuide[]> {
    const db = await this.firebase.getFirestore();
    if (!db) {
      return this.initialData;
    }

    try {
      const { collection, getDocs, orderBy, query, where } = await import('firebase/firestore');
      const colRef = collection(db, BAIRROS_COLLECTION);
      let items: BairroGuide[];

      try {
        const orderedQuery = query(colRef, where('published', '==', true), orderBy('order', 'asc'));
        const snap = await withTimeout(getDocs(orderedQuery), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs.map((docSnap) =>
          normalizeBairro(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
      } catch {
        // Fallback when composite index is still building: filter by published == true and sort in memory.
        const publishedQuery = query(colRef, where('published', '==', true));
        const snap = await withTimeout(getDocs(publishedQuery), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs
          .map((docSnap) => normalizeBairro(docSnap.id, docSnap.data() as Record<string, unknown>))
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }

      const mergedBySlug = new Map<string, BairroGuide>();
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
    } catch {
      return this.initialData;
    }
  }

  private async fetchBairrosFromFirestore(): Promise<BairroListSummary[]> {
    const items = await this.resolveFullBairros();
    return this.commitListResult(items);
  }

  private async fetchBairroBySlugFromFirestore(slug: string): Promise<BairroGuide | undefined> {
    this.activeDetailLoads++;
    this.isLoadingDetail.set(true);
    try {
      const db = await this.firebase.getFirestore();
      if (!db) {
        const fallback = this.initialData.find((item: BairroGuide) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }

      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, BAIRROS_COLLECTION, slug);
      const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

      if (!snap.exists()) {
        const staticFallback =
          this.initialData.find((item: BairroGuide) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, staticFallback);
      }

      const raw = snap.data() as Record<string, unknown>;
      if (raw['published'] === false) {
        return this.commitDetailResult(slug, null);
      }

      const normalized = normalizeBairro(snap.id, raw);
      return this.commitDetailResult(slug, normalized);
    } catch (error) {
      if (
        isFirestorePermissionDenied(error) &&
        this.firebase.canDistinguishPermissionDenied !== false
      ) {
        return this.commitDetailResult(slug, null);
      }
      const fallback = this.initialData.find((item: BairroGuide) => item.slug === slug) ?? null;
      return this.commitDetailResult(slug, fallback);
    } finally {
      this.activeDetailLoads = Math.max(0, this.activeDetailLoads - 1);
      this.isLoadingDetail.set(this.activeDetailLoads > 0);
    }
  }

  private commitListResult(items: BairroGuide[]): BairroListSummary[] {
    const summaries = items.map(toBairroListSummary);
    this.bairros.set(summaries);
    this.listLoaded = true;

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(BAIRROS_LIST_STATE_KEY, summaries);
    }

    return summaries;
  }

  private commitDetailResult(slug: string, item: BairroGuide | null): BairroGuide | undefined {
    this.setDetailCacheEntry(slug, item);
    if (item) {
      this.upsertIntoSignal(item);
    }

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(bairroDetailStateKey(slug), item);
    }

    return item ?? undefined;
  }

  private setDetailCacheEntry(slug: string, item: BairroGuide | null): void {
    this.detailCache.update((current) => {
      const next = new Map(current);
      next.set(slug, item);
      return next;
    });
  }

  private upsertIntoSignal(item: BairroGuide): void {
    const summary = toBairroListSummary(item);
    this.bairros.update((current) => {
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
