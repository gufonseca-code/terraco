import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { SeoService } from './seo.service';
import { SITE_NAME, SITE_URL } from './site.config';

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

describe('SeoService JSON-LD structured data', () => {
  let service: SeoService;
  let doc: Document;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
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
