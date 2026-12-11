import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  PLATFORM_ID,
  TransferState,
  inject,
  makeStateKey,
  signal,
  type StateKey,
} from '@angular/core';
import {
  type BairroFaqItem,
  type BairroGuide,
  type BairroMedia,
  type BairroNeighborLink,
  type BairroSummary,
  toBairroSummary,
} from './bairros.types';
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
import { type LancamentoSummary, isValidGeoCoordinates } from './lancamentos.helpers';

export interface BairroDetailScopedContext {
  readonly launches: readonly LancamentoSummary[];
  readonly otherBairros: readonly BairroNeighborLink[];
}

export type ServerBairrosReader = ServerCatalogReader<BairroGuide>;

export const SERVER_BAIRROS_READER = new InjectionToken<ServerBairrosReader>(
  'terraco.server.bairrosReader',
);

const BAIRROS_COLLECTION = 'bairros';

function isBairroFaqItem(value: unknown): value is BairroFaqItem {
  return (
    isRecord(value) && isNonEmptyString(value['pergunta']) && isNonEmptyString(value['resposta'])
  );
}

function parseBairroMedia(value: unknown): BairroMedia | undefined {
  if (!isRecord(value) || !isNonEmptyString(value['url'])) {
    return undefined;
  }

  const ogImage = pickNonEmptyString(value['ogImage']);
  const ogImageWidth = isFiniteNumber(value['ogImageWidth']) ? value['ogImageWidth'] : undefined;
  const ogImageHeight = isFiniteNumber(value['ogImageHeight']) ? value['ogImageHeight'] : undefined;

  return {
    url: value['url'],
    alt: typeof value['alt'] === 'string' ? value['alt'] : '',
    width: isFiniteNumber(value['width']) && value['width'] > 0 ? value['width'] : 800,
    height: isFiniteNumber(value['height']) && value['height'] > 0 ? value['height'] : 480,
    caption: typeof value['caption'] === 'string' ? value['caption'] : '',
    ...(ogImage ? { ogImage } : {}),
    ...(ogImageWidth !== undefined ? { ogImageWidth } : {}),
    ...(ogImageHeight !== undefined ? { ogImageHeight } : {}),
  };
}

export function normalizeBairro(slug: string, raw: Record<string, unknown>): BairroGuide {
  const resolvedSlug = isNonEmptyString(raw['slug']) ? raw['slug'] : slug;
  const media = parseBairroMedia(raw['media']);
  const nearbyBairros = pickValidArray(raw['nearbyBairros'], isNonEmptyString);
  const geo = isValidGeoCoordinates(raw['geo'])
    ? { lat: raw['geo'].lat, lng: raw['geo'].lng }
    : undefined;

  return {
    slug: resolvedSlug,
    nome: pickNonEmptyString(raw['nome']),
    regiao: pickNonEmptyString(raw['regiao']),
    cidade: pickNonEmptyString(raw['cidade']),
    ...(geo ? { geo } : {}),
    uf: pickNonEmptyString(raw['uf']),
    tituloSeo: pickNonEmptyString(raw['tituloSeo']),
    descricaoSeo: pickNonEmptyString(raw['descricaoSeo']),
    resumo: pickNonEmptyString(raw['resumo']),
    mobilidade: pickNonEmptyString(raw['mobilidade']),
    servicos: pickNonEmptyString(raw['servicos']),
    perfilImoveis: pickNonEmptyString(raw['perfilImoveis']),
    matchBairros: pickValidArray(raw['matchBairros'], isNonEmptyString),
    ...(nearbyBairros.length > 0 ? { nearbyBairros } : {}),
    ...(media ? { media } : {}),
    faqs: pickValidArray(raw['faqs'], isBairroFaqItem),
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(isFiniteNumber(raw['order']) ? { order: raw['order'] } : {}),
    ...(raw['updatedAt'] !== undefined ? { updatedAt: serializeTimestamp(raw['updatedAt']) } : {}),
  };
}

function mergeBairroStaticOgDefaults(remote: BairroGuide, fallback: BairroGuide): BairroGuide {
  if (!remote.media || !fallback.media) {
    return remote;
  }

  const ogImage = remote.media.ogImage?.trim() || fallback.media.ogImage?.trim();
  const ogImageWidth =
    isFiniteNumber(remote.media.ogImageWidth) && remote.media.ogImageWidth > 0
      ? remote.media.ogImageWidth
      : fallback.media.ogImageWidth;
  const ogImageHeight =
    isFiniteNumber(remote.media.ogImageHeight) && remote.media.ogImageHeight > 0
      ? remote.media.ogImageHeight
      : fallback.media.ogImageHeight;

  if (
    ogImage === remote.media.ogImage &&
    ogImageWidth === remote.media.ogImageWidth &&
    ogImageHeight === remote.media.ogImageHeight
  ) {
    return remote;
  }

  return {
    ...remote,
    media: {
      ...remote.media,
      ...(ogImage ? { ogImage } : {}),
      ...(ogImageWidth !== undefined ? { ogImageWidth } : {}),
      ...(ogImageHeight !== undefined ? { ogImageHeight } : {}),
    },
  };
}

function stripUnusedBairroTransferFields(item: BairroGuide): BairroGuide {
  const detail = { ...item } as Partial<BairroGuide>;
  delete detail.tituloSeo;
  delete detail.descricaoSeo;
  delete detail.published;
  delete detail.order;
  delete detail.updatedAt;
  if (detail.media) {
    const media: BairroMedia = { ...detail.media };
    delete media.ogImage;
    delete media.ogImageWidth;
    delete media.ogImageHeight;
    detail.media = media;
  }
  return detail as BairroGuide;
}

@Injectable({ providedIn: 'root' })
export class BairrosService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly scopedLaunchGuideCache = new Map<string, string | null>();
  private readonly scopedLaunchGuideVersion = signal<number>(0);
  private readonly scopedBairroContextCache = new Map<string, BairroDetailScopedContext>();
  private readonly scopedBairroContextVersion = signal<number>(0);

  // On browser navigation, serve lazy-loaded static bairros immediately without
  // triggering a Firestore/App Check/reCAPTCHA load. Unknown slugs still fall
  // back to Firestore; live edits are picked up on SSR/prerendered loads.
  private readonly repository = new FirestoreCatalogRepository<BairroGuide, BairroSummary>({
    collection: BAIRROS_COLLECTION,
    platformId: this.platformId,
    transferState: this.transferState,
    firebase: inject(FirebaseService),
    serverReader: inject(SERVER_BAIRROS_READER, { optional: true }),
    normalize: normalizeBairro,
    toSummary: toBairroSummary,
    projectTransferDetail: stripUnusedBairroTransferFields,
    mergeStaticFallback: mergeBairroStaticOgDefaults,
    loadStaticFallback: () =>
      import('./bairros.data').then((module) =>
        module.BAIRROS_BH.filter((b) => isPublishedDocument(b)),
      ),
    browserReadPolicy: 'static-first',
  });

  readonly bairros = this.repository.items;
  readonly isLoadingList = this.repository.isLoadingList;
  readonly isLoadingDetail = this.repository.isLoadingDetail;
  readonly listError = this.repository.listError;

  loadBairros(options?: CatalogListLoadOptions): Promise<BairroSummary[]> {
    return this.repository.loadList(options);
  }

  private launchGuideSlugStateKey(launchSlug: string): StateKey<string | null> {
    return makeStateKey<string | null>(`terraco:route:launch-bairro-guide:${launchSlug}`);
  }

  private bairroContextStateKey(slug: string): StateKey<BairroDetailScopedContext> {
    return makeStateKey<BairroDetailScopedContext>(`terraco:route:bairro-context:${slug}`);
  }

  setScopedLaunchGuideSlug(launchSlug: string, guideSlug: string | null): void {
    const resolved = normalizeSlug(launchSlug);
    if (!resolved) {
      return;
    }
    this.scopedLaunchGuideCache.set(resolved, guideSlug);
    this.scopedLaunchGuideVersion.update((v) => v + 1);
    if (isPlatformServer(this.platformId)) {
      this.transferState.set(this.launchGuideSlugStateKey(resolved), guideSlug);
    }
  }

  getScopedLaunchGuideSlug(launchSlug: string): string | null | undefined {
    this.scopedLaunchGuideVersion();
    const resolved = normalizeSlug(launchSlug);
    if (!resolved) {
      return undefined;
    }
    if (this.scopedLaunchGuideCache.has(resolved)) {
      return this.scopedLaunchGuideCache.get(resolved);
    }
    if (isPlatformBrowser(this.platformId)) {
      const key = this.launchGuideSlugStateKey(resolved);
      if (this.transferState.hasKey(key)) {
        const transferred = this.transferState.get(key, null);
        this.transferState.remove(key);
        this.scopedLaunchGuideCache.set(resolved, transferred);
        return transferred;
      }
    }
    return undefined;
  }

  setScopedBairroContext(slug: string, context: BairroDetailScopedContext): void {
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return;
    }
    this.scopedBairroContextCache.set(resolved, context);
    this.scopedBairroContextVersion.update((v) => v + 1);
    if (isPlatformServer(this.platformId)) {
      this.transferState.set(this.bairroContextStateKey(resolved), context);
    }
  }

  getScopedBairroContext(slug: string): BairroDetailScopedContext | undefined {
    this.scopedBairroContextVersion();
    const resolved = normalizeSlug(slug);
    if (!resolved) {
      return undefined;
    }
    if (this.scopedBairroContextCache.has(resolved)) {
      return this.scopedBairroContextCache.get(resolved);
    }
    if (isPlatformBrowser(this.platformId)) {
      const key = this.bairroContextStateKey(resolved);
      if (this.transferState.hasKey(key)) {
        const transferred = this.transferState.get(key, { launches: [], otherBairros: [] });
        this.transferState.remove(key);
        this.scopedBairroContextCache.set(resolved, transferred);
        return transferred;
      }
    }
    return undefined;
  }

  loadBySlug(slug: string): Promise<BairroGuide | undefined> {
    return this.repository.loadBySlug(slug);
  }

  getBySlug(slug: string): BairroGuide | undefined {
    return this.repository.getBySlug(slug);
  }

  getDetailStatus(slug: string): CatalogLoadStatus {
    return this.repository.getDetailStatus(slug);
  }

  retryBySlug(slug: string): Promise<BairroGuide | undefined> {
    return this.repository.retryBySlug(slug);
  }

  retryList(): Promise<BairroSummary[]> {
    return this.repository.retryList();
  }
}
