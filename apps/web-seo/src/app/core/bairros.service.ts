import {
  Injectable,
  PLATFORM_ID,
  TransferState,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { FirestoreCatalogStore } from './firestore-catalog.store';
import { pickNonEmptyArray, pickNonEmptyString, serializeTimestamp } from './firestore.utils';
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
const BAIRROS_DETAIL_STATE_KEY_PREFIX = 'terraco:firestore:bairros:detail:';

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
  readonly isLoadingDetail = signal<boolean>(false);

  private readonly store = new FirestoreCatalogStore<BairroGuide, BairroListSummary>({
    platformId: inject(PLATFORM_ID),
    transferState: inject(TransferState),
    firebase: inject(FirebaseService),
    collectionName: BAIRROS_COLLECTION,
    listStateKey: BAIRROS_LIST_STATE_KEY,
    detailStateKeyPrefix: BAIRROS_DETAIL_STATE_KEY_PREFIX,
    initialData: BAIRROS_BH,
    normalizeDoc: normalizeBairro,
    toSummary: toBairroListSummary,
    normalizeSlug: (slug) => slug.trim().toLowerCase(),
    isLoadingDetail: this.isLoadingDetail,
  });

  readonly bairros = this.store.items;

  loadBairros(): Promise<BairroListSummary[]> {
    return this.store.loadList();
  }

  /**
   * Loads full published neighborhood records (including `updatedAt` and `published`)
   * for server-side sitemap generation without mutating list `TransferState`.
   */
  loadFullBairros(): Promise<BairroGuide[]> {
    return this.store.loadFullList();
  }

  loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    return this.store.loadBySlug(slug);
  }

  getBySlug(slug: string): BairroGuide | undefined {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      return undefined;
    }
    if (this.store.hasCachedDetail(normalized)) {
      return this.store.getBySlug(normalized);
    }
    return getBairroBySlug(normalized);
  }
}
