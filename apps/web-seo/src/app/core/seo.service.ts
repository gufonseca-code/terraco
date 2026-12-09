import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LAUNCH_JOURNEY_FAQS } from '../components/launches/launch-journey.component';
import { type BairroGuide, type BairroSummary } from './bairros.types';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';

export const JSONLD_SCRIPT_ID = 'terraco-jsonld';

const MAX_SEO_TITLE_LENGTH = 60;
const MIN_SEO_DESCRIPTION_LENGTH = 70;
const MAX_SEO_DESCRIPTION_LENGTH = 160;

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  updateHomeMeta(): void {
    const pageTitle = `${SITE_NAME} — Seu próximo canto, sem burocracia`;
    const description =
      'Curadoria de lançamentos imobiliários residenciais, com informações claras e atendimento direto no WhatsApp.';
    const ogDescription =
      'Curadoria de lançamentos imobiliários selecionados, com plantas claras e visita marcada no WhatsApp.';
    const twitterDescription =
      'Curadoria de lançamentos imobiliários selecionados, com preço claro e zero enrolação.';

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: this.buildCanonicalUrl('/') });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: ogDescription });
    this.meta.updateTag({
      property: 'og:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });
    this.meta.updateTag({ property: 'og:image:width', content: '1024' });
    this.meta.updateTag({ property: 'og:image:height', content: '614' });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: 'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({
      name: 'twitter:description',
      content: twitterDescription,
    });
    this.meta.updateTag({
      name: 'twitter:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });

    this.setCanonical('/');
    this.setHomeJsonLd(description);
  }

  updateLancamentosMeta(lancamentos: readonly LancamentoSummary[] = []): void {
    const pageTitle = `Lançamentos em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Lançamentos imobiliários em Belo Horizonte nos bairros Estoril, Prado, Santa Efigênia e Serrano: studios, 1 e 2 quartos com suíte e lazer completo.';

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: this.buildCanonicalUrl('/lancamentos') });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({
      property: 'og:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });
    this.meta.updateTag({ property: 'og:image:width', content: '1024' });
    this.meta.updateTag({ property: 'og:image:height', content: '614' });
    this.meta.updateTag({
      property: 'og:image:alt',
      content:
        'Lançamentos imobiliários em Belo Horizonte nos bairros Estoril, Prado, Santa Efigênia e Serrano',
    });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({
      name: 'twitter:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });

    this.setCanonical('/lancamentos');
    this.setLancamentosJsonLd(description, lancamentos);
  }

  updateBairrosIndexMeta(bairros: readonly BairroSummary[]): void {
    const pageTitle = `Bairros em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Guias completos de bairros em Belo Horizonte: Estoril, Prado, Santa Efigênia, Serrano e Buritis, com mobilidade, rotina e lançamentos disponíveis.';

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: this.buildCanonicalUrl('/bairros') });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({
      property: 'og:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });
    this.meta.updateTag({ property: 'og:image:width', content: '1024' });
    this.meta.updateTag({ property: 'og:image:height', content: '614' });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
    });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({
      name: 'twitter:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });

    this.setCanonical('/bairros');
    this.setBairrosJsonLd(description, bairros);
  }

  updateBairroMeta(bairro: BairroGuide, launches: readonly LancamentoSummary[] = []): void {
    const canonicalPath = `/bairros/${bairro.slug}`;
    const pageTitle = bairro.tituloSeo.includes(SITE_NAME)
      ? bairro.tituloSeo
      : `${bairro.tituloSeo} | ${SITE_NAME}`;
    const description = bairro.descricaoSeo;
    const mediaUrl = bairro.media?.url?.trim();
    const hasBairroMedia = Boolean(mediaUrl);
    const socialImageUrl = mediaUrl ? this.buildAbsoluteUrl(mediaUrl) : DEFAULT_LAUNCH_OG_IMAGE_URL;
    const socialImageWidth =
      hasBairroMedia && bairro.media?.width && bairro.media.width > 0
        ? String(bairro.media.width)
        : '1024';
    const socialImageHeight =
      hasBairroMedia && bairro.media?.height && bairro.media.height > 0
        ? String(bairro.media.height)
        : '614';
    const socialImageAlt =
      (hasBairroMedia && bairro.media?.alt?.trim()) ||
      `Guia do bairro ${bairro.nome}, ${bairro.cidade} — ${SITE_NAME}`;

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: this.buildCanonicalUrl(canonicalPath) });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({
      property: 'og:image',
      content: socialImageUrl,
    });
    this.meta.updateTag({ property: 'og:image:width', content: socialImageWidth });
    this.meta.updateTag({ property: 'og:image:height', content: socialImageHeight });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: socialImageAlt,
    });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({
      name: 'twitter:image',
      content: socialImageUrl,
    });

    this.setCanonical(canonicalPath);
    this.setBairroJsonLd(bairro, launches);
  }

  updateLancamentoDetailMeta(item: Lancamento): void {
    const canonicalPath = `/lancamentos/${item.slug}`;
    const pageTitle = this.buildLaunchPageTitle(item);
    const socialTitle = `${item.nome}, ${item.bairro} | ${SITE_NAME}`;
    const description = this.buildLaunchMetaDescription(item);
    const socialImageUrl = this.buildAbsoluteUrl(item.imagem);

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: this.buildCanonicalUrl(canonicalPath) });
    this.meta.updateTag({ property: 'og:title', content: socialTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:image', content: socialImageUrl });
    this.meta.updateTag({
      property: 'og:image:width',
      content: String(item.imagemWidth),
    });
    this.meta.updateTag({
      property: 'og:image:height',
      content: String(item.imagemHeight),
    });
    this.meta.updateTag({ property: 'og:image:alt', content: item.imagemAlt });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: socialTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({ name: 'twitter:image', content: socialImageUrl });

    this.setCanonical(canonicalPath);
    this.setLaunchJsonLd(item);
  }

  updateNotFoundMeta(): void {
    this.clearJsonLd();
    this.title.setTitle(`Página não encontrada | ${SITE_NAME}`);
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  updateLegalMeta(kind: 'privacidade' | 'termos'): void {
    const isPrivacy = kind === 'privacidade';
    const canonicalPath = isPrivacy ? '/privacidade' : '/termos';
    const pageTitle = isPrivacy
      ? `Política de Privacidade | ${SITE_NAME}`
      : `Termos de Uso da Plataforma | ${SITE_NAME}`;
    const description = isPrivacy
      ? 'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.'
      : 'Termos de Uso e condições gerais de navegação, transparência de informações e atendimento na plataforma Terraço.';
    const imageAlt = isPrivacy
      ? `Política de Privacidade — ${SITE_NAME}`
      : `Termos de Uso — ${SITE_NAME}`;

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({
      property: 'og:url',
      content: this.buildCanonicalUrl(canonicalPath),
    });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({
      property: 'og:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });
    this.meta.updateTag({ property: 'og:image:width', content: '1024' });
    this.meta.updateTag({ property: 'og:image:height', content: '614' });
    this.meta.updateTag({ property: 'og:image:alt', content: imageAlt });

    this.meta.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.meta.updateTag({ name: 'twitter:title', content: pageTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({
      name: 'twitter:image',
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });

    this.setCanonical(canonicalPath);
    this.setLegalJsonLd(kind, pageTitle, description, canonicalPath);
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
    kind: 'privacidade' | 'termos',
    pageTitle: string,
    description: string,
    canonicalPath: string,
  ): void {
    const pageUrl = this.buildCanonicalUrl(canonicalPath);
    const breadcrumbLabel = kind === 'privacidade' ? 'Política de Privacidade' : 'Termos de Uso';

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
            ...(item.construtora
              ? {
                  additionalProperty: [
                    {
                      '@type': 'PropertyValue',
                      name: 'Construtora',
                      value: item.construtora,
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

    let chosen =
      candidates.find((candidate) => candidate.length <= MAX_SEO_DESCRIPTION_LENGTH) ??
      this.truncateAtWordBoundary(candidates[candidates.length - 1], MAX_SEO_DESCRIPTION_LENGTH);

    if (
      chosen.length < MIN_SEO_DESCRIPTION_LENGTH &&
      chosen.length + 1 + whatsappCta.length <= MAX_SEO_DESCRIPTION_LENGTH
    ) {
      chosen = `${chosen} ${whatsappCta}`;
    }

    return chosen;
  }

  private truncateAtWordBoundary(text: string, maxLength: number): string {
    const normalized = text.trim();
    if (normalized.length <= maxLength) {
      return normalized;
    }
    if (maxLength <= 1) {
      return '…';
    }

    const slice = normalized.slice(0, maxLength - 1);
    const lastSpace = slice.lastIndexOf(' ');
    const base = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
    const cleaned = base.replace(/[\s,;:.—–-]+$/, '');
    return `${cleaned || base}…`;
  }
}
