import { DOCUMENT, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { JSONLD_SCRIPT_ID, SeoService } from './seo.service';
import {
  DEFAULT_LAUNCH_OG_IMAGE_URL,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  ORGANIZATION_ID,
  SITE_NAME,
  SITE_URL,
  WEBSITE_ID,
} from './site.config';

const MIN_TITLE_LENGTH = 30;
const MAX_TITLE_LENGTH = 60;
const MIN_DESCRIPTION_LENGTH = 70;
const MAX_DESCRIPTION_LENGTH = 160;

describe('SeoService', () => {
  let service: SeoService;
  let meta: Meta;
  let title: Title;
  let document: Document;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
    document = TestBed.inject(DOCUMENT);
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((el) => el.remove());
  });

  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((el) => el.remove());
  });

  function getJsonLdScripts(): HTMLScriptElement[] {
    return Array.from(
      document.head.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'),
    );
  }

  function getSingleJsonLdGraph(): Record<string, unknown>[] {
    const scripts = getJsonLdScripts();
    expect(scripts).toHaveLength(1);
    const script = scripts[0];
    if (!script) {
      throw new Error('Expected a single JSON-LD script element');
    }
    expect(script.id).toBe(JSONLD_SCRIPT_ID);
    const parsed = JSON.parse(script.textContent ?? '{}') as {
      '@context'?: string;
      '@graph'?: Record<string, unknown>[];
    };
    expect(parsed['@context']).toBe('https://schema.org');
    expect(Array.isArray(parsed['@graph'])).toBe(true);
    return parsed['@graph'] ?? [];
  }
  function getMetaContent(selector: string): string | null {
    return meta.getTag(selector)?.content ?? null;
  }

  function getMetaDescription(): string {
    return getMetaContent('name="description"') ?? '';
  }

  function getCanonicalHref(): string | null {
    return document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null;
  }

  function expectSeoBounds(routeLabel: string): void {
    const pageTitle = title.getTitle();
    const description = getMetaDescription();

    expect(
      pageTitle.length,
      `${routeLabel}: title "${pageTitle}" (${pageTitle.length} chars) should be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH}`,
    ).toBeGreaterThanOrEqual(MIN_TITLE_LENGTH);
    expect(
      pageTitle.length,
      `${routeLabel}: title "${pageTitle}" (${pageTitle.length} chars) should be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH}`,
    ).toBeLessThanOrEqual(MAX_TITLE_LENGTH);

    expect(
      description.length,
      `${routeLabel}: description "${description}" (${description.length} chars) should be between ${MIN_DESCRIPTION_LENGTH} and ${MAX_DESCRIPTION_LENGTH}`,
    ).toBeGreaterThanOrEqual(MIN_DESCRIPTION_LENGTH);
    expect(
      description.length,
      `${routeLabel}: description "${description}" (${description.length} chars) should be between ${MIN_DESCRIPTION_LENGTH} and ${MAX_DESCRIPTION_LENGTH}`,
    ).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
  }

  describe('SEO title and description length bounds', () => {
    it('keeps static sitemap routes within SEO title and description bounds', () => {
      service.updateHomeMeta();
      expectSeoBounds('/');

      service.updateLancamentosMeta(LANCAMENTOS);
      expectSeoBounds('/lancamentos');

      service.updateBairrosIndexMeta(BAIRROS_BH);
      expectSeoBounds('/bairros');

      service.updateLegalMeta('privacidade');
      expectSeoBounds('/privacidade');

      service.updateLegalMeta('termos');
      expectSeoBounds('/termos');
    });

    it('keeps all launch detail routes within SEO title and description bounds', () => {
      expect(LANCAMENTOS.length).toBeGreaterThan(0);

      for (const lancamento of LANCAMENTOS) {
        service.updateLancamentoDetailMeta(lancamento);
        expectSeoBounds(`/lancamentos/${lancamento.slug}`);
      }
    });

    it('keeps dynamic launch descriptions within bounds without mid-word truncation', () => {
      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const longLaunch: Lancamento = {
        ...baseLaunch,
        slug: 'residencial-mirante-das-alterosas-premium',
        nome: 'Residencial Mirante das Alterosas Exclusive Collection',
        bairro: 'Belvedere',
        tagline:
          'Apartamentos de alto padrão com vista definitiva para a Serra do Curral e lazer completo',
        quartos:
          'Apartamentos amplos de 3 e 4 quartos com suíte master, closet e varanda gourmet integrada',
        metragem: '148,50 a 295,80 m² privativos com até 4 vagas livres na garagem',
      };

      service.updateLancamentoDetailMeta(longLaunch);
      expectSeoBounds(`/lancamentos/${longLaunch.slug}`);

      const description = getMetaDescription();
      expect(description.endsWith('…')).toBe(true);
      const beforeEllipsis = description.slice(0, -1);
      const lastWord = beforeEllipsis.split(/\s+/).at(-1) ?? '';
      expect(
        `${longLaunch.nome} (${longLaunch.bairro}, ${longLaunch.cidade}): ${longLaunch.quartos}, ${longLaunch.metragem}.`,
      ).toMatch(new RegExp(`\\b${lastWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
    });

    it('keeps all neighborhood detail routes within SEO title and description bounds', () => {
      expect(BAIRROS_BH.length).toBeGreaterThan(0);

      for (const bairro of BAIRROS_BH) {
        service.updateBairroMeta(bairro);
        expectSeoBounds(`/bairros/${bairro.slug}`);
      }
    });

    it('includes Belo Horizonte local keywords across all commercial routes', () => {
      service.updateHomeMeta();
      expect(title.getTitle()).toContain('Belo Horizonte');
      expect(getMetaDescription()).toContain('Belo Horizonte');
      expect(getMetaContent('property="og:description"')).toContain('Belo Horizonte');
      expect(getMetaContent('name="twitter:description"')).toContain('Belo Horizonte');

      service.updateLancamentosMeta(LANCAMENTOS);
      expect(title.getTitle()).toBe(`Lançamentos em Belo Horizonte | ${SITE_NAME}`);
      expect(getMetaDescription()).toContain('Belo Horizonte');
      expect(getMetaDescription()).not.toContain('Estoril, Prado, Santa Efigênia e Serrano');
      expect(getMetaContent('property="og:image:alt"')).not.toContain(
        'Estoril, Prado, Santa Efigênia e Serrano',
      );

      service.updateBairrosIndexMeta(BAIRROS_BH);
      expect(title.getTitle()).toContain('Belo Horizonte');
      expect(getMetaDescription()).toContain('Belo Horizonte');

      for (const lancamento of LANCAMENTOS) {
        service.updateLancamentoDetailMeta(lancamento);
        expect(getMetaDescription()).toContain('Belo Horizonte');
      }

      for (const bairro of BAIRROS_BH) {
        service.updateBairroMeta(bairro);
        expect(title.getTitle()).toContain('Belo Horizonte');
      }

      const prado = BAIRROS_BH.find((bairro) => bairro.slug === 'prado');
      expect(prado).toBeDefined();
      service.updateBairroMeta(prado!);
      expect(getMetaDescription()).toContain('Belo Horizonte');
    });

    it('clamps over-long Firestore neighborhood descriptions at a word boundary without trailing punctuation', () => {
      const baseBairro = BAIRROS_BH[1];
      if (!baseBairro) {
        throw new Error('Expected BAIRROS_BH[1] fixture');
      }
      const longBairro: BairroGuide = {
        ...baseBairro,
        descricaoSeo:
          'Guia completo do bairro Prado em Belo Horizonte: acesso rápido ao Centro, Av. Francisco Sá, Contorno, Amazonas, hospitais de referência, escolas tradicionais, comércio variado e studios compactos em pré-lançamento.',
      };

      service.updateBairroMeta(longBairro);
      expectSeoBounds(`/bairros/${longBairro.slug}`);

      const description = getMetaDescription();
      expect(description.endsWith('…')).toBe(true);
      const beforeEllipsis = description.slice(0, -1);
      expect(beforeEllipsis).not.toMatch(/[\s,;:.—–-]$/);
      const lastWord = beforeEllipsis.split(/\s+/).at(-1) ?? '';
      expect(longBairro.descricaoSeo).toMatch(
        new RegExp(`\\b${lastWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
      );
      expect(getMetaContent('property="og:description"')).toBe(description);
      expect(getMetaContent('name="twitter:description"')).toBe(description);
    });
  });

  describe('indexable route metadata', () => {
    it('sets complete Open Graph, Twitter, robots, and canonical tags for /', () => {
      service.updateHomeMeta();

      const expectedTitle = `${SITE_NAME} — Lançamentos Imobiliários em Belo Horizonte`;
      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/`);

      expect(getMetaContent('property="og:type"')).toBe('website');
      expect(getMetaContent('property="og:locale"')).toBe('pt_BR');
      expect(getMetaContent('property="og:site_name"')).toBe(SITE_NAME);
      expect(getMetaContent('property="og:url"')).toBe(SITE_URL);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(
        'Curadoria de lançamentos imobiliários em Belo Horizonte, com plantas claras e visita marcada no WhatsApp.',
      );
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
      );

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(
        'Curadoria de lançamentos imobiliários em Belo Horizonte, com preço claro e zero enrolação.',
      );
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(
        'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
      );
    });

    it('sets complete Open Graph, Twitter, robots, and canonical tags for /lancamentos', () => {
      service.updateLancamentosMeta(LANCAMENTOS);

      const expectedTitle = `Lançamentos em Belo Horizonte | ${SITE_NAME}`;
      const expectedDescription =
        'Curadoria de lançamentos imobiliários em Belo Horizonte: studios, 1 e 2 quartos com suíte, plantas claras e atendimento direto no WhatsApp.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos`);

      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/lancamentos`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(
        `Lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
      );
    });

    it('sets robots to noindex, follow while preserving canonical /lancamentos and SearchResultsPage JSON-LD when catalog is filtered', () => {
      const estorilLaunches = LANCAMENTOS.filter((item) => item.bairro === 'Estoril');
      expect(estorilLaunches.length).toBeGreaterThan(0);
      expect(estorilLaunches.length).toBeLessThan(LANCAMENTOS.length);

      service.updateLancamentosMeta(estorilLaunches, { isFiltered: true });

      expect(getMetaContent('name="robots"')).toBe('noindex, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos`);

      const graph = getSingleJsonLdGraph();
      const searchPage = graph.find((node) => node['@type'] === 'SearchResultsPage');
      expect(searchPage).toBeDefined();
      expect(graph.find((node) => node['@type'] === 'CollectionPage')).toBeUndefined();
      expect(searchPage?.['name']).toBe(
        `Resultados de busca: Lançamentos em Belo Horizonte | ${SITE_NAME}`,
      );
      expect(searchPage?.['description']).not.toBe(getMetaDescription());
      expect(searchPage?.['mainEntity']).toMatchObject({
        '@type': 'ItemList',
        numberOfItems: estorilLaunches.length,
      });
      const firstListItem = (
        (searchPage?.['mainEntity'] as Record<string, unknown>)['itemListElement'] as Record<
          string,
          unknown
        >[]
      )[0];
      expect(firstListItem?.['item']).toMatchObject({
        '@type': 'RealEstateListing',
        provider: { '@id': ORGANIZATION_ID },
      });
      expect(graph.find((node) => node['@id'] === ORGANIZATION_ID)).toBeDefined();
      expect(graph.find((node) => node['@id'] === WEBSITE_ID)).toBeDefined();

      service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: false });
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      const unfilteredGraph = getSingleJsonLdGraph();
      expect(unfilteredGraph.find((node) => node['@type'] === 'CollectionPage')).toBeDefined();
      expect(unfilteredGraph.find((node) => node['@type'] === 'SearchResultsPage')).toBeUndefined();
    });

    it('sets complete Open Graph, Twitter, robots, and canonical tags for /bairros', () => {
      service.updateBairrosIndexMeta(BAIRROS_BH);

      const expectedTitle = `Bairros em Belo Horizonte | ${SITE_NAME}`;
      const expectedDescription =
        'Guias completos de bairros em Belo Horizonte: Estoril, Prado, Santa Efigênia, Serrano e Buritis, com mobilidade, rotina e lançamentos disponíveis.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/bairros`);

      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/bairros`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(
        `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
      );
    });

    it.each(LANCAMENTOS)(
      'sets 1200x630 JPEG Open Graph and Twitter tags for /lancamentos/$slug',
      (lancamento) => {
        service.updateLancamentoDetailMeta(lancamento);

        const expectedSocialTitle = `${lancamento.nome}, ${lancamento.bairro} | ${SITE_NAME}`;
        const expectedOgImageUrl = `${SITE_URL}${lancamento.ogImage!}`;

        expect(getMetaContent('name="robots"')).toBe('index, follow');
        expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos/${lancamento.slug}`);
        expect(getMetaContent('property="og:url"')).toBe(
          `${SITE_URL}/lancamentos/${lancamento.slug}`,
        );
        expect(getMetaContent('property="og:title"')).toBe(expectedSocialTitle);
        expect(getMetaContent('property="og:image"')).toBe(expectedOgImageUrl);
        expect(getMetaContent('property="og:image"')).toMatch(/\.jpg$/);
        expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
        expect(getMetaContent('property="og:image:width"')).toBe('1200');
        expect(getMetaContent('property="og:image:height"')).toBe('630');
        expect(getMetaContent('property="og:image:alt"')).toBe(lancamento.imagemAlt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(expectedSocialTitle);
        expect(getMetaContent('name="twitter:description"')).toBe(getMetaDescription());
        expect(getMetaContent('name="twitter:image"')).toBe(expectedOgImageUrl);
        expect(getMetaContent('name="twitter:image:alt"')).toBe(lancamento.imagemAlt);
      },
    );

    it('falls back to DEFAULT_LAUNCH_OG_IMAGE_URL (1200x630) instead of a .webp cover when launch ogImage is missing', () => {
      const baseLaunch = LANCAMENTOS[0]!;
      const launchWithoutOg: Lancamento = {
        ...baseLaunch,
        ogImage: undefined,
        ogImageWidth: undefined,
        ogImageHeight: undefined,
        imagem: '/images/lancamentos/prime-view/cover.webp',
        imagemWidth: 800,
        imagemHeight: 480,
      };

      service.updateLancamentoDetailMeta(launchWithoutOg);

      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(launchWithoutOg.imagemAlt);
    });

    it('infers image/png for PNG social images', () => {
      const baseLaunch = LANCAMENTOS[0]!;
      const pngLaunch: Lancamento = {
        ...baseLaunch,
        ogImage: 'https://cdn.example.com/launches/prime-view.png?v=1',
        ogImageWidth: 1200,
        ogImageHeight: 630,
      };

      service.updateLancamentoDetailMeta(pngLaunch);

      expect(getMetaContent('property="og:image"')).toBe(
        'https://cdn.example.com/launches/prime-view.png?v=1',
      );
      expect(getMetaContent('property="og:image:type"')).toBe('image/png');
    });
  });

  describe('updateLegalMeta', () => {
    it('sets complete Open Graph and Twitter tags for /privacidade, overwriting stale homepage defaults', () => {
      service.updateHomeMeta();
      service.updateLegalMeta('privacidade');

      const expectedTitle = `Política de Privacidade | ${SITE_NAME}`;
      const expectedDescription =
        'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/privacidade`);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/privacidade`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Política de Privacidade — ${SITE_NAME}`,
      );
      expect(getMetaContent('property="og:image:alt"')).not.toContain('Prime View');

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(
        `Política de Privacidade — ${SITE_NAME}`,
      );
    });

    it('sets complete Open Graph and Twitter tags for /termos, overwriting stale homepage defaults', () => {
      service.updateHomeMeta();
      service.updateLegalMeta('termos');

      const expectedTitle = `Termos de Uso da Plataforma | ${SITE_NAME}`;
      const expectedDescription =
        'Termos de Uso e condições gerais de navegação, transparência de informações e atendimento na plataforma Terraço.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('name="robots"')).toBe('index, follow');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/termos`);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/termos`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(`Termos de Uso — ${SITE_NAME}`);
      expect(getMetaContent('property="og:image:alt"')).not.toContain('Prime View');

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(`Termos de Uso — ${SITE_NAME}`);
    });
  });

  describe('updateBairroMeta', () => {
    it.each(BAIRROS_BH)(
      'uses neighborhood-specific 1200x630 JPEG URL, dimensions, and alt for /bairros/$slug',
      (bairro) => {
        service.updateBairroMeta(bairro);

        const expectedImageUrl = `${SITE_URL}${bairro.media!.ogImage!}`;

        expect(getMetaContent('name="robots"')).toBe('index, follow');
        expect(getCanonicalHref()).toBe(`${SITE_URL}/bairros/${bairro.slug}`);
        expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/bairros/${bairro.slug}`);
        expect(getMetaContent('property="og:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('property="og:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('property="og:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image"')).toMatch(/\.jpg$/);
        expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
        expect(getMetaContent('property="og:image:width"')).toBe('1200');
        expect(getMetaContent('property="og:image:height"')).toBe('630');
        expect(getMetaContent('property="og:image:alt"')).toBe(bairro.media!.alt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('name="twitter:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('name="twitter:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('name="twitter:image:alt"')).toBe(bairro.media!.alt);
        expect(getMetaContent('property="og:image"')).not.toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      },
    );

    it('falls back to brand default 1200x630 JPEG and neighborhood-specific alt when bairro.media is absent', () => {
      const baseBairro = BAIRROS_BH[1];
      if (!baseBairro) {
        throw new Error('Expected BAIRROS_BH[1] fixture');
      }
      const bairroWithoutMedia: BairroGuide = {
        ...baseBairro,
        media: undefined,
      };

      service.updateBairroMeta(bairroWithoutMedia);

      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guia do bairro ${bairroWithoutMedia.nome}, ${bairroWithoutMedia.cidade} — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    });

    it('preserves absolute https image URLs and falls back to neighborhood alt when media.alt is blank', () => {
      const baseBairro = BAIRROS_BH[1];
      if (!baseBairro) {
        throw new Error('Expected BAIRROS_BH[1] fixture');
      }
      const externalImageUrl = 'https://cdn.example.com/bairros/prado-hero.jpg';
      const bairroWithExternalMedia: BairroGuide = {
        ...baseBairro,
        media: {
          url: externalImageUrl,
          alt: '   ',
          width: 1200,
          height: 630,
          caption: 'Prado',
        },
      };

      service.updateBairroMeta(bairroWithExternalMedia);

      expect(getMetaContent('property="og:image"')).toBe(externalImageUrl);
      expect(getMetaContent('property="og:image:width"')).toBe('1200');
      expect(getMetaContent('property="og:image:height"')).toBe('630');
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guia do bairro ${bairroWithExternalMedia.nome}, ${bairroWithExternalMedia.cidade} — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:image"')).toBe(externalImageUrl);
    });

    it('falls back to DEFAULT_LAUNCH_OG_IMAGE_URL (1200x630) instead of a .webp cover when bairro media.ogImage is missing', () => {
      const baseBairro = BAIRROS_BH[0]!;
      const bairroWithWebpOnly: BairroGuide = {
        ...baseBairro,
        media: {
          url: '/images/lancamentos/prime-view/cover.webp',
          alt: 'Fachada Prime View',
          width: 800,
          height: 480,
          caption: 'Estoril',
        },
      };

      service.updateBairroMeta(bairroWithWebpOnly);

      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('name="twitter:image:alt"')).toBe(
        `Guia do bairro ${bairroWithWebpOnly.nome}, ${bairroWithWebpOnly.cidade} — ${SITE_NAME}`,
      );
    });
  });

  describe('updateNotFoundMeta', () => {
    it('sets noindex, nofollow and removes stale og:*, twitter:*, description, and canonical tags', () => {
      service.updateHomeMeta();
      expect(getMetaContent('property="og:title"')).not.toBeNull();
      expect(getMetaContent('property="og:image:type"')).toBe('image/jpeg');
      expect(getMetaContent('name="twitter:card"')).not.toBeNull();
      expect(getMetaContent('name="twitter:image:alt"')).not.toBeNull();
      expect(getCanonicalHref()).not.toBeNull();

      service.updateNotFoundMeta();

      expect(title.getTitle()).toBe(`Página não encontrada | ${SITE_NAME}`);
      expect(getMetaContent('name="robots"')).toBe('noindex, nofollow');
      expect(getMetaContent('name="description"')).toBeNull();
      expect(getMetaContent('property="og:image:type"')).toBeNull();
      expect(getMetaContent('name="twitter:image:alt"')).toBeNull();
      expect(getCanonicalHref()).toBeNull();
      expect(document.head.querySelectorAll('meta[property^="og:"]')).toHaveLength(0);
      expect(document.head.querySelectorAll('meta[name^="twitter:"]')).toHaveLength(0);
      expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(0);
    });
  });

  describe('updateComparisonMeta', () => {
    it('sets dynamic title, OG/Twitter tags, robots noindex follow, and ItemList JSON-LD for compared launches', () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;

      service.updateComparisonMeta([primeView, horizon], ['prime-view', 'horizon']);

      expect(title.getTitle()).toContain(primeView.nome);
      expect(title.getTitle()).toContain(horizon.nome);
      expect(getMetaContent('name="robots"')).toBe('noindex, follow');
      expect(getMetaContent('property="og:title"')).toContain(primeView.nome);
      expect(getMetaContent('property="og:title"')).toContain(horizon.nome);
      expect(getMetaContent('property="og:description"')).toContain(primeView.nome);
      expect(getMetaContent('property="og:url"')).toBe(
        `${SITE_URL}/comparar?comparar=prime-view,horizon`,
      );
      expect(getMetaContent('property="og:image"')).toContain(
        primeView.ogImage || primeView.imagem,
      );
      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getCanonicalHref()).toBe(`${SITE_URL}/comparar?comparar=prime-view,horizon`);

      const graph = getSingleJsonLdGraph();
      const webPage = graph.find((node) => node['@type'] === 'WebPage');
      const itemList = graph.find((node) => node['@type'] === 'ItemList');
      expect(webPage).toBeDefined();
      expect(itemList).toMatchObject({
        '@type': 'ItemList',
        numberOfItems: 2,
      });
    });

    it('falls back cleanly to default OG image and omits ItemList when no launches match', () => {
      service.updateComparisonMeta([], ['unknown-slug']);

      expect(title.getTitle()).toBe(`Comparar lançamentos em Belo Horizonte | ${SITE_NAME}`);
      expect(getMetaContent('name="robots"')).toBe('noindex, follow');
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/comparar`);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);

      const graph = getSingleJsonLdGraph();
      expect(graph.find((node) => node['@type'] === 'WebPage')).toBeDefined();
      expect(graph.find((node) => node['@type'] === 'ItemList')).toBeUndefined();
    });
  });

  describe('JSON-LD structured data', () => {
    it('emits valid RealEstateAgent and WebSite on homepage without PostalAddress props on City', () => {
      service.updateHomeMeta();

      const graph = getSingleJsonLdGraph();
      const agent = graph.find((node) => node['@type'] === 'RealEstateAgent');
      const website = graph.find((node) => node['@type'] === 'WebSite');

      expect(agent).toBeDefined();
      expect(website).toBeDefined();

      const areaServed = agent?.['areaServed'] as Record<string, unknown>;
      expect(areaServed['@type']).toBe('City');
      expect(areaServed['name']).toBe('Belo Horizonte');
      expect(areaServed['addressRegion']).toBeUndefined();
      expect(areaServed['addressCountry']).toBeUndefined();
      expect(areaServed['containedInPlace']).toEqual({
        '@type': 'State',
        name: 'Minas Gerais',
        containedInPlace: {
          '@type': 'Country',
          name: 'Brasil',
        },
      });
    });

    it('emits CollectionPage with ItemList and BreadcrumbList on /lancamentos when non-empty and omits ItemList when empty', () => {
      service.updateLancamentosMeta(LANCAMENTOS);

      const populatedGraph = getSingleJsonLdGraph();
      const populatedCollection = populatedGraph.find((node) => node['@type'] === 'CollectionPage');
      const populatedBreadcrumb = populatedGraph.find((node) => node['@type'] === 'BreadcrumbList');
      expect(populatedBreadcrumb).toBeDefined();
      expect(populatedCollection?.['mainEntity']).toMatchObject({
        '@type': 'ItemList',
        numberOfItems: LANCAMENTOS.length,
      });

      service.updateLancamentosMeta([]);

      const emptyGraph = getSingleJsonLdGraph();
      const emptyCollection = emptyGraph.find((node) => node['@type'] === 'CollectionPage');
      expect(emptyCollection?.['mainEntity']).toBeUndefined();
      expect(emptyGraph.find((node) => node['@type'] === 'ItemList')).toBeUndefined();
    });

    it('emits CollectionPage with ItemList and BreadcrumbList on /bairros when non-empty and omits ItemList when empty', () => {
      service.updateBairrosIndexMeta(BAIRROS_BH);

      const populatedGraph = getSingleJsonLdGraph();
      const populatedCollection = populatedGraph.find((node) => node['@type'] === 'CollectionPage');
      const populatedBreadcrumb = populatedGraph.find((node) => node['@type'] === 'BreadcrumbList');
      expect(populatedBreadcrumb).toBeDefined();
      expect(populatedCollection?.['mainEntity']).toMatchObject({
        '@type': 'ItemList',
        numberOfItems: BAIRROS_BH.length,
      });

      service.updateBairrosIndexMeta([]);

      const emptyGraph = getSingleJsonLdGraph();
      const emptyCollection = emptyGraph.find((node) => node['@type'] === 'CollectionPage');
      expect(emptyCollection?.['mainEntity']).toBeUndefined();
      expect(emptyGraph.find((node) => node['@type'] === 'ItemList')).toBeUndefined();
    });

    it('emits BreadcrumbList, FAQPage, and ItemList on neighborhood detail when launches exist', () => {
      const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
      const estorilLaunches = LANCAMENTOS.filter((l) => l.bairro === 'Estoril');
      expect(estorilLaunches.length).toBeGreaterThan(0);

      service.updateBairroMeta(estoril, estorilLaunches);

      const graph = getSingleJsonLdGraph();
      const breadcrumb = graph.find((node) => node['@type'] === 'BreadcrumbList');
      const faq = graph.find((node) => node['@type'] === 'FAQPage');
      const itemList = graph.find((node) => node['@type'] === 'ItemList');

      expect(breadcrumb?.['itemListElement']).toEqual([
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Bairros', item: `${SITE_URL}/bairros` },
        {
          '@type': 'ListItem',
          position: 3,
          name: estoril.nome,
          item: `${SITE_URL}/bairros/${estoril.slug}`,
        },
      ]);
      expect(faq?.['mainEntity']).toHaveLength(estoril.faqs.length);
      expect(itemList).toMatchObject({
        '@type': 'ItemList',
        numberOfItems: estorilLaunches.length,
      });
    });

    it('omits ItemList on /bairros/buritis when matching launches is empty while keeping BreadcrumbList and FAQPage', () => {
      const buritis = BAIRROS_BH.find((b) => b.slug === 'buritis')!;
      service.updateBairroMeta(buritis, []);

      const graph = getSingleJsonLdGraph();
      expect(graph.find((node) => node['@type'] === 'BreadcrumbList')).toBeDefined();
      expect(graph.find((node) => node['@type'] === 'FAQPage')).toBeDefined();
      expect(graph.find((node) => node['@type'] === 'ItemList')).toBeUndefined();
    });

    it('omits brand from ApartmentComplex and maps construtora via PropertyValue on launch detail pages', () => {
      for (const launch of LANCAMENTOS) {
        service.updateLancamentoDetailMeta(launch);

        const graph = getSingleJsonLdGraph();
        const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
        const complex = listing?.['mainEntity'] as Record<string, unknown>;

        expect(complex['@type']).toBe('ApartmentComplex');
        expect(complex['brand']).toBeUndefined();

        if (launch.construtora?.trim()) {
          expect(complex['additionalProperty']).toEqual([
            {
              '@type': 'PropertyValue',
              name: 'Construtora',
              value: launch.construtora.trim(),
            },
          ]);
          expect(listing?.['mentions']).toEqual({
            '@type': 'Organization',
            name: launch.construtora.trim(),
          });
        } else {
          expect(complex['additionalProperty']).toBeUndefined();
          expect(listing?.['mentions']).toBeUndefined();
        }
      }
    });

    it('emits WebPage and BreadcrumbList matching visible labels on legal routes', () => {
      service.updateLegalMeta('privacidade');
      const privacyGraph = getSingleJsonLdGraph();
      expect(privacyGraph.find((node) => node['@type'] === 'WebPage')).toMatchObject({
        '@type': 'WebPage',
        url: `${SITE_URL}/privacidade`,
        name: `Política de Privacidade | ${SITE_NAME}`,
        inLanguage: 'pt-BR',
      });
      expect(
        privacyGraph.find((node) => node['@type'] === 'BreadcrumbList')?.['itemListElement'],
      ).toEqual([
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Política de Privacidade',
          item: `${SITE_URL}/privacidade`,
        },
      ]);

      service.updateLegalMeta('termos');
      const termsGraph = getSingleJsonLdGraph();
      expect(termsGraph.find((node) => node['@type'] === 'WebPage')).toMatchObject({
        '@type': 'WebPage',
        url: `${SITE_URL}/termos`,
        name: `Termos de Uso da Plataforma | ${SITE_NAME}`,
        inLanguage: 'pt-BR',
      });
      expect(
        termsGraph.find((node) => node['@type'] === 'BreadcrumbList')?.['itemListElement'],
      ).toEqual([
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Termos de Uso',
          item: `${SITE_URL}/termos`,
        },
      ]);
    });

    it('reuses a single #terraco-jsonld slot across route transitions and clears it on 404', () => {
      service.updateHomeMeta();
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      service.updateLancamentosMeta(LANCAMENTOS);
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      service.updateBairrosIndexMeta(BAIRROS_BH);
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      const firstBairro = BAIRROS_BH[0];
      const firstLaunch = LANCAMENTOS[0];
      if (!firstBairro || !firstLaunch) {
        throw new Error('Expected BAIRROS_BH[0] and LANCAMENTOS[0] fixtures');
      }

      service.updateBairroMeta(firstBairro, LANCAMENTOS);
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      service.updateLancamentoDetailMeta(firstLaunch);
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      service.updateLegalMeta('privacidade');
      expect(getJsonLdScripts().map((el) => el.id)).toEqual([JSONLD_SCRIPT_ID]);

      service.updateNotFoundMeta();
      expect(getJsonLdScripts()).toHaveLength(0);
    });

    it('removes bairro JSON-LD when navigating directly from /bairros/:slug to a 404 state', () => {
      const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
      const estorilLaunches = LANCAMENTOS.filter((l) => l.bairro === 'Estoril');

      service.updateBairroMeta(estoril, estorilLaunches);
      expect(getJsonLdScripts()).toHaveLength(1);

      service.updateNotFoundMeta();
      expect(getJsonLdScripts()).toHaveLength(0);
    });

    it('escapes "<" characters in serialized JSON-LD to prevent script injection', () => {
      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const injectedLaunch: Lancamento = {
        ...baseLaunch,
        nome: 'Prime </script><script>alert(1)</script>',
      };

      service.updateLancamentoDetailMeta(injectedLaunch);

      const scripts = getJsonLdScripts();
      expect(scripts).toHaveLength(1);
      expect(scripts[0]?.textContent).not.toContain('</script>');
      expect(scripts[0]?.textContent).toContain('\\u003c/script>');
    });

    it('emits shared #organization and #website nodes on all non-home routes and dateModified on static neighborhood routes', () => {
      const firstLaunch = LANCAMENTOS[0]!;
      const secondLaunch = LANCAMENTOS[1]!;

      const routes: readonly [string, () => void][] = [
        ['/lancamentos', () => service.updateLancamentosMeta(LANCAMENTOS)],
        ['/bairros', () => service.updateBairrosIndexMeta(BAIRROS_BH)],
        [`/lancamentos/${firstLaunch.slug}`, () => service.updateLancamentoDetailMeta(firstLaunch)],
        ['/privacidade', () => service.updateLegalMeta('privacidade')],
        [
          '/comparar',
          () => service.updateComparisonMeta([firstLaunch, secondLaunch], [firstLaunch.slug]),
        ],
      ];

      for (const [label, applyMeta] of routes) {
        applyMeta();
        const graph = getSingleJsonLdGraph();
        expect(
          graph.find(
            (node) => node['@type'] === 'RealEstateAgent' && node['@id'] === ORGANIZATION_ID,
          ),
          `${label}: missing #organization node`,
        ).toBeDefined();
        expect(
          graph.find((node) => node['@type'] === 'WebSite' && node['@id'] === WEBSITE_ID),
          `${label}: missing #website node`,
        ).toBeDefined();
      }

      for (const bairro of BAIRROS_BH) {
        service.updateBairroMeta(bairro, []);
        const graph = getSingleJsonLdGraph();
        const webPage = graph.find((node) => node['@type'] === 'WebPage');
        expect(webPage?.['dateModified']).toBe(bairro.updatedAt);
        expect(
          graph.find(
            (node) => node['@type'] === 'RealEstateAgent' && node['@id'] === ORGANIZATION_ID,
          ),
        ).toBeDefined();
        expect(
          graph.find((node) => node['@type'] === 'WebSite' && node['@id'] === WEBSITE_ID),
        ).toBeDefined();
      }
    });
  });

  describe('updateTransientErrorMeta', () => {
    it('sets a clear title, removes stale canonical/social/JSON-LD tags, and does not emit noindex, nofollow', () => {
      service.updateNotFoundMeta();
      expect(getMetaContent('name="robots"')).toBe('noindex, nofollow');

      service.updateHomeMeta();
      expect(getJsonLdScripts()).toHaveLength(1);
      expect(getCanonicalHref()).toBe(`${SITE_URL}/`);

      service.updateTransientErrorMeta();

      expect(title.getTitle()).toBe(`Instabilidade temporária | ${SITE_NAME}`);
      expect(getMetaContent('name="robots"')).toBeNull();
      expect(getMetaContent('name="description"')).toBeNull();
      expect(getMetaContent('property="og:title"')).toBeNull();
      expect(getMetaContent('property="og:image:type"')).toBeNull();
      expect(getMetaContent('name="twitter:title"')).toBeNull();
      expect(getMetaContent('name="twitter:image:alt"')).toBeNull();
      expect(getCanonicalHref()).toBeNull();
      expect(getJsonLdScripts()).toHaveLength(0);
    });
  });
});
