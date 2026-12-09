import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { JSONLD_SCRIPT_ID } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { BairroDetailPageComponent } from './bairro-detail.page';

interface JsonLdGraph {
  '@context': string;
  '@graph': Record<string, unknown>[];
}

function readBairroJsonLd(doc: Document): JsonLdGraph | null {
  const script = doc.getElementById(JSONLD_SCRIPT_ID);
  if (!script?.textContent) {
    return null;
  }
  return JSON.parse(script.textContent) as JsonLdGraph;
}

describe('BairroDetailPageComponent JSON-LD', () => {
  let doc: Document | null = null;

  afterEach(() => {
    doc?.head.querySelectorAll('script[type="application/ld+json"]').forEach((el) => el.remove());
    doc = null;
  });

  async function renderBairro(
    slug: string,
    bairros: readonly BairroGuide[] = BAIRROS_BH,
    lancamentos: readonly Lancamento[] = LANCAMENTOS,
  ): Promise<ComponentFixture<BairroDetailPageComponent>> {
    const testBairros = bairros.map((item) => ({ ...item, media: undefined }));
    const bairrosSignal = signal<readonly BairroGuide[]>(testBairros);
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
              testBairros.find((item) => item.slug === targetSlug.toLowerCase()),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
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

    expect(doc?.getElementById('bairro-jsonld')).toBeNull();
    const jsonLd = readBairroJsonLd(doc!);
    expect(jsonLd).not.toBeNull();
    expect(jsonLd?.['@context']).toBe('https://schema.org');

    const types = jsonLd?.['@graph'].map((node) => node['@type']);
    expect(types).toContain('BreadcrumbList');
    expect(types).toContain('FAQPage');
    expect(types).not.toContain('ItemList');

    fixture.destroy();
  });

  it('includes a populated ItemList when the neighborhood has matching launches', async () => {
    const fixture = await renderBairro('estoril');

    expect(doc?.getElementById('bairro-jsonld')).toBeNull();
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

  it('toggles FAQ panels and supports ArrowDown, ArrowUp, Home, and End keyboard navigation', async () => {
    const fixture = await renderBairro('estoril');
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      const triggers = Array.from(
        hostEl.querySelectorAll<HTMLButtonElement>('button[id^="faq-trigger-estoril-"]'),
      );
      expect(triggers.length).toBeGreaterThan(1);
      expect(triggers[0].getAttribute('aria-expanded')).toBe('false');

      triggers[0].click();
      await fixture.whenStable();
      expect(triggers[0].getAttribute('aria-expanded')).toBe('true');

      const firstPanel = hostEl.querySelector<HTMLElement>('#faq-panel-estoril-0');
      expect(firstPanel?.hasAttribute('inert')).toBe(false);

      triggers[0].focus();
      triggers[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect(document.activeElement).toBe(triggers[1]);

      triggers[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      expect(document.activeElement).toBe(triggers[triggers.length - 1]);

      triggers[triggers.length - 1].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
      );
      expect(document.activeElement).toBe(triggers[0]);

      triggers[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      expect(document.activeElement).toBe(triggers[triggers.length - 1]);
    } finally {
      hostEl.remove();
      fixture.destroy();
    }
  });

  it('renders not-found page when slug does not match any bairro', async () => {
    const fixture = await renderBairro('bairro-inexistente');
    expect(fixture.nativeElement.querySelector('app-not-found-page')).not.toBeNull();
    fixture.destroy();
  });
});
