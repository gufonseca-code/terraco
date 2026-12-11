import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { type BairroGuide, type BairroSummary } from './bairros.types';
import { COMPARISON_QUERY_PARAM } from './favorites.service';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import {
  buildBairroJsonLd,
  buildBairrosJsonLd,
  buildComparisonJsonLd,
  buildHomeJsonLd,
  buildLancamentosJsonLd,
  buildLaunchJsonLd,
  buildLegalJsonLd,
} from './seo-jsonld.builders';
import {
  DEFAULT_LAUNCH_OG_IMAGE_URL,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  SITE_NAME,
} from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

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

interface PageMetaConfig {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly robots?: string;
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

    this.applyPageMeta({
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

    this.upsertJsonLd(buildHomeJsonLd(description));
  }

  updateLancamentosMeta(
    lancamentos: readonly LancamentoSummary[] = [],
    options?: { readonly isFiltered?: boolean },
  ): void {
    const pageTitle = `Lançamentos em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Curadoria de lançamentos imobiliários em Belo Horizonte: studios, 1 e 2 quartos com suíte, plantas claras e atendimento direto no WhatsApp.';

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath: '/lancamentos',
      robots: options?.isFiltered ? 'noindex, follow' : 'index, follow',
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt: `Lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
    });

    this.upsertJsonLd(buildLancamentosJsonLd(description, lancamentos));
  }

  updateBairrosIndexMeta(bairros: readonly BairroSummary[]): void {
    const pageTitle = `Bairros em Belo Horizonte | ${SITE_NAME}`;
    const description =
      'Guias completos de bairros em Belo Horizonte: Estoril, Prado, Santa Efigênia, Serrano e Buritis, com mobilidade, rotina e lançamentos disponíveis.';

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath: '/bairros',
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt: `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
    });

    this.upsertJsonLd(buildBairrosJsonLd(description, bairros));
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

    const socialImage = this.resolveSocialImage([
      {
        url: bairro.media?.ogImage,
        width: bairro.media?.ogImageWidth,
        height: bairro.media?.ogImageHeight,
      },
      {
        url: bairro.media?.url,
        width: bairro.media?.width,
        height: bairro.media?.height,
      },
    ]);
    const socialImageAlt =
      (socialImage.fromCandidate && bairro.media?.alt?.trim()) ||
      `Guia do bairro ${bairro.nome}, ${bairro.cidade} — ${SITE_NAME}`;

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath,
      imageUrl: socialImage.url,
      imageWidth: socialImage.width,
      imageHeight: socialImage.height,
      imageAlt: socialImageAlt,
    });
    this.upsertJsonLd(buildBairroJsonLd(bairro, launches));
  }

  updateLancamentoDetailMeta(item: Lancamento): void {
    const canonicalPath = `/lancamentos/${item.slug}`;
    const pageTitle = this.buildLaunchPageTitle(item);
    const socialTitle = `${item.nome}, ${item.bairro} | ${SITE_NAME}`;
    const description = this.buildLaunchMetaDescription(item);

    const socialImage = this.resolveSocialImage([
      {
        url: item.ogImage,
        width: item.ogImageWidth,
        height: item.ogImageHeight,
      },
      {
        url: item.imagem,
        width: item.imagemWidth,
        height: item.imagemHeight,
      },
    ]);

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath,
      ogTitle: socialTitle,
      twitterTitle: socialTitle,
      imageUrl: socialImage.url,
      imageWidth: socialImage.width,
      imageHeight: socialImage.height,
      imageAlt: item.imagemAlt,
    });

    this.upsertJsonLd(buildLaunchJsonLd(item));
  }

  updateComparisonMeta(launches: readonly Lancamento[], slugs: readonly string[] = []): void {
    const resolvedSlugs =
      launches.length > 0
        ? launches.map((launch) => launch.slug)
        : slugs.map((slug) => slug.trim()).filter(Boolean);
    const encodedSlugs =
      launches.length > 0 ? resolvedSlugs.map((slug) => encodeURIComponent(slug)).join(',') : '';
    const canonicalPath = encodedSlugs
      ? `/comparar?${COMPARISON_QUERY_PARAM}=${encodedSlugs}`
      : '/comparar';

    const socialTitle = this.buildComparisonTitle(launches, false);
    const pageTitle = this.buildComparisonTitle(launches, true);
    const description = this.buildComparisonDescription(launches);

    const firstLaunch = launches[0];
    const socialImage = firstLaunch
      ? this.resolveSocialImage([
          {
            url: firstLaunch.ogImage,
            width: firstLaunch.ogImageWidth,
            height: firstLaunch.ogImageHeight,
          },
          {
            url: firstLaunch.imagem,
            width: firstLaunch.imagemWidth,
            height: firstLaunch.imagemHeight,
          },
        ])
      : {
          url: DEFAULT_LAUNCH_OG_IMAGE_URL,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
          fromCandidate: false,
        };
    const socialImageAlt =
      firstLaunch?.imagemAlt?.trim() ||
      (firstLaunch
        ? `${firstLaunch.nome}, ${firstLaunch.bairro} — ${SITE_NAME}`
        : `Comparativo de lançamentos em Belo Horizonte — ${SITE_NAME}`);

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath,
      robots: 'noindex, follow',
      ogTitle: socialTitle,
      twitterTitle: socialTitle,
      imageUrl: socialImage.url,
      imageWidth: socialImage.width,
      imageHeight: socialImage.height,
      imageAlt: socialImageAlt,
    });

    this.upsertJsonLd(
      buildComparisonJsonLd(launches, buildCanonicalUrl(canonicalPath), {
        title: socialTitle,
        description,
      }),
    );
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
        .querySelectorAll(
          'link[rel="canonical"], link[rel="alternate"][type="text/markdown"], meta[property^="og:"], meta[name^="twitter:"]',
        )
        .forEach((node) => node.remove());
    }
  }

  updateTransientErrorMeta(): void {
    this.clearJsonLd();

    this.title.setTitle(`Instabilidade temporária | ${SITE_NAME}`);
    this.meta.removeTag('name="robots"');

    for (const selector of NOT_FOUND_REMOVED_META_SELECTORS) {
      this.meta.removeTag(selector);
    }

    const head = this.document?.head;
    if (head) {
      head
        .querySelectorAll(
          'link[rel="canonical"], link[rel="alternate"][type="text/markdown"], meta[property^="og:"], meta[name^="twitter:"]',
        )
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

    this.applyPageMeta({
      title: pageTitle,
      description,
      canonicalPath,
      imageUrl: DEFAULT_LAUNCH_OG_IMAGE_URL,
      imageWidth: DEFAULT_OG_IMAGE_WIDTH,
      imageHeight: DEFAULT_OG_IMAGE_HEIGHT,
      imageAlt,
    });

    this.upsertJsonLd(buildLegalJsonLd(canonicalPath, pageTitle, breadcrumbLabel, description));
  }

  private applyPageMeta(config: PageMetaConfig): void {
    const canonicalUrl = buildCanonicalUrl(config.canonicalPath);
    const ogTitle = config.ogTitle ?? config.title;
    const ogDescription = config.ogDescription ?? config.description;
    const twitterTitle = config.twitterTitle ?? ogTitle;
    const twitterDescription = config.twitterDescription ?? config.description;
    const imageUrl =
      (config.imageUrl && toAbsoluteUrl(config.imageUrl)) || DEFAULT_LAUNCH_OG_IMAGE_URL;
    const imageType = this.inferImageMimeType(imageUrl);
    const imageWidth = config.imageWidth ?? DEFAULT_OG_IMAGE_WIDTH;
    const imageHeight = config.imageHeight ?? DEFAULT_OG_IMAGE_HEIGHT;

    this.title.setTitle(config.title);
    this.meta.updateTag({ name: 'description', content: config.description });
    this.meta.updateTag({ name: 'robots', content: config.robots ?? 'index, follow' });

    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:url', content: canonicalUrl });
    this.meta.updateTag({ property: 'og:title', content: ogTitle });
    this.meta.updateTag({ property: 'og:description', content: ogDescription });
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    if (imageType) {
      this.meta.updateTag({ property: 'og:image:type', content: imageType });
    } else {
      this.meta.removeTag('property="og:image:type"');
    }
    this.meta.updateTag({ property: 'og:image:width', content: String(imageWidth) });
    this.meta.updateTag({ property: 'og:image:height', content: String(imageHeight) });
    this.meta.updateTag({ property: 'og:image:alt', content: config.imageAlt });

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: twitterTitle });
    this.meta.updateTag({ name: 'twitter:description', content: twitterDescription });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });
    this.meta.updateTag({ name: 'twitter:image:alt', content: config.imageAlt });

    this.setCanonical(config.canonicalPath);
  }

  private resolveSocialImage(
    candidates: readonly {
      readonly url?: string;
      readonly width?: number;
      readonly height?: number;
    }[],
  ): {
    readonly url: string;
    readonly width: number;
    readonly height: number;
    readonly fromCandidate: boolean;
  } {
    for (const candidate of candidates) {
      const trimmed = candidate.url?.trim();
      if (!trimmed) {
        continue;
      }
      const absoluteUrl = toAbsoluteUrl(trimmed);
      if (!absoluteUrl || !this.inferImageMimeType(absoluteUrl)) {
        continue;
      }
      return {
        url: absoluteUrl,
        width:
          typeof candidate.width === 'number' &&
          Number.isFinite(candidate.width) &&
          candidate.width > 0
            ? candidate.width
            : DEFAULT_OG_IMAGE_WIDTH,
        height:
          typeof candidate.height === 'number' &&
          Number.isFinite(candidate.height) &&
          candidate.height > 0
            ? candidate.height
            : DEFAULT_OG_IMAGE_HEIGHT,
        fromCandidate: true,
      };
    }

    return {
      url: DEFAULT_LAUNCH_OG_IMAGE_URL,
      width: DEFAULT_OG_IMAGE_WIDTH,
      height: DEFAULT_OG_IMAGE_HEIGHT,
      fromCandidate: false,
    };
  }

  private inferImageMimeType(imageUrl: string): 'image/jpeg' | 'image/png' | null {
    const cleanUrl = imageUrl.split(/[?#]/, 1)[0]?.toLowerCase() ?? '';
    if (cleanUrl.endsWith('.jpg') || cleanUrl.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
    if (cleanUrl.endsWith('.png')) {
      return 'image/png';
    }
    return null;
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
    link.setAttribute('href', buildCanonicalUrl(path));

    let markdownLink = head.querySelector<HTMLLinkElement>(
      'link[rel="alternate"][type="text/markdown"]',
    );
    if (!markdownLink) {
      markdownLink = this.document.createElement('link');
      markdownLink.setAttribute('rel', 'alternate');
      markdownLink.setAttribute('type', 'text/markdown');
      head.appendChild(markdownLink);
    }
    markdownLink.setAttribute('href', buildCanonicalUrl(this.buildMarkdownAlternatePath(path)));
  }

  private buildMarkdownAlternatePath(path: string): string {
    const trimmed = path.trim();
    const queryIndex = trimmed.indexOf('?');
    const rawPathname = (queryIndex === -1 ? trimmed : trimmed.slice(0, queryIndex)) || '/';
    const query = queryIndex === -1 ? '' : trimmed.slice(queryIndex);
    const normalizedPathname = rawPathname.startsWith('/') ? rawPathname : `/${rawPathname}`;
    const stripped =
      normalizedPathname.length > 1 ? normalizedPathname.replace(/\/+$/, '') : normalizedPathname;
    const mdPathname = stripped === '/' ? '/index.md' : `${stripped}.md`;
    return `${mdPathname}${query}`;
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

  private buildComparisonTitle(launches: readonly Lancamento[], enforceMaxLength: boolean): string {
    const suffix = ` | ${SITE_NAME}`;
    if (launches.length === 0) {
      return `Comparar lançamentos em Belo Horizonte${suffix}`;
    }

    if (launches.length === 1 && launches[0]) {
      const full = `Comparativo: ${launches[0].nome}, ${launches[0].bairro}${suffix}`;
      if (!enforceMaxLength || full.length <= MAX_SEO_TITLE_LENGTH) {
        return full;
      }
      const compact = `Comparar ${launches[0].nome}${suffix}`;
      if (compact.length <= MAX_SEO_TITLE_LENGTH) {
        return compact;
      }
      const maxPrefix = Math.max(1, MAX_SEO_TITLE_LENGTH - suffix.length);
      return `${this.truncateAtWordBoundary(`Comparar ${launches[0].nome}`, maxPrefix)}${suffix}`;
    }

    const separator = launches.length === 2 ? ' vs ' : ', ';
    const names = launches.map((launch) => launch.nome).join(separator);
    const full = `Comparar ${names}${suffix}`;
    if (!enforceMaxLength || full.length <= MAX_SEO_TITLE_LENGTH) {
      return full;
    }

    const maxPrefix = Math.max(1, MAX_SEO_TITLE_LENGTH - suffix.length);
    return `${this.truncateAtWordBoundary(`Comparar ${names}`, maxPrefix)}${suffix}`;
  }

  private buildComparisonDescription(launches: readonly Lancamento[]): string {
    if (launches.length === 0) {
      return 'Compare lançamentos imobiliários em Belo Horizonte lado a lado: metragem, dormitórios, vagas, previsão de entrega e condições especiais.';
    }

    if (launches.length === 1 && launches[0]) {
      const item = launches[0];
      const text = `Veja ficha técnica, metragem (${item.metragem}), entrega e diferenciais de ${item.nome} no bairro ${item.bairro}, Belo Horizonte.`;
      return this.truncateAtWordBoundary(text, MAX_SEO_DESCRIPTION_LENGTH);
    }

    const names = launches.map((launch) => launch.nome).join(', ');
    const text = `Compare lado a lado ${names} em Belo Horizonte: bairros, metragem, dormitórios, vagas, previsão de entrega, valores e diferenciais.`;
    return this.truncateAtWordBoundary(text, MAX_SEO_DESCRIPTION_LENGTH);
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
