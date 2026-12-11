import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { LANCAMENTOS_CATALOG_FAQS } from './lancamentos-guide.data';
import { LANCAMENTOS } from './lancamentos.data';
import { SeoService } from './seo.service';

interface JsonLdNode {
  '@type'?: string;
  mainEntity?: {
    '@type'?: string;
    name?: string;
    acceptedAnswer?: { text?: string };
  }[];
}

describe('SeoService', () => {
  let service: SeoService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    doc.getElementById('terraco-lancamentos-jsonld')?.remove();
    doc.getElementById('terraco-home-jsonld')?.remove();
    doc.getElementById('terraco-bairros-jsonld')?.remove();
    doc.getElementById('launch-jsonld')?.remove();
  });

  it('emits CollectionPage, BreadcrumbList, and FAQPage JSON-LD for /lancamentos', () => {
    service.updateLancamentosMeta(LANCAMENTOS);

    const script = doc.getElementById('terraco-lancamentos-jsonld');
    expect(script).toBeTruthy();

    const parsed = JSON.parse(script?.textContent ?? '{}') as { '@graph'?: JsonLdNode[] };
    const graph = parsed['@graph'] ?? [];
    const types = graph.map((node) => node['@type']);

    expect(types).toContain('CollectionPage');
    expect(types).toContain('BreadcrumbList');
    expect(types).toContain('FAQPage');

    const faqPage = graph.find((node) => node['@type'] === 'FAQPage');
    expect(faqPage?.mainEntity).toHaveLength(LANCAMENTOS_CATALOG_FAQS.length);
    expect(faqPage?.mainEntity?.[0]?.name).toBe(LANCAMENTOS_CATALOG_FAQS[0].pergunta);
  });
});
