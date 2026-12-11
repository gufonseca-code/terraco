import { type BairroGuide, type BairroSummary } from './bairros.types';
import { normalizeSearchText } from './format.utils';
import {
  type GeoCoordinates,
  type Lancamento,
  type LancamentoSummary,
  type LaunchFloorPlan,
  WHATSAPP_NUMBER,
  isValidGeoCoordinates,
  parseAreaRange,
} from './lancamentos.helpers';
import {
  DEFAULT_LAUNCH_OG_IMAGE_URL,
  ORGANIZATION_ID,
  SITE_LOGO_URL,
  SITE_NAME,
  SITE_TELEPHONE,
  SITE_URL,
  WEBSITE_ID,
} from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

export type LaunchOfferAvailability = 'https://schema.org/InStock' | 'https://schema.org/PreOrder';

interface BreadcrumbItem {
  readonly name: string;
  readonly item: string;
}

interface CollectionListItem {
  readonly url: string;
  readonly name: string;
}

interface CollectionPageConfig {
  readonly path: string;
  readonly name: string;
  readonly description: string;
  readonly breadcrumbLabel: string;
  readonly items: readonly CollectionListItem[];
}

interface FaqEntry {
  readonly pergunta: string;
  readonly resposta: string;
}

const READY_TO_MOVE_PATTERN = /\b(pronto|pronta|imediata|imediato|entregue)\b/;
const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const MAX_LAUNCH_JSONLD_IMAGES = 12;
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

export function resolveLaunchOfferAvailability(
  item: Pick<LancamentoSummary, 'badge' | 'entrega'>,
): LaunchOfferAvailability {
  const isReadyToMove = [item.badge, item.entrega].some(
    (value) => typeof value === 'string' && READY_TO_MOVE_PATTERN.test(normalizeSearchText(value)),
  );

  return isReadyToMove ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder';
}

function normalizeIsoDate(value: string | null | undefined): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || !ISO_DATE_PATTERN.test(trimmed)) {
    return undefined;
  }
  return Number.isNaN(Date.parse(trimmed)) ? undefined : trimmed;
}

function parseLaunchBedrooms(
  quartos: string | undefined,
): number | Record<string, unknown> | undefined {
  const normalized = normalizeSearchText(quartos ?? '');
  if (!normalized) {
    return undefined;
  }

  // Strip parenthetical or qualifying en-suite counts (e.g. "3 quartos (1 suite)",
  // "2 quartos com 1 suite") so en-suite subsets are not mistaken for separate bedroom counts.
  const cleaned = normalized
    .replace(/\(\s*\d+\s*suites?\s*\)/g, ' ')
    .replace(/\b(?:com|sendo)\s+\d+\s*suites?\b/g, ' ');

  const counts = new Set<number>();

  if (/\bstudios?\b/.test(cleaned)) {
    counts.add(0);
  }

  const bedroomClausePattern =
    /\b(\d+(?:\s*(?:,|e|a|ou|-|–)\s*\d+)*)\s*(?:quartos?|dormitorios?|suites?)\b/g;
  for (const match of cleaned.matchAll(bedroomClausePattern)) {
    const numberTokens = match[1]?.match(/\d+/g) ?? [];
    for (const token of numberTokens) {
      const count = Number.parseInt(token, 10);
      if (Number.isInteger(count) && count >= 0) {
        counts.add(count);
      }
    }
  }

  if (counts.size === 0) {
    return undefined;
  }

  const minBedrooms = Math.min(...counts);
  const maxBedrooms = Math.max(...counts);

  if (minBedrooms === maxBedrooms) {
    return minBedrooms;
  }

  return {
    '@type': 'QuantitativeValue',
    minValue: minBedrooms,
    maxValue: maxBedrooms,
  };
}

function buildLaunchImages(item: Lancamento): string[] {
  const candidates: (string | undefined)[] = [
    item.imagem,
    item.ogImage,
    ...(Array.isArray(item.galeria) ? item.galeria.map((media) => media.url) : []),
  ];
  const seen = new Set<string>();
  const images: string[] = [];

  for (const candidate of candidates) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
    if (!trimmed) {
      continue;
    }
    const absoluteUrl = toAbsoluteUrl(trimmed);
    if (!absoluteUrl || seen.has(absoluteUrl)) {
      continue;
    }
    seen.add(absoluteUrl);
    images.push(absoluteUrl);
    if (images.length >= MAX_LAUNCH_JSONLD_IMAGES) {
      break;
    }
  }

  return images;
}

function buildGeoCoordinatesNode(
  geo: GeoCoordinates | undefined,
): Record<string, unknown> | undefined {
  if (!isValidGeoCoordinates(geo)) {
    return undefined;
  }

  return {
    '@type': 'GeoCoordinates',
    latitude: geo.lat,
    longitude: geo.lng,
  };
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function parseFloorPlanBedrooms(quartos: string | undefined): number | undefined {
  const normalized = normalizeSearchText(quartos ?? '');
  if (!normalized) {
    return undefined;
  }

  const bedroomMatch = /\b(\d+)\s*(?:quartos?|dormitorios?|suites?)\b/.exec(normalized);
  if (bedroomMatch?.[1]) {
    const count = Number.parseInt(bedroomMatch[1], 10);
    return Number.isFinite(count) ? count : undefined;
  }

  if (/\bstudio\b/.test(normalized)) {
    return 0;
  }

  return undefined;
}

function parseFloorPlanBathrooms(banhos: string | undefined): number | undefined {
  const normalized = normalizeSearchText(banhos ?? '');
  if (!normalized) {
    return undefined;
  }

  let total = 0;

  const fullMatch = /\b(\d+)\s*(?:banhos?|banheiros?)\b/.exec(normalized);
  if (fullMatch?.[1]) {
    const fullCount = Number.parseInt(fullMatch[1], 10);
    if (Number.isFinite(fullCount) && fullCount > 0) {
      total += fullCount;
    }
  }

  const explicitHalfMatch = /\b(\d+)\s*lavabos?\b/.exec(normalized);
  if (explicitHalfMatch?.[1]) {
    const halfCount = Number.parseInt(explicitHalfMatch[1], 10);
    if (Number.isFinite(halfCount) && halfCount > 0) {
      total += halfCount;
    }
  } else if (/\blavabo\b/.test(normalized)) {
    total += 1;
  }

  return total > 0 ? total : undefined;
}

function buildFloorPlanSize(metragem: string | undefined): Record<string, unknown> | undefined {
  const { minArea, maxArea } = parseAreaRange(metragem);
  if (minArea === null || maxArea === null) {
    return undefined;
  }

  if (minArea === maxArea) {
    return {
      '@type': 'QuantitativeValue',
      value: minArea,
      unitCode: 'MTK',
    };
  }

  return {
    '@type': 'QuantitativeValue',
    minValue: minArea,
    maxValue: maxArea,
    unitCode: 'MTK',
  };
}

function buildApartmentUnitId(pageUrl: string, plantaId: string): string {
  return `${pageUrl}#unit-${plantaId}`;
}

function buildFloorPlanDetails(planta: LaunchFloorPlan): {
  readonly description?: string;
  readonly imageUrl?: string;
  readonly floorSize?: Record<string, unknown>;
  readonly numberOfBedrooms?: number;
  readonly numberOfBathroomsTotal?: number;
} {
  const specs = [planta.quartos, planta.banhos, planta.metragem]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
  const destaque = planta.destaque?.trim();
  const description = destaque
    ? specs
      ? `${destaque} — ${specs}`
      : destaque
    : specs || planta.categoria.trim();
  const imageUrl = planta.imagem?.trim() ? toAbsoluteUrl(planta.imagem.trim()) : undefined;
  const floorSize = buildFloorPlanSize(planta.metragem);
  const numberOfBedrooms = parseFloorPlanBedrooms(planta.quartos);
  const numberOfBathroomsTotal = parseFloorPlanBathrooms(planta.banhos);

  return {
    ...(description ? { description } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(floorSize ? { floorSize } : {}),
    ...(numberOfBedrooms !== undefined ? { numberOfBedrooms } : {}),
    ...(numberOfBathroomsTotal !== undefined ? { numberOfBathroomsTotal } : {}),
  };
}

function buildFloorPlanNode(
  planta: LaunchFloorPlan,
  details = buildFloorPlanDetails(planta),
): Record<string, unknown> {
  return {
    '@type': 'FloorPlan',
    name: planta.titulo,
    ...(details.description ? { description: details.description } : {}),
    ...(details.imageUrl ? { image: details.imageUrl } : {}),
    ...(details.floorSize ? { floorSize: details.floorSize } : {}),
    ...(details.numberOfBedrooms !== undefined
      ? { numberOfBedrooms: details.numberOfBedrooms }
      : {}),
    ...(details.numberOfBathroomsTotal !== undefined
      ? { numberOfBathroomsTotal: details.numberOfBathroomsTotal }
      : {}),
  };
}

function buildApartmentUnitNode(planta: LaunchFloorPlan, pageUrl: string): Record<string, unknown> {
  const details = buildFloorPlanDetails(planta);

  return {
    '@type': 'Apartment',
    '@id': buildApartmentUnitId(pageUrl, planta.id),
    name: planta.titulo,
    ...(details.description ? { description: details.description } : {}),
    ...(details.imageUrl ? { image: details.imageUrl } : {}),
    ...(details.floorSize ? { floorSize: details.floorSize } : {}),
    ...(details.numberOfBedrooms !== undefined
      ? { numberOfBedrooms: details.numberOfBedrooms }
      : {}),
    ...(details.numberOfBathroomsTotal !== undefined
      ? { numberOfBathroomsTotal: details.numberOfBathroomsTotal }
      : {}),
    accommodationFloorPlan: buildFloorPlanNode(planta, details),
  };
}

function buildLaunchContainsPlace(
  item: Lancamento,
  pageUrl: string,
): Record<string, unknown>[] | undefined {
  if (Array.isArray(item.plantas) && item.plantas.length > 0) {
    return item.plantas.map((planta) => buildApartmentUnitNode(planta, pageUrl));
  }

  const floorSize = buildFloorPlanSize(item.metragem);
  const numberOfBedrooms = parseLaunchBedrooms(item.quartos);
  if (!floorSize && numberOfBedrooms === undefined) {
    return undefined;
  }

  return [
    {
      '@type': 'Apartment',
      '@id': `${pageUrl}#unit-summary`,
      name: item.nome,
      ...(floorSize ? { floorSize } : {}),
      ...(numberOfBedrooms !== undefined ? { numberOfBedrooms } : {}),
    },
  ];
}

function buildCityContainedInPlace(cidade: string, uf?: string): Record<string, unknown> {
  return {
    '@type': 'City',
    name: cidade,
    containedInPlace: {
      '@type': 'State',
      name: !uf || uf === 'MG' ? 'Minas Gerais' : uf,
      containedInPlace: {
        '@type': 'Country',
        name: 'Brasil',
      },
    },
  };
}

function buildLaunchContainedInPlace(
  item: Pick<Lancamento, 'bairro' | 'cidade' | 'uf'>,
): Record<string, unknown> {
  const cityPlace = buildCityContainedInPlace(item.cidade, item.uf);
  const bairroName = item.bairro?.trim();
  if (!bairroName) {
    return cityPlace;
  }

  return {
    '@type': 'Place',
    name: bairroName,
    containedInPlace: cityPlace,
  };
}

function extractLaunchAmenities(item: Pick<Lancamento, 'pilares' | 'diferenciais'>): string[] {
  const seen = new Set<string>();
  const addUnique = (entries: readonly string[] | undefined): void => {
    if (!Array.isArray(entries)) {
      return;
    }
    for (const entry of entries) {
      const trimmed = typeof entry === 'string' ? entry.trim() : '';
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
      }
    }
  };

  if (Array.isArray(item.pilares) && item.pilares.length > 0) {
    for (const pilar of item.pilares) {
      addUnique(pilar.itens);
      if (Array.isArray(pilar.subgrupos)) {
        for (const subgrupo of pilar.subgrupos) {
          addUnique(subgrupo.itens);
        }
      }
    }
  }

  if (seen.size === 0) {
    addUnique(item.diferenciais);
  }

  return Array.from(seen);
}

function buildBrlOffer(
  price: number | undefined,
  availability: LaunchOfferAvailability,
  url: string,
): Record<string, unknown> | undefined {
  if (typeof price !== 'number') {
    return undefined;
  }

  return {
    '@type': 'Offer',
    priceCurrency: 'BRL',
    price,
    availability,
    url,
  };
}

function buildProviderReference(): Record<string, unknown> {
  return {
    '@id': ORGANIZATION_ID,
  };
}

function buildBreadcrumbList(items: readonly BreadcrumbItem[]): Record<string, unknown> {
  const trail: readonly BreadcrumbItem[] = [{ name: 'Início', item: SITE_URL }, ...items];

  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

function buildFaqPage(faqs: readonly FaqEntry[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.pergunta,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.resposta,
      },
    })),
  };
}

function buildCollectionPageJsonLd(config: CollectionPageConfig): Record<string, unknown> {
  const collectionUrl = buildCanonicalUrl(config.path);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${collectionUrl}#collection`,
        url: collectionUrl,
        name: config.name,
        description: config.description,
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': WEBSITE_ID,
        },
        ...(config.items.length > 0
          ? {
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: config.items.length,
                itemListElement: config.items.map((entry, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  url: entry.url,
                  name: entry.name,
                })),
              },
            }
          : {}),
      },
      buildBreadcrumbList([{ name: config.breadcrumbLabel, item: collectionUrl }]),
    ],
  };
}

function buildLaunchListItem(
  launch: LancamentoSummary,
  position: number,
  imageUrl: string,
): Record<string, unknown> {
  const launchUrl = buildCanonicalUrl(`/lancamentos/${launch.slug}`);
  const offers = buildBrlOffer(
    launch.precoAPartirDe,
    resolveLaunchOfferAvailability(launch),
    launchUrl,
  );

  return {
    '@type': 'ListItem',
    position,
    name: launch.nome,
    url: launchUrl,
    item: {
      '@type': 'RealEstateListing',
      name: `${launch.nome} — ${launch.bairro}, ${launch.cidade}`,
      description: launch.resumo,
      url: launchUrl,
      image: imageUrl,
      ...(offers ? { offers } : {}),
      provider: buildProviderReference(),
    },
  };
}

function buildLaunchOfferNode(
  item: Lancamento,
  pageUrl: string,
): Record<string, unknown> | undefined {
  if (!isPositiveFiniteNumber(item.precoAPartirDe)) {
    return undefined;
  }

  const availability = resolveLaunchOfferAvailability(item);
  const priceCandidates: number[] = [item.precoAPartirDe];
  const perPlanOffers: Record<string, unknown>[] = [];

  if (isPositiveFiniteNumber(item.precoMaximo)) {
    priceCandidates.push(item.precoMaximo);
  }
  if (Array.isArray(item.plantas)) {
    for (const planta of item.plantas) {
      if (isPositiveFiniteNumber(planta.precoAPartirDe)) {
        priceCandidates.push(planta.precoAPartirDe);
        perPlanOffers.push({
          '@type': 'Offer',
          name: planta.titulo,
          priceCurrency: 'BRL',
          price: planta.precoAPartirDe,
          availability,
          url: pageUrl,
          itemOffered: {
            '@id': buildApartmentUnitId(pageUrl, planta.id),
          },
        });
      }
    }
  }

  const lowPrice = Math.min(...priceCandidates);
  const highPrice = Math.max(...priceCandidates);

  if (highPrice > lowPrice || perPlanOffers.length > 1) {
    return {
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice,
      highPrice,
      ...(perPlanOffers.length > 0 ? { offerCount: perPlanOffers.length } : {}),
      availability,
      url: pageUrl,
      ...(perPlanOffers.length > 0 ? { offers: perPlanOffers } : {}),
    };
  }

  if (perPlanOffers.length === 1) {
    return perPlanOffers[0];
  }

  return buildBrlOffer(item.precoAPartirDe, availability, pageUrl);
}

export function buildHomeJsonLd(description: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateAgent',
        '@id': ORGANIZATION_ID,
        name: SITE_NAME,
        url: SITE_URL,
        logo: SITE_LOGO_URL,
        image: DEFAULT_LAUNCH_OG_IMAGE_URL,
        description,
        telephone: SITE_TELEPHONE,
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: SITE_TELEPHONE,
          contactType: 'sales',
          availableLanguage: ['Portuguese'],
          areaServed: 'BR',
          url: WHATSAPP_URL,
        },
        sameAs: [WHATSAPP_URL],
        areaServed: {
          '@type': 'City',
          name: 'Belo Horizonte',
          containedInPlace: {
            '@type': 'State',
            name: 'Minas Gerais',
            containedInPlace: {
              '@type': 'Country',
              name: 'Brasil',
            },
          },
        },
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Belo Horizonte',
          addressRegion: 'MG',
          addressCountry: 'BR',
        },
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: SITE_URL,
        name: SITE_NAME,
        inLanguage: 'pt-BR',
        publisher: {
          '@id': ORGANIZATION_ID,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/lancamentos?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildLancamentosJsonLd(
  description: string,
  lancamentos: readonly LancamentoSummary[],
): Record<string, unknown> {
  return buildCollectionPageJsonLd({
    path: '/lancamentos',
    name: `Lançamentos em Belo Horizonte | ${SITE_NAME}`,
    description,
    breadcrumbLabel: 'Lançamentos',
    items: lancamentos.map((item) => ({
      url: buildCanonicalUrl(`/lancamentos/${item.slug}`),
      name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
    })),
  });
}

export function buildBairrosJsonLd(
  description: string,
  bairros: readonly BairroSummary[],
): Record<string, unknown> {
  return buildCollectionPageJsonLd({
    path: '/bairros',
    name: `Bairros em Belo Horizonte | ${SITE_NAME}`,
    description,
    breadcrumbLabel: 'Bairros',
    items: bairros.map((bairro) => ({
      url: buildCanonicalUrl(`/bairros/${bairro.slug}`),
      name: `${bairro.nome} (${bairro.regiao}) — ${bairro.cidade}`,
    })),
  });
}

export function buildBairroJsonLd(
  bairro: BairroGuide,
  launches: readonly LancamentoSummary[] = [],
): Record<string, unknown> {
  const pageUrl = buildCanonicalUrl(`/bairros/${bairro.slug}`);
  const placeId = `${pageUrl}#place`;
  const webPageId = `${pageUrl}#webpage`;
  const dateModified = normalizeIsoDate(bairro.updatedAt);
  const geoNode = buildGeoCoordinatesNode(bairro.geo);
  const bairroImageUrl = bairro.media?.url?.trim()
    ? toAbsoluteUrl(bairro.media.url.trim())
    : undefined;
  const pageTitle = bairro.tituloSeo.includes(SITE_NAME)
    ? bairro.tituloSeo
    : `${bairro.tituloSeo} | ${SITE_NAME}`;

  const cityPlace = buildCityContainedInPlace(bairro.cidade, bairro.uf);

  const containedInPlace: Record<string, unknown> = bairro.regiao?.trim()
    ? {
        '@type': 'AdministrativeArea',
        name: bairro.regiao.trim(),
        containedInPlace: cityPlace,
      }
    : cityPlace;

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'WebPage',
      '@id': webPageId,
      url: pageUrl,
      name: pageTitle,
      description: bairro.descricaoSeo || bairro.resumo,
      inLanguage: 'pt-BR',
      isPartOf: {
        '@id': WEBSITE_ID,
      },
      about: {
        '@id': placeId,
      },
      ...(dateModified ? { dateModified } : {}),
    },
    {
      '@type': 'Place',
      '@id': placeId,
      name: `${bairro.nome}, ${bairro.cidade}`,
      description: bairro.resumo,
      url: pageUrl,
      ...(bairroImageUrl ? { image: bairroImageUrl } : {}),
      address: {
        '@type': 'PostalAddress',
        addressLocality: bairro.cidade,
        addressRegion: bairro.uf || 'MG',
        addressCountry: 'BR',
      },
      containedInPlace,
      ...(geoNode ? { geo: geoNode } : {}),
    },
    buildBreadcrumbList([
      { name: 'Bairros', item: buildCanonicalUrl('/bairros') },
      { name: bairro.nome, item: pageUrl },
    ]),
    buildFaqPage(bairro.faqs),
  ];

  if (launches.length > 0) {
    graph.push({
      '@type': 'ItemList',
      name: `Lançamentos imobiliários em ${bairro.nome}, ${bairro.cidade}`,
      url: pageUrl,
      numberOfItems: launches.length,
      itemListElement: launches.map((launch, index) =>
        buildLaunchListItem(launch, index + 1, toAbsoluteUrl(launch.imagem)),
      ),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildLegalJsonLd(
  canonicalPath: string,
  pageTitle: string,
  breadcrumbLabel: string,
  description: string,
): Record<string, unknown> {
  const pageUrl = buildCanonicalUrl(canonicalPath);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: pageTitle,
        description,
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': WEBSITE_ID,
        },
      },
      buildBreadcrumbList([{ name: breadcrumbLabel, item: pageUrl }]),
    ],
  };
}

export function buildLaunchJsonLd(item: Lancamento): Record<string, unknown> {
  const pageUrl = buildCanonicalUrl(`/lancamentos/${item.slug}`);
  const images = buildLaunchImages(item);
  const offers = buildLaunchOfferNode(item, pageUrl);
  const isoTimestamp = normalizeIsoDate(item.updatedAt);
  const geoNode = buildGeoCoordinatesNode(item.geo);
  const amenities = extractLaunchAmenities(item);
  const containsPlace = buildLaunchContainsPlace(item, pageUrl);
  const containedInPlace = buildLaunchContainedInPlace(item);

  const graph: Record<string, unknown>[] = [
    buildBreadcrumbList([
      { name: 'Lançamentos', item: buildCanonicalUrl('/lancamentos') },
      { name: item.nome, item: pageUrl },
    ]),
    {
      '@type': 'RealEstateListing',
      name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
      description: item.resumo,
      url: pageUrl,
      ...(images.length > 0 ? { image: images } : {}),
      ...(isoTimestamp ? { datePosted: isoTimestamp, dateModified: isoTimestamp } : {}),
      ...(offers ? { offers } : {}),
      mainEntity: {
        '@type': 'ApartmentComplex',
        name: item.nome,
        description: `${[item.quartos, `${item.metragem} (${item.tipologias})`, item.vagas].filter(Boolean).join(', ')}. ${item.resumo}`,
        url: pageUrl,
        ...(images.length > 0 ? { image: images } : {}),
        ...(item.construtora?.trim()
          ? {
              additionalProperty: [
                {
                  '@type': 'PropertyValue',
                  name: 'Construtora',
                  value: item.construtora.trim(),
                },
              ],
            }
          : {}),
        address: {
          '@type': 'PostalAddress',
          streetAddress: item.endereco,
          addressLocality: item.cidade,
          addressRegion: item.uf,
          addressCountry: 'BR',
        },
        containedInPlace,
        ...(geoNode ? { geo: geoNode } : {}),
        ...(containsPlace ? { containsPlace } : {}),
        ...(amenities.length > 0
          ? {
              amenityFeature: amenities.map((amenity) => ({
                '@type': 'LocationFeatureSpecification',
                name: amenity,
                value: true,
              })),
            }
          : {}),
      },
      ...(item.construtora?.trim()
        ? {
            mentions: {
              '@type': 'Organization',
              name: item.construtora.trim(),
            },
          }
        : {}),
      provider: buildProviderReference(),
    },
  ];

  if (item.faqs && item.faqs.length > 0) {
    graph.push(buildFaqPage(item.faqs));
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildComparisonJsonLd(
  launches: readonly Lancamento[],
  pageUrl: string,
  options: { readonly title?: string; readonly description?: string } = {},
): Record<string, unknown> {
  const names = launches.map((launch) => launch.nome).join(', ');
  const pageTitle =
    options.title?.trim() ||
    (launches.length > 0
      ? `Comparativo: ${names} | ${SITE_NAME}`
      : `Comparar lançamentos em Belo Horizonte | ${SITE_NAME}`);
  const pageDescription =
    options.description?.trim() ||
    (launches.length > 0
      ? `Comparativo lado a lado de ${names} em Belo Horizonte: bairros, metragem, dormitórios, vagas, entrega e diferenciais.`
      : 'Compare lançamentos imobiliários em Belo Horizonte lado a lado.');

  const itemListId = `${pageUrl}#itemlist`;
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name: pageTitle,
      description: pageDescription,
      inLanguage: 'pt-BR',
      isPartOf: {
        '@id': WEBSITE_ID,
      },
      ...(launches.length > 0
        ? {
            mainEntity: {
              '@id': itemListId,
            },
          }
        : {}),
    },
    buildBreadcrumbList([
      { name: 'Lançamentos', item: buildCanonicalUrl('/lancamentos') },
      { name: 'Comparativo', item: pageUrl },
    ]),
  ];

  if (launches.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': itemListId,
      name: pageTitle,
      url: pageUrl,
      numberOfItems: launches.length,
      itemListElement: launches.map((launch, index) =>
        buildLaunchListItem(
          launch,
          index + 1,
          toAbsoluteUrl(launch.ogImage?.trim() || launch.imagem),
        ),
      ),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
