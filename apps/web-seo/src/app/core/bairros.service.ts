import { Injectable, InjectionToken, PLATFORM_ID, TransferState, inject } from '@angular/core';
import { CatalogStore, type ServerCatalogReader } from './catalog-store';
import { pickNonEmptyArray, pickNonEmptyString, serializeTimestamp } from './firestore.utils';
import { FirebaseService } from './firebase.service';
import {
  type BairroFaqItem,
  type BairroGuide,
  type BairroMedia,
  type BairroSummary,
  toBairroSummary,
} from './bairros.types';

export type ServerBairrosReader = ServerCatalogReader<BairroGuide>;

export const SERVER_BAIRROS_READER = new InjectionToken<ServerBairrosReader>(
  'terraco.server.bairrosReader',
);

const BAIRROS_COLLECTION = 'bairros';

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
  // On browser navigation, serve lazy-loaded static bairros immediately without
  // triggering a Firestore/App Check/reCAPTCHA load. Unknown slugs still fall
  // back to Firestore; live edits are picked up on SSR/prerendered loads.
  private readonly store = new CatalogStore<BairroGuide, BairroSummary>({
    collection: BAIRROS_COLLECTION,
    platformId: inject(PLATFORM_ID),
    transferState: inject(TransferState),
    firebase: inject(FirebaseService),
    serverReader: inject(SERVER_BAIRROS_READER, { optional: true }),
    normalize: normalizeBairro,
    toSummary: toBairroSummary,
    loadStaticFallback: () =>
      import('./bairros.data').then((module) =>
        module.BAIRROS_BH.filter((b) => b.published !== false),
      ),
    normalizeSlug: (slug) => slug.toLowerCase(),
    browserStrategy: 'static-first',
  });

  readonly bairros = this.store.items;

  loadBairros(): Promise<BairroSummary[]> {
    return this.store.loadList();
  }

  loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    return this.store.loadBySlug(slug);
  }

  getBySlug(slug: string): BairroGuide | undefined {
    return this.store.getBySlug(slug);
  }
}
