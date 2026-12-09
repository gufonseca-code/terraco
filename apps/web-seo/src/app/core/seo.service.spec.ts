import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { SeoService } from './seo.service';
import {
  DEFAULT_LAUNCH_OG_IMAGE_URL,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  SITE_NAME,
  SITE_URL,
} from './site.config';

const MIN_TITLE_LENGTH = 30;
const MAX_TITLE_LENGTH = 60;
const MIN_DESCRIPTION_LENGTH = 70;
const MAX_DESCRIPTION_LENGTH = 160;

interface JsonLdGraph {
  '@context': string;
  '@graph': Record<string, unknown>[];
}

function readJsonLd(doc: Document, id: string): JsonLdGraph | null {
  const script = doc.getElementById(id);
  if (!script?.textContent) {
    return null;
  }
  return JSON.parse(script.textContent) as JsonLdGraph;
}

describe('SeoService', () => {
  let service: SeoService;
  let doc: Document;
  let meta: Meta;
  let title: Title;
  let document: Document;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
    document = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    for (const id of [
      'terraco-home-jsonld',
      'terraco-lancamentos-jsonld',
      'terraco-bairros-jsonld',
      'launch-jsonld',
      'terraco-legal-jsonld',
    ]) {
      doc.getElementById(id)?.remove();
    }
  });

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

  describe('JSON-LD structured data', () => {
    it('emits valid City containedInPlace without PostalAddress fields on homepage JSON-LD', () => {
      service.updateHomeMeta();

      const jsonLd = readJsonLd(doc, 'terraco-home-jsonld');
      expect(jsonLd).not.toBeNull();
      expect(jsonLd?.['@context']).toBe('https://schema.org');

      const agent = jsonLd?.['@graph'].find((node) => node['@type'] === 'RealEstateAgent');
      expect(agent).toBeDefined();

      const areaServed = agent?.['areaServed'] as Record<string, unknown>;
      expect(areaServed['@type']).toBe('City');
      expect(areaServed['name']).toBe('Belo Horizonte');
      expect('addressRegion' in areaServed).toBe(false);
      expect('addressCountry' in areaServed).toBe(false);
      expect(areaServed['containedInPlace']).toEqual({
        '@type': 'State',
        name: 'MG',
        containedInPlace: {
          '@type': 'Country',
          name: 'BR',
        },
      });
    });

    it('omits invalid brand property from ApartmentComplex on launch detail JSON-LD', () => {
      const launchWithConstrutora: Lancamento = {
        ...LANCAMENTOS[0],
        construtora: LANCAMENTOS[0].construtora || 'Construtora Exemplo',
      };

      service.updateLancamentoDetailMeta(launchWithConstrutora);

      const jsonLd = readJsonLd(doc, 'launch-jsonld');
      expect(jsonLd).not.toBeNull();

      const listing = jsonLd?.['@graph'].find((node) => node['@type'] === 'RealEstateListing');
      expect(listing).toBeDefined();

      const apartmentComplex = listing?.['mainEntity'] as Record<string, unknown>;
      expect(apartmentComplex['@type']).toBe('ApartmentComplex');
      expect('brand' in apartmentComplex).toBe(false);
      expect(listing?.['mentions']).toEqual({
        '@type': 'Organization',
        name: launchWithConstrutora.construtora,
      });
    });

    it('omits mentions on launch detail JSON-LD when construtora is empty', () => {
      const launchWithoutConstrutora: Lancamento = {
        ...LANCAMENTOS[0],
        construtora: '',
      };

      service.updateLancamentoDetailMeta(launchWithoutConstrutora);

      const jsonLd = readJsonLd(doc, 'launch-jsonld');
      const listing = jsonLd?.['@graph'].find((node) => node['@type'] === 'RealEstateListing');
      const apartmentComplex = listing?.['mainEntity'] as Record<string, unknown>;

      expect(apartmentComplex['@type']).toBe('ApartmentComplex');
      expect('brand' in apartmentComplex).toBe(false);
      expect('mentions' in (listing ?? {})).toBe(false);
    });

    it('emits valid WebPage and BreadcrumbList JSON-LD for /privacidade', () => {
      service.updateHomeMeta();
      expect(doc.getElementById('terraco-home-jsonld')).not.toBeNull();

      service.updateLegalMeta('privacidade');

      expect(doc.getElementById('terraco-home-jsonld')).toBeNull();
      const jsonLd = readJsonLd(doc, 'terraco-legal-jsonld');
      expect(jsonLd).not.toBeNull();
      expect(jsonLd?.['@context']).toBe('https://schema.org');

      const webPage = jsonLd?.['@graph'].find((node) => node['@type'] === 'WebPage');
      expect(webPage).toEqual({
        '@type': 'WebPage',
        '@id': `${SITE_URL}/privacidade#webpage`,
        url: `${SITE_URL}/privacidade`,
        name: `Política de Privacidade | ${SITE_NAME}`,
        description:
          'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.',
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
      });

      const breadcrumb = jsonLd?.['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
      expect(breadcrumb).toEqual({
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
            name: 'Política de Privacidade',
            item: `${SITE_URL}/privacidade`,
          },
        ],
      });
    });

    it('emits valid WebPage and BreadcrumbList JSON-LD for /termos and cleans it up on route change', () => {
      service.updateLegalMeta('termos');

      const jsonLd = readJsonLd(doc, 'terraco-legal-jsonld');
      expect(jsonLd).not.toBeNull();

      const webPage = jsonLd?.['@graph'].find((node) => node['@type'] === 'WebPage');
      expect(webPage).toEqual({
        '@type': 'WebPage',
        '@id': `${SITE_URL}/termos#webpage`,
        url: `${SITE_URL}/termos`,
        name: `Termos de Uso da Plataforma | ${SITE_NAME}`,
        description:
          'Termos de Uso e condições gerais de navegação, transparência de informações e atendimento na plataforma Terraço.',
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
      });

      const breadcrumb = jsonLd?.['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
      expect(breadcrumb).toEqual({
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
            name: 'Termos de Uso',
            item: `${SITE_URL}/termos`,
          },
        ],
      });

      service.updateHomeMeta();
      expect(doc.getElementById('terraco-legal-jsonld')).toBeNull();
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
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Lançamentos imobiliários em Belo Horizonte — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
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
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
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
        expect(getMetaContent('property="og:image:width"')).toBe('1200');
        expect(getMetaContent('property="og:image:height"')).toBe('630');
        expect(getMetaContent('property="og:image:alt"')).toBe(lancamento.imagemAlt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(expectedSocialTitle);
        expect(getMetaContent('name="twitter:description"')).toBe(getMetaDescription());
        expect(getMetaContent('name="twitter:image"')).toBe(expectedOgImageUrl);
      },
    );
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
      expect(getMetaContent('property="og:image:width"')).toBe(String(DEFAULT_OG_IMAGE_WIDTH));
      expect(getMetaContent('property="og:image:height"')).toBe(String(DEFAULT_OG_IMAGE_HEIGHT));
      expect(getMetaContent('property="og:image:alt"')).toBe(`Termos de Uso — ${SITE_NAME}`);
      expect(getMetaContent('property="og:image:alt"')).not.toContain('Prime View');

      expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
      expect(getMetaContent('name="twitter:title"')).toBe(expectedTitle);
      expect(getMetaContent('name="twitter:description"')).toBe(expectedDescription);
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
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
        expect(getMetaContent('property="og:image:width"')).toBe('1200');
        expect(getMetaContent('property="og:image:height"')).toBe('630');
        expect(getMetaContent('property="og:image:alt"')).toBe(bairro.media!.alt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('name="twitter:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('name="twitter:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image"')).not.toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      },
    );

    it('falls back to brand default 1200x630 JPEG and neighborhood-specific alt when bairro.media is absent', () => {
      const bairroWithoutMedia: BairroGuide = {
        ...BAIRROS_BH[1],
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
      const externalImageUrl = 'https://cdn.example.com/bairros/prado-hero.jpg';
      const bairroWithExternalMedia: BairroGuide = {
        ...BAIRROS_BH[1],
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
  });

  describe('updateNotFoundMeta', () => {
    it('sets noindex, nofollow and removes stale og:*, twitter:*, description, and canonical tags', () => {
      service.updateHomeMeta();
      expect(getMetaContent('property="og:title"')).not.toBeNull();
      expect(getMetaContent('name="twitter:card"')).not.toBeNull();
      expect(getCanonicalHref()).not.toBeNull();

      service.updateNotFoundMeta();

      expect(title.getTitle()).toBe(`Página não encontrada | ${SITE_NAME}`);
      expect(getMetaContent('name="robots"')).toBe('noindex, nofollow');
      expect(getMetaContent('name="description"')).toBeNull();
      expect(getCanonicalHref()).toBeNull();
      expect(document.head.querySelectorAll('meta[property^="og:"]')).toHaveLength(0);
      expect(document.head.querySelectorAll('meta[name^="twitter:"]')).toHaveLength(0);
      expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(0);
    });
  });
});
