import { type GeoCoordinates, isValidGeoCoordinates } from './lancamentos.helpers';

export interface BairroFaqItem {
  pergunta: string;
  resposta: string;
}

export interface BairroMedia {
  url: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
}

/**
 * Lightweight list projection serialized into `TransferState` for `/bairros`
 * and related list routes. Omits detail-only fields (`faqs`, `servicos`,
 * `perfilImoveis`, `tituloSeo`, `descricaoSeo`, `uf`).
 */
export interface BairroSummary {
  slug: string;
  nome: string;
  regiao: string;
  cidade: string;
  geo?: GeoCoordinates;
  resumo: string;
  mobilidade: string;
  matchBairros: string[];
  nearbyBairros?: string[];
  media?: BairroMedia;
  order?: number;
  published?: boolean;
  updatedAt?: string | null;
}

/**
 * Minimal neighbor link serialized for `/bairros/:slug` sibling chips and
 * nearby-guide links without embedding full `BairroSummary` objects in `ng-state`.
 */
export interface BairroNeighborLink {
  readonly slug: string;
  readonly nome: string;
}

export interface BairroGuide extends BairroSummary {
  uf: string;
  tituloSeo: string;
  descricaoSeo: string;
  servicos: string;
  perfilImoveis: string;
  faqs: BairroFaqItem[];
}

export function toBairroSummary(bairro: BairroGuide | BairroSummary): BairroSummary {
  return {
    slug: bairro.slug,
    nome: bairro.nome,
    regiao: bairro.regiao,
    cidade: bairro.cidade,
    ...(isValidGeoCoordinates(bairro.geo)
      ? { geo: { lat: bairro.geo.lat, lng: bairro.geo.lng } }
      : {}),
    resumo: bairro.resumo,
    mobilidade: bairro.mobilidade,
    matchBairros: [...bairro.matchBairros],
    ...(bairro.nearbyBairros && bairro.nearbyBairros.length > 0
      ? { nearbyBairros: [...bairro.nearbyBairros] }
      : {}),
    ...(bairro.media ? { media: bairro.media } : {}),
    ...(typeof bairro.order === 'number' ? { order: bairro.order } : {}),
    ...(bairro.published === false ? { published: false } : {}),
    ...(typeof bairro.updatedAt === 'string' && bairro.updatedAt.length > 0
      ? { updatedAt: bairro.updatedAt }
      : {}),
  };
}
