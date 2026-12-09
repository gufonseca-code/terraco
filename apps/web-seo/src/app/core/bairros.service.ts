import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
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
  type BairroFaqItem,
  type BairroGuide,
  type BairroMedia,
  type BairroSummary,
  toBairroSummary,
} from './bairros.types';

export interface ServerBairrosReader {
  loadList(): Promise<BairroGuide[]>;
  loadBySlug(slug: string): Promise<BairroGuide | undefined>;
}

export const SERVER_BAIRROS_READER = new InjectionToken<ServerBairrosReader>(
  'terraco.server.bairrosReader',
);

const BAIRROS_COLLECTION = 'bairros';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroSummary[]>('terraco:firestore:bairros:list');

function bairroDetailStateKey(slug: string) {
  return makeStateKey<BairroGuide | null>(`terraco:firestore:bairros:detail:${slug}`);
}

export function normalizeBairro(slug: string, raw: Record<string, unknown>): BairroGuide {
  const resolvedSlug = typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug;

  const rawMedia = raw['media'];
  const media: BairroMedia | undefined =
    rawMedia &&
    typeof rawMedia === 'object' &&
    typeof (rawMedia as Record<string, unknown>)['url'] === 'string' &&
    ((rawMedia as Record<string, unknown>)['url'] as string).trim().length > 0
      ? (rawMedia as BairroMedia)
      : undefined;

  const nearbyBairros = pickNonEmptyArray<string>(raw['nearbyBairros']);

  return {
    slug: resolvedSlug,
    nome: pickNonEmptyString(raw['nome']),
    regiao: pickNonEmptyString(raw['regiao']),
    cidade: pickNonEmptyString(raw['cidade']),
    uf: pickNonEmptyString(raw['uf']),
    tituloSeo: pickNonEmptyString(raw['tituloSeo']),
    descricaoSeo: pickNonEmptyString(raw['descricaoSeo']),
    resumo: pickNonEmptyString(raw['resumo']),
    mobilidade: pickNonEmptyString(raw['mobilidade']),
    servicos: pickNonEmptyString(raw['servicos']),
    perfilImoveis: pickNonEmptyString(raw['perfilImoveis']),
    matchBairros: pickNonEmptyArray<string>(raw['matchBairros']).map(String),
    ...(nearbyBairros.length > 0 ? { nearbyBairros } : {}),
    ...(media ? { media } : {}),
    faqs: pickNonEmptyArray<BairroFaqItem>(raw['faqs']),
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
    ...(raw['updatedAt'] !== undefined ? { updatedAt: serializeTimestamp(raw['updatedAt']) } : {}),
  };
}

@Injectable({ providedIn: 'root' })
export class BairrosService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly firebase = inject(FirebaseService);
  private readonly serverReader = inject(SERVER_BAIRROS_READER, {
    optional: true,
  });

  readonly bairros = signal<BairroSummary[]>([]);

  private listLoaded = false;
  private listInFlight: Promise<BairroSummary[]> | null = null;
  private staticFallbackPromise: Promise<readonly BairroGuide[]> | null = null;
  private readonly detailCache = new Map<string, BairroGuide | null>();
  private readonly detailVersion = signal<number>(0);
  private readonly detailInFlight = new Map<string, Promise<BairroGuide | undefined>>();

  constructor() {
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(BAIRROS_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(BAIRROS_LIST_STATE_KEY, []);
      this.transferState.remove(BAIRROS_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.bairros.set(transferred);
        this.listLoaded = true;
      }
    }
  }

  async loadBairros(): Promise<BairroSummary[]> {
    if (this.listLoaded) {
      return this.bairros();
    }

    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(BAIRROS_LIST_STATE_KEY)) {
      const transferred = this.transferState.get(BAIRROS_LIST_STATE_KEY, []);
      this.transferState.remove(BAIRROS_LIST_STATE_KEY);
      if (transferred.length > 0) {
        this.bairros.set(transferred);
        this.listLoaded = true;
        return this.bairros();
      }
    }

    if (this.listInFlight) {
      return this.listInFlight;
    }

    // On browser navigation, serve lazy-loaded static bairros immediately without
    // triggering a Firestore/App Check/reCAPTCHA load. Live edits are picked up
    // on SSR/prerendered loads and subsequent rebuilds.
    const request = (
      isPlatformBrowser(this.platformId)
        ? this.loadStaticFallback().then((staticItems) =>
            staticItems.length > 0
              ? this.commitListResult(staticItems)
              : this.fetchBairrosFromFirestore(),
          )
        : this.fetchBairrosFromFirestore()
    ).finally(() => {
      this.listInFlight = null;
    });
    this.listInFlight = request;
    return request;
  }

  async loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    if (typeof slug !== 'string') {
      return undefined;
    }
    const normalized = slug.toLowerCase();
    if (!isValidSlug(normalized)) {
      return undefined;
    }

    if (this.detailCache.has(normalized)) {
      return this.detailCache.get(normalized) ?? undefined;
    }

    const stateKey = bairroDetailStateKey(normalized);
    if (isPlatformBrowser(this.platformId) && this.transferState.hasKey(stateKey)) {
      const transferred = this.transferState.get(stateKey, null);
      this.transferState.remove(stateKey);
      this.detailCache.set(normalized, transferred);
      this.detailVersion.update((v) => v + 1);
      if (transferred) {
        this.upsertIntoSignal(toBairroSummary(transferred));
      }
      return transferred ?? undefined;
    }

    const existingInFlight = this.detailInFlight.get(normalized);
    if (existingInFlight) {
      return existingInFlight;
    }

    // On browser navigation, serve known static bairro immediately without
    // triggering a Firestore/App Check/reCAPTCHA load; unknown slugs still
    // fall back to Firestore.
    const request = (
      isPlatformBrowser(this.platformId)
        ? this.loadStaticFallback().then((staticItems) => {
            const staticMatch = staticItems.find((item) => item.slug === normalized);
            if (staticMatch) {
              return this.commitDetailResult(normalized, staticMatch);
            }
            return this.fetchBairroBySlugFromFirestore(normalized);
          })
        : this.fetchBairroBySlugFromFirestore(normalized)
    ).finally(() => {
      this.detailInFlight.delete(normalized);
    });
    this.detailInFlight.set(normalized, request);
    return request;
  }

  getBySlug(slug: string): BairroGuide | undefined {
    this.detailVersion();
    if (typeof slug !== 'string') {
      return undefined;
    }
    const normalized = slug.toLowerCase();
    if (!isValidSlug(normalized)) {
      return undefined;
    }
    return this.detailCache.get(normalized) ?? undefined;
  }

  private loadStaticFallback(): Promise<readonly BairroGuide[]> {
    if (!this.staticFallbackPromise) {
      this.staticFallbackPromise = import('./bairros.data').then((module) =>
        module.BAIRROS_BH.filter((b) => b.published !== false),
      );
    }
    return this.staticFallbackPromise;
  }

  private sortByOrder<T extends { order?: number }>(items: readonly T[]): T[] {
    return [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }

  private async fetchBairrosFromFirestore(): Promise<BairroSummary[]> {
    if (isPlatformServer(this.platformId)) {
      if (!this.serverReader) {
        return this.commitListResult(await this.loadStaticFallback());
      }
      try {
        const items = await withTimeout(this.serverReader.loadList(), FIRESTORE_READ_TIMEOUT_MS);
        if (items.length > 0) {
          return this.commitListResult(this.sortByOrder(items));
        }
        return this.commitListResult(await this.loadStaticFallback());
      } catch {
        return this.commitListResult(await this.loadStaticFallback());
      }
    }
    const db = await this.firebase.getFirestore();
    if (!db) {
      return this.commitListResult(await this.loadStaticFallback());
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
        const snap = await withTimeout(getDocs(colRef), FIRESTORE_READ_TIMEOUT_MS);
        items = snap.docs
          .map((docSnap) => normalizeBairro(docSnap.id, docSnap.data() as Record<string, unknown>))
          .filter((item) => item.published !== false)
          .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      }

      if (items.length > 0) {
        return this.commitListResult(this.sortByOrder(items));
      }
      return this.commitListResult(await this.loadStaticFallback());
    } catch {
      return this.commitListResult(await this.loadStaticFallback());
    }
  }

  private async fetchBairroBySlugFromFirestore(slug: string): Promise<BairroGuide | undefined> {
    if (isPlatformServer(this.platformId)) {
      if (!this.serverReader) {
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }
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
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }
    }

    const db = await this.firebase.getFirestore();
    if (!db) {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return this.commitDetailResult(slug, fallback);
    }

    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const docRef = doc(db, BAIRROS_COLLECTION, slug);
      const snap = await withTimeout(getDoc(docRef), FIRESTORE_READ_TIMEOUT_MS);

      if (!snap.exists()) {
        const staticFallback = await this.loadStaticFallback();
        const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
        return this.commitDetailResult(slug, fallback);
      }

      const raw = snap.data() as Record<string, unknown>;
      if (raw['published'] === false) {
        return this.commitDetailResult(slug, null);
      }

      const normalized = normalizeBairro(snap.id, raw);
      return this.commitDetailResult(slug, normalized);
    } catch {
      const staticFallback = await this.loadStaticFallback();
      const fallback = staticFallback.find((item) => item.slug === slug) ?? null;
      return this.commitDetailResult(slug, fallback);
    }
  }

  private commitListResult(items: readonly (BairroGuide | BairroSummary)[]): BairroSummary[] {
    const summaries = items.map(toBairroSummary);
    this.bairros.set(summaries);

    if (summaries.length > 0) {
      this.listLoaded = true;
      if (isPlatformServer(this.platformId)) {
        this.transferState.set(BAIRROS_LIST_STATE_KEY, summaries);
      }
    }

    return summaries;
  }

  private commitDetailResult(slug: string, item: BairroGuide | null): BairroGuide | undefined {
    this.detailCache.set(slug, item);
    this.detailVersion.update((v) => v + 1);
    if (item) {
      this.upsertIntoSignal(toBairroSummary(item));
    }

    if (isPlatformServer(this.platformId)) {
      this.transferState.set(bairroDetailStateKey(slug), item);
    }

    return item ?? undefined;
  }

  private upsertIntoSignal(item: BairroSummary): void {
    this.bairros.update((current) => {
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
