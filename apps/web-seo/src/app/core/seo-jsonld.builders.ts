import { type BairroGuide, type BairroSummary } from './bairros.types';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import { LAUNCH_JOURNEY_FAQS } from './launch-journey.data';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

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
                    availability: 'https://schema.org/InStock',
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

  return {
    '@context': 'https://schema.org',
    '@graph': [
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
                availability: 'https://schema.org/InStock',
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
      {
        '@type': 'FAQPage',
        mainEntity: LAUNCH_JOURNEY_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };
}
