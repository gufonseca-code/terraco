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
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

export type LaunchOfferAvailability = 'https://schema.org/InStock' | 'https://schema.org/PreOrder';

const READY_TO_MOVE_PATTERN = /\b(pronto|pronta|imediata|imediato|entregue)\b/;
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WHATSAPP_TELEPHONE = `+${WHATSAPP_NUMBER}`;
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
  return trimmed.length > 0 ? trimmed : undefined;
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

function buildFloorPlanNode(planta: LaunchFloorPlan): Record<string, unknown> {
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
    '@type': 'FloorPlan',
    name: planta.titulo,
    ...(description ? { description } : {}),
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(floorSize ? { floorSize } : {}),
    ...(numberOfBedrooms !== undefined ? { numberOfBedrooms } : {}),
    ...(numberOfBathroomsTotal !== undefined ? { numberOfBathroomsTotal } : {}),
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

function buildLaunchOfferNode(
  item: Lancamento,
  pageUrl: string,
): Record<string, unknown> | undefined {
  if (!isPositiveFiniteNumber(item.precoAPartirDe)) {
    return undefined;
  }

  const availability = resolveLaunchOfferAvailability(item);
  const priceCandidates: number[] = [item.precoAPartirDe];

  if (isPositiveFiniteNumber(item.precoMaximo)) {
    priceCandidates.push(item.precoMaximo);
  }
  if (isPositiveFiniteNumber(item.fluxoDireto?.valorMinimo)) {
    priceCandidates.push(item.fluxoDireto.valorMinimo);
  }
  if (isPositiveFiniteNumber(item.fluxoDireto?.valorMaximo)) {
    priceCandidates.push(item.fluxoDireto.valorMaximo);
  }
  if (Array.isArray(item.plantas)) {
    for (const planta of item.plantas) {
      if (isPositiveFiniteNumber(planta.precoAPartirDe)) {
        priceCandidates.push(planta.precoAPartirDe);
      }
    }
  }

  const lowPrice = Math.min(...priceCandidates);
  const highPrice = Math.max(...priceCandidates);

  if (highPrice > lowPrice) {
    const offerCount =
      Array.isArray(item.plantas) && item.plantas.length > 0 ? item.plantas.length : 1;

    return {
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice,
      highPrice,
      offerCount,
      availability,
      url: pageUrl,
    };
  }

  return {
    '@type': 'Offer',
    priceCurrency: 'BRL',
    price: item.precoAPartirDe,
    availability,
    url: pageUrl,
  };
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
        image: DEFAULT_LAUNCH_OG_IMAGE_URL,
        description,
        telephone: WHATSAPP_TELEPHONE,
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: WHATSAPP_TELEPHONE,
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
        '@id': `${SITE_URL}/#website`,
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
  const collectionUrl = buildCanonicalUrl('/lancamentos');

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${collectionUrl}#collection`,
        url: collectionUrl,
        name: `Lançamentos em Belo Horizonte | ${SITE_NAME}`,
        description,
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
        ...(lancamentos.length > 0
          ? {
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: lancamentos.length,
                itemListElement: lancamentos.map((item, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  url: buildCanonicalUrl(`/lancamentos/${item.slug}`),
                  name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
                })),
              },
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Início',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Lançamentos',
            item: collectionUrl,
          },
        ],
      },
    ],
  };
}

export function buildBairrosJsonLd(
  description: string,
  bairros: readonly BairroSummary[],
): Record<string, unknown> {
  const collectionUrl = buildCanonicalUrl('/bairros');

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${collectionUrl}#collection`,
        url: collectionUrl,
        name: `Bairros em Belo Horizonte | ${SITE_NAME}`,
        description,
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
        ...(bairros.length > 0
          ? {
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: bairros.length,
                itemListElement: bairros.map((bairro, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  url: buildCanonicalUrl(`/bairros/${bairro.slug}`),
                  name: `${bairro.nome} (${bairro.regiao}) — ${bairro.cidade}`,
                })),
              },
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Início',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Bairros',
            item: collectionUrl,
          },
        ],
      },
    ],
  };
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

  const cityPlace: Record<string, unknown> = {
    '@type': 'City',
    name: bairro.cidade,
    containedInPlace: {
      '@type': 'State',
      name: !bairro.uf || bairro.uf === 'MG' ? 'Minas Gerais' : bairro.uf,
      containedInPlace: {
        '@type': 'Country',
        name: 'Brasil',
      },
    },
  };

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
        '@id': `${SITE_URL}/#website`,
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
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: SITE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Bairros',
          item: buildCanonicalUrl('/bairros'),
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: bairro.nome,
          item: pageUrl,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: bairro.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.pergunta,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.resposta,
        },
      })),
    },
  ];

  if (launches.length > 0) {
    graph.push({
      '@type': 'ItemList',
      name: `Lançamentos imobiliários em ${bairro.nome}, ${bairro.cidade}`,
      url: pageUrl,
      numberOfItems: launches.length,
      itemListElement: launches.map((launch, index) => {
        const launchUrl = buildCanonicalUrl(`/lancamentos/${launch.slug}`);
        const imageUrl = toAbsoluteUrl(launch.imagem);

        return {
          '@type': 'ListItem',
          position: index + 1,
          name: launch.nome,
          url: launchUrl,
          item: {
            '@type': 'RealEstateListing',
            name: `${launch.nome} — ${launch.bairro}, ${launch.cidade}`,
            description: launch.resumo,
            url: launchUrl,
            image: imageUrl,
            ...(typeof launch.precoAPartirDe === 'number'
              ? {
                  offers: {
                    '@type': 'Offer',
                    price: launch.precoAPartirDe,
                    priceCurrency: 'BRL',
                    availability: resolveLaunchOfferAvailability(launch),
                    url: launchUrl,
                  },
                }
              : {}),
            provider: {
              '@id': ORGANIZATION_ID,
            },
          },
        };
      }),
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
          '@id': `${SITE_URL}/#website`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Início',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: breadcrumbLabel,
            item: pageUrl,
          },
        ],
      },
    ],
  };
}

export function buildLaunchJsonLd(item: Lancamento): Record<string, unknown> {
  const pageUrl = buildCanonicalUrl(`/lancamentos/${item.slug}`);
  const imageUrl = toAbsoluteUrl(item.imagem);
  const offers = buildLaunchOfferNode(item, pageUrl);
  const dateModified = normalizeIsoDate(item.updatedAt);
  const geoNode = buildGeoCoordinatesNode(item.geo);
  const amenities = extractLaunchAmenities(item);
  const floorPlans =
    Array.isArray(item.plantas) && item.plantas.length > 0
      ? item.plantas.map((planta) => buildFloorPlanNode(planta))
      : undefined;

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: SITE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Lançamentos',
          item: buildCanonicalUrl('/lancamentos'),
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: item.nome,
          item: pageUrl,
        },
      ],
    },
    {
      '@type': 'RealEstateListing',
      name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
      description: item.resumo,
      url: pageUrl,
      image: imageUrl,
      ...(dateModified ? { dateModified } : {}),
      ...(offers ? { offers } : {}),
      mainEntity: {
        '@type': 'ApartmentComplex',
        name: item.nome,
        description: `${[item.quartos, `${item.metragem} (${item.tipologias})`, item.vagas].filter(Boolean).join(', ')}. ${item.resumo}`,
        url: pageUrl,
        image: imageUrl,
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
        ...(geoNode ? { geo: geoNode } : {}),
        ...(floorPlans ? { accommodationFloorPlan: floorPlans } : {}),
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
      provider: {
        '@id': ORGANIZATION_ID,
      },
    },
  ];

  if (item.faqs && item.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: item.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.pergunta,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.resposta,
        },
      })),
    });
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
        '@id': `${SITE_URL}/#website`,
      },
      ...(launches.length > 0
        ? {
            mainEntity: {
              '@id': itemListId,
            },
          }
        : {}),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: SITE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Lançamentos',
          item: buildCanonicalUrl('/lancamentos'),
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Comparativo',
          item: pageUrl,
        },
      ],
    },
  ];

  if (launches.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': itemListId,
      name: pageTitle,
      url: pageUrl,
      numberOfItems: launches.length,
      itemListElement: launches.map((launch, index) => {
        const launchUrl = buildCanonicalUrl(`/lancamentos/${launch.slug}`);
        const imageUrl = toAbsoluteUrl(launch.ogImage?.trim() || launch.imagem);

        return {
          '@type': 'ListItem',
          position: index + 1,
          name: launch.nome,
          url: launchUrl,
          item: {
            '@type': 'RealEstateListing',
            name: `${launch.nome} — ${launch.bairro}, ${launch.cidade}`,
            description: launch.resumo,
            url: launchUrl,
            image: imageUrl,
            ...(typeof launch.precoAPartirDe === 'number'
              ? {
                  offers: {
                    '@type': 'Offer',
                    price: launch.precoAPartirDe,
                    priceCurrency: 'BRL',
                    availability: resolveLaunchOfferAvailability(launch),
                    url: launchUrl,
                  },
                }
              : {}),
            provider: {
              '@type': 'RealEstateAgent',
              name: SITE_NAME,
              url: SITE_URL,
            },
          },
        };
      }),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
