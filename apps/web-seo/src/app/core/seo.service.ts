import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LAUNCH_JOURNEY_FAQS } from '../components/launches/launch-journey.component';
import { BairroGuide } from './bairros.data';
import { normalizeSearchText } from './format.utils';
import { type Lancamento, type LaunchFloorPlan } from './lancamentos.data';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';

const HOME_JSONLD_ID = 'terraco-home-jsonld';
const LANCAMENTOS_JSONLD_ID = 'terraco-lancamentos-jsonld';
const BAIRROS_JSONLD_ID = 'terraco-bairros-jsonld';
const LAUNCH_JSONLD_ID = 'launch-jsonld';

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;

export function normalizeIsoDate(value: string | null | undefined): string | undefined {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || !ISO_DATE_PATTERN.test(trimmed)) {
    return undefined;
  }
  return Number.isNaN(Date.parse(trimmed)) ? undefined : trimmed;
}

export function buildOrganizationNode(description?: string): Record<string, unknown> {
  const trimmedDescription = description?.trim();
  return {
    '@type': 'RealEstateAgent',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    image: DEFAULT_LAUNCH_OG_IMAGE_URL,
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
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
  };
}

export function buildWebsiteNode(): Record<string, unknown> {
  return {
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
  };
}

function parseAreaRange(metragem: string | undefined): {
  minArea: number | null;
  maxArea: number | null;
} {
  if (!metragem) {
    return { minArea: null, maxArea: null };
  }
  const matches = metragem.match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length === 0) {
    return { minArea: null, maxArea: null };
  }
  const values = matches
    .map((token) => Number.parseFloat(token.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (values.length === 0) {
    return { minArea: null, maxArea: null };
  }
  return {
    minArea: Math.min(...values),
    maxArea: Math.max(...values),
  };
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

function parseLaunchBedrooms(
  quartos: string | undefined,
): number | Record<string, unknown> | undefined {
  const normalized = normalizeSearchText(quartos ?? '');
  if (!normalized) {
    return undefined;
  }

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

function buildFloorPlanNode(
  planta: LaunchFloorPlan,
  resolveAbsoluteUrl: (pathOrUrl: string) => string,
): Record<string, unknown> {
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
  const imageUrl = planta.imagem?.trim() ? resolveAbsoluteUrl(planta.imagem.trim()) : undefined;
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

function buildSummaryFloorPlanNode(
  item: Lancamento,
  floorSize: Record<string, unknown>,
  numberOfBedrooms: number | Record<string, unknown> | undefined,
): Record<string, unknown> {
  const descriptionParts = [
    item.tipologias?.trim(),
    item.quartos?.trim(),
    item.metragem?.trim(),
  ].filter((part): part is string => Boolean(part));
  const summaryName = item.tipologias?.trim()
    ? `Plantas ${item.nome} — ${item.tipologias.trim()}`
    : `Plantas ${item.nome}`;

  return {
    '@type': 'FloorPlan',
    name: summaryName,
    ...(descriptionParts.length > 0 ? { description: descriptionParts.join(', ') } : {}),
    floorSize,
    ...(numberOfBedrooms !== undefined ? { numberOfBedrooms } : {}),
  };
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
    this.removeLancamentosJsonLd();
    this.removeBairrosJsonLd();
    this.removeLaunchJsonLd();
    this.setHomeJsonLd(description);
  }

  updateLancamentosMeta(lancamentos: readonly Lancamento[] = []): void {
    this.removeHomeJsonLd();
    this.removeBairrosJsonLd();
    this.removeLaunchJsonLd();
    const pageTitle = `Lançamentos | ${SITE_NAME}`;
    const description =
      'Lançamentos imobiliários selecionados em Belo Horizonte nos bairros Estoril, Prado, Santa Efigênia e Serrano: studios, 1 e 2 quartos com suíte e áreas de convivência.';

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

  updateBairrosIndexMeta(bairros: readonly BairroGuide[]): void {
    this.removeHomeJsonLd();
    this.removeLancamentosJsonLd();
    this.removeLaunchJsonLd();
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

  updateBairroMeta(bairro: BairroGuide): void {
    this.removeHomeJsonLd();
    this.removeLancamentosJsonLd();
    this.removeBairrosJsonLd();
    this.removeLaunchJsonLd();
    const canonicalPath = `/bairros/${bairro.slug}`;
    const pageTitle = bairro.tituloSeo.includes(SITE_NAME)
      ? bairro.tituloSeo
      : `${bairro.tituloSeo} | ${SITE_NAME}`;
    const description = bairro.descricaoSeo;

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
      content: DEFAULT_LAUNCH_OG_IMAGE_URL,
    });
    this.meta.updateTag({ property: 'og:image:width', content: '1024' });
    this.meta.updateTag({ property: 'og:image:height', content: '614' });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: `Guia do bairro ${bairro.nome}, ${bairro.cidade} — ${SITE_NAME}`,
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

    this.setCanonical(canonicalPath);
  }

  updateLancamentoDetailMeta(item: Lancamento): void {
    this.removeHomeJsonLd();
    this.removeLancamentosJsonLd();
    this.removeBairrosJsonLd();
    const canonicalPath = `/lancamentos/${item.slug}`;
    const pageTitle = `${item.nome}, ${item.bairro}, ${item.cidade} | ${SITE_NAME}`;
    const socialTitle = `${item.nome}, ${item.bairro} | ${SITE_NAME}`;
    const summaryPart = item.tagline?.trim()
      ? item.tagline.trim().replace(/\.$/, '')
      : `${item.quartos}, ${item.metragem}`;
    const description = `${item.nome} no ${item.bairro}, ${item.cidade}: ${summaryPart} (${item.quartos}, ${item.metragem}). Veja plantas, valores e condições abertas na página.`;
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
    this.removeHomeJsonLd();
    this.removeLancamentosJsonLd();
    this.removeBairrosJsonLd();
    this.removeLaunchJsonLd();
    this.title.setTitle(`Página não encontrada | ${SITE_NAME}`);
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  updateLegalMeta(kind: 'privacidade' | 'termos'): void {
    this.removeHomeJsonLd();
    this.removeLancamentosJsonLd();
    this.removeBairrosJsonLd();
    this.removeLaunchJsonLd();

    const isPrivacy = kind === 'privacidade';
    const canonicalPath = isPrivacy ? '/privacidade' : '/termos';
    const pageTitle = isPrivacy
      ? `Política de Privacidade | ${SITE_NAME}`
      : `Termos de Uso | ${SITE_NAME}`;
    const description = isPrivacy
      ? 'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.'
      : 'Termos de Uso e condições gerais de navegação na plataforma Terraço.';

    this.title.setTitle(pageTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });
    this.meta.updateTag({
      property: 'og:url',
      content: this.buildCanonicalUrl(canonicalPath),
    });
    this.meta.updateTag({ property: 'og:title', content: pageTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.setCanonical(canonicalPath);
  }

  private setHomeJsonLd(description: string): void {
    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [buildOrganizationNode(description), buildWebsiteNode()],
    };

    this.upsertJsonLd(HOME_JSONLD_ID, jsonLd);
  }

  private setLancamentosJsonLd(description: string, lancamentos: readonly Lancamento[]): void {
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
            '@id': WEBSITE_ID,
          },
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
        buildOrganizationNode(),
        buildWebsiteNode(),
      ],
    };

    this.upsertJsonLd(LANCAMENTOS_JSONLD_ID, jsonLd);
  }

  private setBairrosJsonLd(description: string, bairros: readonly BairroGuide[]): void {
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
            '@id': WEBSITE_ID,
          },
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
        buildOrganizationNode(),
        buildWebsiteNode(),
      ],
    };

    this.upsertJsonLd(BAIRROS_JSONLD_ID, jsonLd);
  }

  private setLaunchJsonLd(item: Lancamento): void {
    const pageUrl = this.buildCanonicalUrl(`/lancamentos/${item.slug}`);
    const imageUrl = this.buildAbsoluteUrl(item.imagem);
    const dateModified = normalizeIsoDate(item.updatedAt);
    const datePosted = normalizeIsoDate(item.publishedAt);
    const summaryFloorSize = buildFloorPlanSize(item.metragem);
    const numberOfBedrooms = parseLaunchBedrooms(item.quartos);
    const accommodationFloorPlan =
      Array.isArray(item.plantas) && item.plantas.length > 0
        ? item.plantas.map((planta) =>
            buildFloorPlanNode(planta, (pathOrUrl) => this.buildAbsoluteUrl(pathOrUrl)),
          )
        : summaryFloorSize
          ? [buildSummaryFloorPlanNode(item, summaryFloorSize, numberOfBedrooms)]
          : undefined;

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
          ...(datePosted ? { datePosted } : {}),
          ...(dateModified ? { dateModified } : {}),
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
            ...(accommodationFloorPlan ? { accommodationFloorPlan } : {}),
            amenityFeature: item.diferenciais.map((diferencial) => ({
              '@type': 'LocationFeatureSpecification',
              name: diferencial,
              value: true,
            })),
          },
          provider: {
            '@id': ORGANIZATION_ID,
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
        buildOrganizationNode(),
        buildWebsiteNode(),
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

  private removeHomeJsonLd(): void {
    this.document?.getElementById(HOME_JSONLD_ID)?.remove();
  }

  private removeLancamentosJsonLd(): void {
    this.document?.getElementById(LANCAMENTOS_JSONLD_ID)?.remove();
  }

  private removeBairrosJsonLd(): void {
    this.document?.getElementById(BAIRROS_JSONLD_ID)?.remove();
  }

  private removeLaunchJsonLd(): void {
    this.document?.getElementById(LAUNCH_JSONLD_ID)?.remove();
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
}
