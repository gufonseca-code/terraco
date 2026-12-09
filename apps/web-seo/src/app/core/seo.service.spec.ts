import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { SeoService } from './seo.service';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';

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

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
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
        name: `Termos de Uso | ${SITE_NAME}`,
        description: 'Termos de Uso e condições gerais de navegação na plataforma Terraço.',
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

  describe('updateLegalMeta', () => {
    it('sets complete Open Graph and Twitter tags for /privacidade, overwriting stale homepage defaults', () => {
      service.updateHomeMeta();
      service.updateLegalMeta('privacidade');

      const expectedTitle = `Política de Privacidade | ${SITE_NAME}`;
      const expectedDescription =
        'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/privacidade`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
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

      const expectedTitle = `Termos de Uso | ${SITE_NAME}`;
      const expectedDescription =
        'Termos de Uso e condições gerais de navegação na plataforma Terraço.';

      expect(title.getTitle()).toBe(expectedTitle);
      expect(getMetaContent('name="description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/termos`);
      expect(getMetaContent('property="og:title"')).toBe(expectedTitle);
      expect(getMetaContent('property="og:description"')).toBe(expectedDescription);
      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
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
      'uses neighborhood-specific absolute image URL, dimensions, and alt for /bairros/$slug',
      (bairro) => {
        service.updateBairroMeta(bairro);

        const expectedImageUrl = `${SITE_URL}${bairro.media!.url}`;

        expect(getMetaContent('property="og:url"')).toBe(`${SITE_URL}/bairros/${bairro.slug}`);
        expect(getMetaContent('property="og:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('property="og:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('property="og:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image:width"')).toBe(String(bairro.media!.width));
        expect(getMetaContent('property="og:image:height"')).toBe(String(bairro.media!.height));
        expect(getMetaContent('property="og:image:alt"')).toBe(bairro.media!.alt);

        expect(getMetaContent('name="twitter:card"')).toBe('summary_large_image');
        expect(getMetaContent('name="twitter:title"')).toBe(bairro.tituloSeo);
        expect(getMetaContent('name="twitter:description"')).toBe(bairro.descricaoSeo);
        expect(getMetaContent('name="twitter:image"')).toBe(expectedImageUrl);
        expect(getMetaContent('property="og:image"')).not.toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      },
    );

    it('falls back to default image and neighborhood-specific alt when bairro.media is absent', () => {
      const bairroWithoutMedia: BairroGuide = {
        ...BAIRROS_BH[1],
        media: undefined,
      };

      service.updateBairroMeta(bairroWithoutMedia);

      expect(getMetaContent('property="og:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
      expect(getMetaContent('property="og:image:width"')).toBe('1024');
      expect(getMetaContent('property="og:image:height"')).toBe('614');
      expect(getMetaContent('property="og:image:alt"')).toBe(
        `Guia do bairro ${bairroWithoutMedia.nome}, ${bairroWithoutMedia.cidade} — ${SITE_NAME}`,
      );
      expect(getMetaContent('name="twitter:image"')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    });

    it('preserves absolute https image URLs and falls back to neighborhood alt when media.alt is blank', () => {
      const externalImageUrl = 'https://cdn.example.com/bairros/prado-hero.webp';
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
});
