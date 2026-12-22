import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LAUNCH_JOURNEY_FAQS } from '../components/launches/launch-journey.component';
import { type BairroGuide, type BairroListSummary } from './bairros.data';
import { type Lancamento, type LancamentoListSummary } from './lancamentos.data';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';
import { toAbsoluteUrl } from './url.utils';

const HOME_JSONLD_ID = 'terraco-home-jsonld';
const LANCAMENTOS_JSONLD_ID = 'terraco-lancamentos-jsonld';
const BAIRROS_JSONLD_ID = 'terraco-bairros-jsonld';
const BAIRRO_JSONLD_ID = 'bairro-jsonld';
const LAUNCH_JSONLD_ID = 'launch-jsonld';

const ALL_JSONLD_IDS = [
  HOME_JSONLD_ID,
  LANCAMENTOS_JSONLD_ID,
  BAIRROS_JSONLD_ID,
  BAIRRO_JSONLD_ID,
  LAUNCH_JSONLD_ID,
] as const;

interface PageMetaConfig {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly imageAlt: string;
  readonly socialTitle?: string;
  readonly ogDescription?: string;
  readonly twitterDescription?: string;
  readonly imageUrl?: string;
  readonly imageWidth?: string | number;
  readonly imageHeight?: string | number;
  readonly robots?: string;
  readonly ogUrl?: string;
}

interface CollectionJsonLdConfig {
  readonly scriptId: string;
  readonly path: string;
  readonly collectionName: string;
  readonly breadcrumbLabel: string;
  readonly description: string;
  readonly items: readonly { readonly url: string; readonly name: string }[];
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  updateHomeMeta(): void {
    const pageTitle = `${SITE_NAME} — Seu próximo canto, sem burocracia`;
    const description =
      'Curadoria de lançamentos imobiliários residenciais, com informações claras e atendimento direto no WhatsApp.';

    this.applyPageMeta({
      title: pageTitle,
      description,
      ogDescription:
        'Curadoria de lançamentos imobiliários selecionados, com plantas claras e visita marcada no WhatsApp.',
      twitterDescription:
        'Curadoria de lançamentos imobiliários selecionados, com preço claro e zero enrolação.',
      canonicalPath: '/',
      imageAlt: 'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    });

    this.clearJsonLd(HOME_JSONLD_ID);
    this.setHomeJsonLd(description);
  }

  updateLancamentosMeta(
    lancamentos: readonly LancamentoListSummary[] = [],
    options: { readonly isFiltered?: boolean } = {},
  ): void {
    const description =
      'Lançamentos imobiliários selecionados em Belo Horizonte nos bairros Estoril, Prado, Santa Efigênia e Serrano: studios, 1 e 2 quartos com suíte e áreas de convivência.';

    this.clearJsonLd(LANCAMENTOS_JSONLD_ID);
    this.applyPageMeta({
      title: `Lançamentos | ${SITE_NAME}`,
      description,
      canonicalPath: '/lancamentos',
      imageAlt:
        'Lançamentos imobiliários em Belo Horizonte nos bairros Estoril, Prado, Santa Efigênia e Serrano',
      robots: options.isFiltered ? 'noindex, follow' : 'index, follow',
    });

    this.setCollectionJsonLd({
      scriptId: LANCAMENTOS_JSONLD_ID,
      path: '/lancamentos',
      collectionName: `Lançamentos em Belo Horizonte | ${SITE_NAME}`,
      breadcrumbLabel: 'Lançamentos',
      description,
      items: lancamentos.map((item) => ({
        url: `${SITE_URL}/lancamentos/${item.slug}`,
        name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
      })),
    });
  }

  updateBairrosIndexMeta(bairros: readonly BairroListSummary[]): void {
    const description =
      'Guias completos de bairros em Belo Horizonte: Estoril, Prado, Santa Efigênia, Serrano e Buritis, com mobilidade, rotina e lançamentos disponíveis.';

    this.clearJsonLd(BAIRROS_JSONLD_ID);
    this.applyPageMeta({
      title: `Bairros em Belo Horizonte | ${SITE_NAME}`,
      description,
      canonicalPath: '/bairros',
      imageAlt: `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
    });

    this.setCollectionJsonLd({
      scriptId: BAIRROS_JSONLD_ID,
      path: '/bairros',
      collectionName: `Bairros em Belo Horizonte | ${SITE_NAME}`,
      breadcrumbLabel: 'Bairros',
      description,
      items: bairros.map((bairro) => ({
        url: `${SITE_URL}/bairros/${bairro.slug}`,
        name: `${bairro.nome} (${bairro.regiao}) — ${bairro.cidade}`,
      })),
    });
  }

  updateBairroMeta(bairro: BairroGuide, launches: readonly LancamentoListSummary[] = []): void {
    const pageTitle = bairro.tituloSeo.includes(SITE_NAME)
      ? bairro.tituloSeo
      : `${bairro.tituloSeo} | ${SITE_NAME}`;
    const media = bairro.media;

    this.clearJsonLd(BAIRRO_JSONLD_ID);
    this.applyPageMeta({
      title: pageTitle,
      description: bairro.descricaoSeo,
      canonicalPath: `/bairros/${bairro.slug}`,
      imageUrl: media?.url ? this.buildAbsoluteUrl(media.url) : DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: media?.width,
      imageHeight: media?.height,
      imageAlt:
        media?.alt?.trim() || `Guia do bairro ${bairro.nome}, ${bairro.cidade} — ${SITE_NAME}`,
    });

    this.setBairroJsonLd(bairro, launches);
  }

  clearBairroJsonLd(): void {
    this.document?.getElementById(BAIRRO_JSONLD_ID)?.remove();
  }

  updateLancamentoDetailMeta(item: Lancamento): void {
    const canonicalPath = `/lancamentos/${item.slug}`;
    const pageTitle = `${item.nome}, ${item.bairro}, ${item.cidade} | ${SITE_NAME}`;
    const socialTitle = `${item.nome}, ${item.bairro} | ${SITE_NAME}`;
    const summaryPart = item.tagline?.trim()
      ? item.tagline.trim().replace(/\.$/, '')
      : `${item.quartos}, ${item.metragem}`;
    const description = `${item.nome} no ${item.bairro}, ${item.cidade}: ${summaryPart} (${item.quartos}, ${item.metragem}). Veja plantas, valores de referência e atendimento direto no WhatsApp.`;
    const socialImageUrl = this.buildAbsoluteUrl(item.imagem);

    this.clearJsonLd(LAUNCH_JSONLD_ID);
    this.applyPageMeta({
      title: pageTitle,
      socialTitle,
      description,
      canonicalPath,
      imageUrl: socialImageUrl,
      imageWidth: item.imagemWidth,
      imageHeight: item.imagemHeight,
      imageAlt: item.imagemAlt,
    });

    this.setLaunchJsonLd(item);
  }

  updateCompararMeta(launches: readonly LancamentoListSummary[] = []): void {
    this.clearJsonLd();

    if (launches.length === 0) {
      const pageTitle = `Comparar lançamentos | ${SITE_NAME}`;
      const description = `Compare lançamentos imobiliários em Belo Horizonte lado a lado: dormitórios, metragem, tipologias, vagas e condições no ${SITE_NAME}.`;
      this.applyPageMeta({
        title: pageTitle,
        description,
        canonicalPath: '/comparar',
        imageAlt: `Comparar lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
        robots: 'noindex, follow',
      });
      return;
    }

    const names = launches.map((item) => item.nome);
    const formattedNames =
      names.length === 1
        ? names[0]
        : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
    const pageTitle = `Comparar ${formattedNames} | ${SITE_NAME}`;
    const description = `Compare lado a lado ${formattedNames} em Belo Horizonte: dormitórios, metragem, tipologias, vagas e valores de referência no ${SITE_NAME}.`;
    const primary = launches[0];
    const slugsQuery = launches.map((item) => encodeURIComponent(item.slug)).join(',');

    this.applyPageMeta({
      title: pageTitle,
      socialTitle: pageTitle,
      description,
      canonicalPath: '/comparar',
      ogUrl: `${SITE_URL}/comparar?imoveis=${slugsQuery}`,
      imageUrl: this.buildAbsoluteUrl(primary.imagem),
      imageWidth: primary.imagemWidth,
      imageHeight: primary.imagemHeight,
      imageAlt: primary.imagemAlt || `${primary.nome} — ${SITE_NAME}`,
      robots: 'noindex, follow',
    });
  }

  updateNotFoundMeta(): void {
    this.clearJsonLd();
    this.title.setTitle(`Página não encontrada | ${SITE_NAME}`);
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  updateLegalMeta(kind: 'privacidade' | 'termos'): void {
    this.clearJsonLd();

    const isPrivacy = kind === 'privacidade';
    const canonicalPath = isPrivacy ? '/privacidade' : '/termos';
    const pageTitle = isPrivacy
      ? `Política de Privacidade | ${SITE_NAME}`
      : `Termos de Uso | ${SITE_NAME}`;
    const description = isPrivacy
      ? 'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.'
      : 'Termos de Uso e condições gerais de navegação na plataforma Terraço.';

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath,
      imageAlt: `${pageTitle} — Belo Horizonte`,
    });
  }

  private applyPageMeta(config: PageMetaConfig): void {
    const socialTitle = config.socialTitle ?? config.title;
    const ogDescription = config.ogDescription ?? config.description;
    const twitterDescription = config.twitterDescription ?? config.description;
    const imageUrl = config.imageUrl ?? DEFAULT_LAUNCH_OG_IMAGE_URL;
    const imageWidth = String(config.imageWidth ?? 1024);
    const imageHeight = String(config.imageHeight ?? 614);

    this.title.setTitle(config.title);
    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ name: 'robots', content: config.robots ?? 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({
      property: 'og:url',
      content: config.ogUrl ?? this.buildCanonicalUrl(config.canonicalPath),
    });
    this.meta.updateTag({ property: 'og:title', content: socialTitle });
    this.meta.updateTag({ property: 'og:description', content: ogDescription });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    this.meta.updateTag({ property: 'og:image:width', content: imageWidth });
    this.meta.updateTag({ property: 'og:image:height', content: imageHeight });
    this.meta.updateTag({ property: 'og:image:alt', content: config.imageAlt });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: socialTitle });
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
            addressRegion: 'MG',
            addressCountry: 'BR',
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

    this.upsertJsonLd(HOME_JSONLD_ID, jsonLd);
  }

  private setCollectionJsonLd(config: CollectionJsonLdConfig): void {
    const pageUrl = `${SITE_URL}${config.path}`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          '@id': `${pageUrl}#collection`,
          url: pageUrl,
          name: config.collectionName,
          description: config.description,
          inLanguage: 'pt-BR',
          isPartOf: {
            '@id': `${SITE_URL}/#website`,
          },
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: config.items.length,
            itemListElement: config.items.map((item, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              url: item.url,
              name: item.name,
            })),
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
              name: config.breadcrumbLabel,
              item: pageUrl,
            },
          ],
        },
      ],
    };

    this.upsertJsonLd(config.scriptId, jsonLd);
  }

  private setBairroJsonLd(bairro: BairroGuide, launches: readonly LancamentoListSummary[]): void {
    const pageUrl = `${SITE_URL}/bairros/${bairro.slug}`;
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
        {
          '@type': 'ItemList',
          name: `Lançamentos imobiliários em ${bairro.nome}, ${bairro.cidade}`,
          url: pageUrl,
          numberOfItems: launches.length,
          itemListElement: launches.map((launch, index) => {
            const launchUrl = `${SITE_URL}/lancamentos/${launch.slug}`;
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
        },
      ],
    };

    this.upsertJsonLd(BAIRRO_JSONLD_ID, jsonLd);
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
                  brand: {
                    '@type': 'Organization',
                    name: item.construtora,
                  },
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

    this.upsertJsonLd(LAUNCH_JSONLD_ID, jsonLd);
  }

  private upsertJsonLd(id: string, payload: unknown): void {
    const head = this.document?.head;
    if (!head) {
      return;
    }

    const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
    let scriptEl = this.document.getElementById(id) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = this.document.createElement('script');
      scriptEl.type = 'application/ld+json';
      scriptEl.id = id;
      head.appendChild(scriptEl);
    }
    scriptEl.textContent = serialized;
  }

  private clearJsonLd(exceptId?: string): void {
    for (const id of ALL_JSONLD_IDS) {
      if (id !== exceptId) {
        this.document?.getElementById(id)?.remove();
      }
    }
  }

  private buildAbsoluteUrl(pathOrUrl: string): string {
    return toAbsoluteUrl(SITE_URL, pathOrUrl) ?? `${SITE_URL}/`;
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
}
