import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { BairroDetailPageComponent } from './bairro-detail.page';

interface JsonLdGraph {
  '@context': string;
  '@graph': Record<string, unknown>[];
}

function readBairroJsonLd(doc: Document): JsonLdGraph | null {
  const script = doc.getElementById('bairro-jsonld');
  if (!script?.textContent) {
    return null;
  }
  return JSON.parse(script.textContent) as JsonLdGraph;
}

describe('BairroDetailPageComponent JSON-LD', () => {
  let doc: Document | null = null;

  afterEach(() => {
    doc?.getElementById('bairro-jsonld')?.remove();
    doc = null;
  });

  async function renderBairro(
    slug: string,
    bairros: readonly BairroGuide[] = BAIRROS_BH,
    lancamentos: readonly Lancamento[] = LANCAMENTOS,
  ): Promise<ComponentFixture<BairroDetailPageComponent>> {
    const bairrosSignal = signal<readonly BairroGuide[]>(bairros);
    const lancamentosSignal = signal<readonly Lancamento[]>(lancamentos);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: BairrosService,
          useValue: {
            bairros: bairrosSignal,
            getBySlug: (targetSlug: string) =>
              bairros.find((item) => item.slug === targetSlug.toLowerCase()),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
          },
        },
        {
          provide: SeoService,
          useValue: {
            updateBairroMeta: vi.fn(),
            updateNotFoundMeta: vi.fn(),
          },
        },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', slug);
    await fixture.whenStable();
    return fixture;
  }

  it('omits ItemList on /bairros/buritis when the neighborhood has no matching launches', async () => {
    const fixture = await renderBairro('buritis');

    const jsonLd = readBairroJsonLd(doc!);
    expect(jsonLd).not.toBeNull();
    expect(jsonLd?.['@context']).toBe('https://schema.org');

    const types = jsonLd?.['@graph'].map((node) => node['@type']);
    expect(types).toContain('BreadcrumbList');
    expect(types).toContain('FAQPage');
    expect(types).not.toContain('ItemList');

    fixture.destroy();
    expect(doc?.getElementById('bairro-jsonld')).toBeNull();
  });

  it('includes a populated ItemList when the neighborhood has matching launches', async () => {
    const fixture = await renderBairro('estoril');

    const jsonLd = readBairroJsonLd(doc!);
    expect(jsonLd).not.toBeNull();

    const itemList = jsonLd?.['@graph'].find((node) => node['@type'] === 'ItemList');
    expect(itemList).toBeDefined();

    const numberOfItems = itemList?.['numberOfItems'] as number;
    const itemListElement = itemList?.['itemListElement'] as Record<string, unknown>[];
    expect(numberOfItems).toBeGreaterThan(0);
    expect(itemListElement).toHaveLength(numberOfItems);
    expect(itemListElement[0]?.['@type']).toBe('ListItem');
    expect(itemListElement[0]?.['position']).toBe(1);

    fixture.destroy();
  });
});
