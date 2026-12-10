import { DOCUMENT, IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../app.config';
import { MAIN_CONTENT_ID } from '../components/layout/page-shell.component';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { JSONLD_SCRIPT_ID, SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { BairroDetailPageComponent } from './bairro-detail.page';

interface JsonLdGraph {
  '@context': string;
  '@graph': Record<string, unknown>[];
}

function getTopLevelLandmarks(root: HTMLElement): {
  mains: Element[];
  headers: Element[];
  footers: Element[];
} {
  const mains = Array.from(root.querySelectorAll('main'));
  const headers = Array.from(root.querySelectorAll('header')).filter(
    (el) => !el.closest('main, section, article, aside, nav'),
  );
  const footers = Array.from(root.querySelectorAll('footer')).filter(
    (el) => !el.closest('main, section, article, aside, nav'),
  );
  return { mains, headers, footers };
}

function readBairroJsonLd(doc: Document): JsonLdGraph | null {
  const script = doc.getElementById(JSONLD_SCRIPT_ID);
  if (!script?.textContent) {
    return null;
  }
  return JSON.parse(script.textContent) as JsonLdGraph;
}

function createSharedProviders(
  bairros: readonly BairroGuide[] = BAIRROS_BH,
  lancamentos: readonly Lancamento[] = LANCAMENTOS,
  options: { mockSeo?: boolean } = { mockSeo: true },
) {
  const bairrosSignal = signal<readonly BairroGuide[]>(bairros);
  const lancamentosSignal = signal<readonly Lancamento[]>(lancamentos);

  return [
    provideZonelessChangeDetection(),
    provideRouter([]),
    {
      provide: IMAGE_LOADER,
      useValue: terracoImageLoader,
    },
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
    ...(options.mockSeo
      ? [
          {
            provide: SeoService,
            useValue: {
              updateBairroMeta: vi.fn(),
              updateNotFoundMeta: vi.fn(),
            },
          },
        ]
      : []),
    {
      provide: UtmService,
      useValue: {
        buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
      },
    },
  ];
}

describe('BairroDetailPageComponent', () => {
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
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: createSharedProviders(bairros, lancamentos),
    });

    doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', slug);
    await fixture.whenStable();
    return fixture;
  }

  it('renders a published neighborhood guide without 404 fallback and with valid top-level landmarks', async () => {
    const fixture = await renderBairro('estoril');

    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector(`main#${MAIN_CONTENT_ID}`);
    const heading = root.querySelector('h1');
    const heroImg = root.querySelector('figure img');

    expect(main).not.toBeNull();
    expect(heading?.textContent).toContain('Morar em Estoril, Belo Horizonte');
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(heroImg?.getAttribute('sizes')).toBe('100vw');

    const { mains, headers, footers } = getTopLevelLandmarks(root);
    expect(mains).toHaveLength(1);
    expect(headers).toHaveLength(1);
    expect(footers).toHaveLength(1);

    fixture.destroy();
  });

  it('renders NotFoundPageComponent with a single top-level main, header, and footer for an unknown slug', async () => {
    const fixture = await renderBairro('bairro-inexistente');

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-not-found-page')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('404');

    const { mains, headers, footers } = getTopLevelLandmarks(root);
    expect(mains).toHaveLength(1);
    expect(headers).toHaveLength(1);
    expect(footers).toHaveLength(1);
    expect(mains[0].querySelector('main')).toBeNull();

    fixture.destroy();
  });

  it('renders NotFoundPageComponent without nested main landmarks when @boundary catches a render error', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril');
    expect(estoril).toBeDefined();

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BairroDetailPageComponent],
        providers: [
          ...createSharedProviders(),
          {
            provide: BairrosService,
            useValue: {
              getBySlug: () => estoril,
              bairros: () => {
                throw new Error('Simulated render failure inside @boundary');
              },
            },
          },
        ],
      });

      doc = TestBed.inject(DOCUMENT);
      const fixture = TestBed.createComponent(BairroDetailPageComponent);
      fixture.componentRef.setInput('slug', 'estoril');
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('app-not-found-page')).not.toBeNull();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('404');

      const { mains, headers, footers } = getTopLevelLandmarks(root);
      expect(mains).toHaveLength(1);
      expect(headers).toHaveLength(1);
      expect(footers).toHaveLength(1);
      expect(mains[0].querySelector('main')).toBeNull();

      fixture.destroy();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});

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
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: createSharedProviders(bairros, lancamentos, { mockSeo: false }),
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
        hostEl.querySelectorAll<HTMLButtonElement>('button[id^="bairro-faq-estoril-trigger-"]'),
      );
      expect(triggers.length).toBeGreaterThan(1);
      expect(triggers[0].getAttribute('aria-expanded')).toBe('false');

      triggers[0].click();
      await fixture.whenStable();
      expect(triggers[0].getAttribute('aria-expanded')).toBe('true');

      const firstPanel = hostEl.querySelector<HTMLElement>('#bairro-faq-estoril-panel-0');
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
