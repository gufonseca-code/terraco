import { DOCUMENT } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { getBairroBySlug } from '../core/bairros.data';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { BairroDetailPageComponent, buildBairroJsonLd } from './bairro-detail.page';

interface JsonLdNode {
  '@type'?: string;
  name?: string;
  numberOfItems?: number;
  itemListElement?: { name?: string; item?: { name?: string } }[];
}

describe('buildBairroJsonLd', () => {
  it('emits direct ItemList when the neighborhood has active launches', () => {
    const estoril = getBairroBySlug('estoril');
    expect(estoril).toBeDefined();
    const estorilLaunches = LANCAMENTOS.filter((l) => l.bairro === 'Estoril');

    const jsonLd = buildBairroJsonLd(estoril!, estorilLaunches, []);
    const graph = (jsonLd['@graph'] as JsonLdNode[]) ?? [];
    const itemList = graph.find((node) => node['@type'] === 'ItemList');

    expect(itemList).toBeDefined();
    expect(itemList?.name).toBe('Lançamentos imobiliários em Estoril, Belo Horizonte');
    expect(itemList?.numberOfItems).toBe(estorilLaunches.length);
  });

  it('emits clearly labeled nearby ItemList when direct inventory is empty', () => {
    const buritis = getBairroBySlug('buritis');
    expect(buritis).toBeDefined();
    const estorilLaunches = LANCAMENTOS.filter((l) => l.bairro === 'Estoril');

    const jsonLd = buildBairroJsonLd(buritis!, [], estorilLaunches);
    const graph = (jsonLd['@graph'] as JsonLdNode[]) ?? [];
    const itemList = graph.find((node) => node['@type'] === 'ItemList');

    expect(itemList).toBeDefined();
    expect(itemList?.name).toBe('Lançamentos imobiliários próximos ao Buritis, Belo Horizonte');
    expect(itemList?.numberOfItems).toBe(estorilLaunches.length);
    expect(itemList?.itemListElement?.[0]?.item?.name).toContain('Estoril');
  });

  it('omits ItemList when both direct and nearby launches are empty', () => {
    const buritis = getBairroBySlug('buritis');
    expect(buritis).toBeDefined();

    const jsonLd = buildBairroJsonLd(buritis!, [], []);
    const graph = (jsonLd['@graph'] as JsonLdNode[]) ?? [];
    const itemList = graph.find((node) => node['@type'] === 'ItemList');

    expect(itemList).toBeUndefined();
  });
});

describe('BairroDetailPageComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS).asReadonly(),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    const doc = TestBed.inject(DOCUMENT);
    doc.getElementById('bairro-jsonld')?.remove();
  });

  it('renders dedicated Buritis media, zero-inventory heading, and nearby ItemList JSON-LD', () => {
    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'buritis');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const heading = element.querySelector('#bairro-lancamentos-heading');
    expect(heading?.textContent?.trim()).toBe('Sem lançamentos abertos no Buritis hoje');

    const heroImg = element.querySelector('figure img');
    expect(heroImg?.getAttribute('src')).toContain('/images/bairros/buritis-mario-werneck.webp');

    const doc = TestBed.inject(DOCUMENT);
    const script = doc.getElementById('bairro-jsonld');
    expect(script).toBeTruthy();

    const parsed = JSON.parse(script?.textContent ?? '{}') as { '@graph'?: JsonLdNode[] };
    const itemList = (parsed['@graph'] ?? []).find((node) => node['@type'] === 'ItemList');
    expect(itemList?.name).toBe('Lançamentos imobiliários próximos ao Buritis, Belo Horizonte');
  });
});
