import { type BairroGuide, type BairroSummary } from './bairros.types';
import { normalizeSearchText } from './format.utils';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

export type LaunchOfferAvailability = 'https://schema.org/InStock' | 'https://schema.org/PreOrder';

const READY_TO_MOVE_PATTERN = /\b(pronto|pronta|imediata|imediato|entregue)\b/;

export function resolveLaunchOfferAvailability(
  item: Pick<LancamentoSummary, 'badge' | 'entrega'>,
): LaunchOfferAvailability {
  const isReadyToMove = [item.badge, item.entrega].some(
    (value) => typeof value === 'string' && READY_TO_MOVE_PATTERN.test(normalizeSearchText(value)),
  );

  return isReadyToMove ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder';
}

export function buildHomeJsonLd(description: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateAgent',
        '@id': `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: SITE_URL,
        image: DEFAULT_LAUNCH_OG_IMAGE_URL,
        description,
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
          '@id': `${SITE_URL}/#organization`,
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
      ...(typeof item.precoAPartirDe === 'number'
        ? {
            offers: {
              '@type': 'Offer',
              priceCurrency: 'BRL',
              price: item.precoAPartirDe,
              availability: resolveLaunchOfferAvailability(item),
              url: pageUrl,
            },
          }
        : {}),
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
        amenityFeature: item.diferenciais.map((diferencial) => ({
          '@type': 'LocationFeatureSpecification',
          name: diferencial,
          value: true,
        })),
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
        '@type': 'RealEstateAgent',
        name: SITE_NAME,
        url: SITE_URL,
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
