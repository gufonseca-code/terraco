import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LAUNCH_JOURNEY_FAQS } from '../components/launches/launch-journey.component';
import { type BairroGuide, type BairroSummary } from './bairros.types';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import {
  DEFAULT_LAUNCH_OG_IMAGE_URL,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  SITE_NAME,
  SITE_URL,
} from './site.config';

export const JSONLD_SCRIPT_ID = 'terraco-jsonld';

const MAX_SEO_TITLE_LENGTH = 60;
const MIN_SEO_DESCRIPTION_LENGTH = 70;
const MAX_SEO_DESCRIPTION_LENGTH = 160;

const NOT_FOUND_REMOVED_META_SELECTORS: readonly string[] = [
  'name="description"',
  'property="og:type"',
  'property="og:locale"',
  'property="og:site_name"',
  'property="og:url"',
  'property="og:title"',
  'property="og:description"',
  'property="og:image"',
  'property="og:image:type"',
  'property="og:image:width"',
  'property="og:image:height"',
  'property="og:image:alt"',
  'name="twitter:card"',
  'name="twitter:title"',
  'name="twitter:description"',
  'name="twitter:image"',
  'name="twitter:image:alt"',
];

interface IndexableRouteMetaConfig {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly ogTitle?: string;
  readonly ogDescription?: string;
  readonly twitterTitle?: string;
  readonly twitterDescription?: string;
  readonly imageUrl?: string;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly imageAlt: string;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  updateHomeMeta(): void {
    const pageTitle = `${SITE_NAME} — Lançamentos Imobiliários em Belo Horizonte`;
    const description =
      'Curadoria de lançamentos imobiliários em Belo Horizonte, com informações claras e atendimento direto no WhatsApp.';
    const ogDescription =
      'Curadoria de lançamentos imobiliários em Belo Horizonte, com plantas claras e visita marcada no WhatsApp.';
    const twitterDescription =
      'Curadoria de lançamentos imobiliários em Belo Horizonte, com preço claro e zero enrolação.';

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath: '/',
      ogDescription,
      twitterDescription,
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt: 'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    });

    this.setHomeJsonLd(description);
  }

  updateLancamentosMeta(lancamentos: readonly LancamentoSummary[] = []): void {
    const pageTitle = `Lançamentos em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Curadoria de lançamentos imobiliários em Belo Horizonte: studios, 1 e 2 quartos com suíte, plantas claras e atendimento direto no WhatsApp.';

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath: '/lancamentos',
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt: `Lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
    });

    this.setLancamentosJsonLd(description, lancamentos);
  }

  updateBairrosIndexMeta(bairros: readonly BairroSummary[]): void {
    const pageTitle = `Bairros em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Guias completos de bairros em Belo Horizonte: Estoril, Prado, Santa Efigênia, Serrano e Buritis, com mobilidade, rotina e lançamentos disponíveis.';

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath: '/bairros',
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt: `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
    });

    this.setBairrosJsonLd(description, bairros);
  }

  updateBairroMeta(bairro: BairroGuide, launches: readonly LancamentoSummary[] = []): void {
    const canonicalPath = `/bairros/${bairro.slug}`;
    const pageTitle = bairro.tituloSeo.includes(SITE_NAME)
      ? bairro.tituloSeo
      : `${bairro.tituloSeo} | ${SITE_NAME}`;
    const description = this.truncateAtWordBoundary(
      bairro.descricaoSeo,
      MAX_SEO_DESCRIPTION_LENGTH,
    );

    const ogMediaUrl = bairro.media?.ogImage?.trim();
    const fallbackMediaUrl = bairro.media?.url?.trim();
    const hasBairroMedia = Boolean(ogMediaUrl || fallbackMediaUrl);

    let socialImageUrl = DEFAULT_LAUNCH_OG_IMAGE_URL;
    let socialImageWidth = DEFAULT_OG_IMAGE_WIDTH;
    let socialImageHeight = DEFAULT_OG_IMAGE_HEIGHT;

    if (ogMediaUrl) {
      socialImageUrl = this.buildAbsoluteUrl(ogMediaUrl);
      socialImageWidth =
        bairro.media?.ogImageWidth && bairro.media.ogImageWidth > 0
          ? bairro.media.ogImageWidth
          : DEFAULT_OG_IMAGE_WIDTH;
      socialImageHeight =
        bairro.media?.ogImageHeight && bairro.media.ogImageHeight > 0
          ? bairro.media.ogImageHeight
          : DEFAULT_OG_IMAGE_HEIGHT;
    } else if (fallbackMediaUrl) {
      socialImageUrl = this.buildAbsoluteUrl(fallbackMediaUrl);
      socialImageWidth =
        bairro.media?.width && bairro.media.width > 0 ? bairro.media.width : DEFAULT_OG_IMAGE_WIDTH;
      socialImageHeight =
        bairro.media?.height && bairro.media.height > 0
          ? bairro.media.height
          : DEFAULT_OG_IMAGE_HEIGHT;
    }
    const socialImageAlt =
      (hasBairroMedia && bairro.media?.alt?.trim()) ||
      `Guia do bairro ${bairro.nome}, ${bairro.cidade} — ${SITE_NAME}`;

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath,
      imageUrl: socialImageUrl,
      imageWidth: socialImageWidth,
      imageHeight: socialImageHeight,
      imageAlt: socialImageAlt,
    });
    this.setBairroJsonLd(bairro, launches);
  }

  updateLancamentoDetailMeta(item: Lancamento): void {
    const canonicalPath = `/lancamentos/${item.slug}`;
    const pageTitle = this.buildLaunchPageTitle(item);
    const socialTitle = `${item.nome}, ${item.bairro} | ${SITE_NAME}`;
    const description = this.buildLaunchMetaDescription(item);

    const ogImage = item.ogImage?.trim();
    const socialImageUrl = this.buildAbsoluteUrl(ogImage || item.imagem);
    const socialImageWidth = ogImage
      ? item.ogImageWidth && item.ogImageWidth > 0
        ? item.ogImageWidth
        : DEFAULT_OG_IMAGE_WIDTH
      : item.imagemWidth;
    const socialImageHeight = ogImage
      ? item.ogImageHeight && item.ogImageHeight > 0
        ? item.ogImageHeight
        : DEFAULT_OG_IMAGE_HEIGHT
      : item.imagemHeight;

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath,
      ogTitle: socialTitle,
      twitterTitle: socialTitle,
      imageUrl: socialImageUrl,
      imageWidth: socialImageWidth,
      imageHeight: socialImageHeight,
      imageAlt: item.imagemAlt,
    });

    this.setLaunchJsonLd(item);
  }

  updateNotFoundMeta(): void {
    this.clearJsonLd();

    this.title.setTitle(`Página não encontrada | ${SITE_NAME}`);
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });

    for (const selector of NOT_FOUND_REMOVED_META_SELECTORS) {
      this.meta.removeTag(selector);
    }

    const head = this.document?.head;
    if (head) {
      head
        .querySelectorAll('link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"]')
        .forEach((node) => node.remove());
    }
  }

  updateLegalMeta(kind: 'privacidade' | 'termos'): void {
    const isPrivacy = kind === 'privacidade';
    const canonicalPath = isPrivacy ? '/privacidade' : '/termos';
    const breadcrumbLabel = isPrivacy ? 'Política de Privacidade' : 'Termos de Uso';
    const pageTitle = isPrivacy
      ? `Política de Privacidade | ${SITE_NAME}`
      : `Termos de Uso da Plataforma | ${SITE_NAME}`;
    const description = isPrivacy
      ? 'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.'
      : 'Termos de Uso e condições gerais de navegação, transparência de informações e atendimento na plataforma Terraço.';
    const imageAlt = isPrivacy
      ? `Política de Privacidade — ${SITE_NAME}`
      : `Termos de Uso — ${SITE_NAME}`;

    this.applyIndexableMeta({
      title: pageTitle,
      description,
      canonicalPath,
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt,
    });

    this.setLegalJsonLd(canonicalPath, pageTitle, breadcrumbLabel, description);
  }

  private applyIndexableMeta(config: IndexableRouteMetaConfig): void {
    const canonicalUrl = this.buildCanonicalUrl(config.canonicalPath);
    const ogTitle = config.ogTitle ?? config.title;
    const ogDescription = config.ogDescription ?? config.description;
    const twitterTitle = config.twitterTitle ?? ogTitle;
    const twitterDescription = config.twitterDescription ?? config.description;
    const imageUrl = config.imageUrl
      ? this.buildAbsoluteUrl(config.imageUrl)
      : DEFAULT_LAUNCH_OG_IMAGE_URL;
    const imageWidth = config.imageWidth ?? DEFAULT_OG_IMAGE_WIDTH;
    const imageHeight = config.imageHeight ?? DEFAULT_OG_IMAGE_HEIGHT;

    this.title.setTitle(config.title);
    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:title', content: ogTitle });
    this.meta.updateTag({ property: 'og:description', content: ogDescription });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    this.meta.updateTag({ property: 'og:image:width', content: String(imageWidth) });
    this.meta.updateTag({ property: 'og:image:height', content: String(imageHeight) });
    this.meta.updateTag({ property: 'og:image:alt', content: config.imageAlt });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: twitterTitle });
    this.meta.updateTag({ name: 'twitter:description', content: twitterDescription });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });

    this.setCanonical(config.canonicalPath);
  }

  private setHomeJsonLd(description: string): void {
    const jsonLd = {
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

    this.upsertJsonLd(jsonLd);
  }

  private setLancamentosJsonLd(
    description: string,
    lancamentos: readonly LancamentoSummary[],
  ): void {
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          '@id': `${SITE_URL}/lancamentos#collection`,
          url: `${SITE_URL}/lancamentos`,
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
                    url: `${SITE_URL}/lancamentos/${item.slug}`,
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
              item: `${SITE_URL}/lancamentos`,
            },
          ],
        },
      ],
    };

    this.upsertJsonLd(jsonLd);
  }

  private setBairrosJsonLd(description: string, bairros: readonly BairroSummary[]): void {
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          '@id': `${SITE_URL}/bairros#collection`,
          url: `${SITE_URL}/bairros`,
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
                    url: `${SITE_URL}/bairros/${bairro.slug}`,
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
              item: `${SITE_URL}/bairros`,
            },
          ],
        },
      ],
    };

    this.upsertJsonLd(jsonLd);
  }

  private setBairroJsonLd(bairro: BairroGuide, launches: readonly LancamentoSummary[]): void {
    const pageUrl = this.buildCanonicalUrl(`/bairros/${bairro.slug}`);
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
            item: `${SITE_URL}/bairros`,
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
          const launchUrl = this.buildCanonicalUrl(`/lancamentos/${launch.slug}`);
          const imageUrl = this.buildAbsoluteUrl(launch.imagem);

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

    this.upsertJsonLd({
      '@context': 'https://schema.org',
      '@graph': graph,
    });
  }

  private setLegalJsonLd(
    canonicalPath: string,
    pageTitle: string,
    breadcrumbLabel: string,
    description: string,
  ): void {
    const pageUrl = this.buildCanonicalUrl(canonicalPath);

    const jsonLd = {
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

    this.upsertJsonLd(jsonLd);
  }

  private setLaunchJsonLd(item: Lancamento): void {
    const pageUrl = this.buildCanonicalUrl(`/lancamentos/${item.slug}`);
    const imageUrl = this.buildAbsoluteUrl(item.imagem);

    const jsonLd = {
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
              item: `${SITE_URL}/lancamentos`,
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

    this.upsertJsonLd(jsonLd);
  }

  private upsertJsonLd(payload: unknown): void {
    const head = this.document?.head;
    if (!head) {
      return;
    }

    const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
    let scriptEl = this.document.getElementById(JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = this.document.createElement('script');
      scriptEl.type = 'application/ld+json';
      scriptEl.id = JSONLD_SCRIPT_ID;
      head.appendChild(scriptEl);
    }
    scriptEl.textContent = serialized;
  }

  private clearJsonLd(): void {
    this.document?.getElementById(JSONLD_SCRIPT_ID)?.remove();
  }

  private buildAbsoluteUrl(pathOrUrl: string): string {
    const trimmed = pathOrUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${SITE_URL}${normalizedPath}`;
  }

  private buildCanonicalUrl(path: string): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return normalizedPath === '/' ? SITE_URL : `${SITE_URL}${normalizedPath}`;
  }

  private setCanonical(path: string): void {
    const head = this.document?.head;
    if (!head) {
      return;
    }

    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', this.buildCanonicalUrl(path));
  }

  private buildLaunchPageTitle(item: Lancamento): string {
    const suffix = ` | ${SITE_NAME}`;
    const candidates = [
      `${item.nome}, ${item.bairro}, ${item.cidade}${suffix}`,
      item.cidade === 'Belo Horizonte' ? `${item.nome}, ${item.bairro}, BH${suffix}` : '',
      `${item.nome}, ${item.bairro}${suffix}`,
      `${item.nome}${suffix}`,
    ].filter(Boolean);

    const fitting = candidates.find((candidate) => candidate.length <= MAX_SEO_TITLE_LENGTH);
    if (fitting) {
      return fitting;
    }

    const maxPrefixLength = Math.max(1, MAX_SEO_TITLE_LENGTH - suffix.length);
    return `${this.truncateAtWordBoundary(item.nome, maxPrefixLength)}${suffix}`;
  }

  private buildLaunchMetaDescription(item: Lancamento): string {
    const location = `${item.nome} (${item.bairro}, ${item.cidade})`;
    const specs = [item.quartos?.trim(), item.metragem?.trim()].filter(Boolean).join(', ');
    const tagline = item.tagline?.trim().replace(/[.!?]+$/, '') ?? '';

    const fullCta = 'Veja plantas, valores e condições.';
    const shortCta = 'Veja plantas e valores.';
    const whatsappCta = 'Atendimento direto no WhatsApp.';

    const candidates: string[] = [];

    if (tagline && specs) {
      candidates.push(`${location}: ${tagline} — ${specs}. ${fullCta}`);
    }
    if (specs) {
      candidates.push(`${location}: ${specs}. ${fullCta}`);
      candidates.push(`${location}: ${specs}. ${shortCta}`);
      candidates.push(`${location}: ${specs}.`);
    } else if (tagline) {
      candidates.push(`${location}: ${tagline}. ${fullCta}`);
      candidates.push(`${location}: ${tagline}. ${shortCta}`);
      candidates.push(`${location}: ${tagline}.`);
    } else {
      candidates.push(`${location}. ${fullCta} ${whatsappCta}`);
    }

    const fallbackCandidate = candidates[candidates.length - 1] ?? location;
    let chosen =
      candidates.find((candidate) => candidate.length <= MAX_SEO_DESCRIPTION_LENGTH) ??
      this.truncateAtWordBoundary(fallbackCandidate, MAX_SEO_DESCRIPTION_LENGTH);

    if (
      chosen.length < MIN_SEO_DESCRIPTION_LENGTH &&
      chosen.length + 1 + whatsappCta.length <= MAX_SEO_DESCRIPTION_LENGTH
    ) {
      chosen = `${chosen} ${whatsappCta}`;
    }

    return chosen;
  }

  private truncateAtWordBoundary(text: string, maxLength: number): string {
    const normalized = text.trim().replace(/\s+/g, ' ');
    if (normalized.length <= maxLength) {
      return normalized;
    }
    if (maxLength <= 1) {
      return '…';
    }

    const slice = normalized.slice(0, maxLength - 1);
    const lastSpace = slice.lastIndexOf(' ');
    const base =
      normalized[maxLength - 1] === ' ' ? slice : lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
    const cleaned = base.replace(/[\s,;:.—–-]+$/, '');
    return `${cleaned || base}…`;
  }
}
