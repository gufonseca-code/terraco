import { IMAGE_LOADER, ɵgetDOM, ɵsetRootDomAdapter } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import {
  bootstrapApplication,
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideRouter } from '@angular/router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../app.config';
import { HOME_LEAD_IMAGE_SIZES } from '../components/launches/launch-card.component';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { extractNghDeferData } from '../testing/ssr-hydration-test.utils';
import { HomePageComponent } from './home.page';

describe('HomePageComponent SSR and initial content', () => {
  beforeAll(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn(() => ({
          matches: false,
          media: '',
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        })),
      });
    }
  });
  function createMockProviders() {
    const lancamentosSignal = signal<Lancamento[]>([...LANCAMENTOS]);
    const bairrosSignal = signal<BairroGuide[]>([...BAIRROS_BH]);
    return [
      provideZonelessChangeDetection(),
      provideRouter([]),
      { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      {
        provide: BairrosService,
        useValue: {
          bairros: bairrosSignal,
          isLoadingList: signal(false),
        },
      },
      {
        provide: LancamentosService,
        useValue: {
          lancamentos: lancamentosSignal,
          isLoadingList: signal(false),
        },
      },
      {
        provide: SeoService,
        useValue: {
          updateHomeMeta: vi.fn(),
        },
      },
      {
        provide: UtmService,
        useValue: {
          buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
        },
      },
    ];
  }

  it('renders featured launches, guided discovery, trust concierge, and cross-links without visibility:hidden H2 placeholders', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HomePageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: createMockProviders(),
    });

    const fixture = TestBed.createComponent(HomePageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';

    expect(text).toContain('Lançamentos selecionados em BH');
    expect(text).toContain('Filtrar por objetivo ou bairro em BH');
    expect(text).toContain('Atendimento claro em BH');
    expect(root.querySelector('app-next-journey')).toBeNull();

    const hiddenH2s = Array.from(root.querySelectorAll('h2')).filter((h2) =>
      (h2.getAttribute('style') ?? '').includes('visibility: hidden'),
    );
    expect(hiddenH2s).toHaveLength(0);

    expect(root.querySelector('#featured-launches-placeholder')).toBeNull();
    expect(root.querySelector('#guided-discovery-placeholder')).toBeNull();
    expect(root.querySelector('#trust-concierge-placeholder')).toBeNull();

    expect(root.querySelector('app-guided-discovery')?.classList.contains('block')).toBe(true);
    expect(root.querySelector('app-trust-concierge')?.classList.contains('block')).toBe(true);

    const hrefs = Array.from(root.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/lancamentos');
    expect(hrefs).toContain('/lancamentos/prime-view');
    expect(hrefs).toContain('/bairros');
    expect(hrefs).toContain('/bairros/estoril');
    expect(hrefs).toContain('/bairros/prado');
  });

  it('includes primary sections, headings, and internal cross-links in initial SSR HTML', async () => {
    const previousGlobals = new Map<string, unknown>();
    for (const key of Object.getOwnPropertyNames(globalThis)) {
      try {
        previousGlobals.set(key, Reflect.get(globalThis, key));
      } catch {
        // Ignore inaccessible globals
      }
    }
    const previousDomAdapter = ɵgetDOM();
    let html: string;
    try {
      html = await renderApplication(
        (context) =>
          bootstrapApplication(
            HomePageComponent,
            {
              providers: [
                provideServerRendering(),
                provideClientHydration(withEventReplay(), withIncrementalHydration()),
                ...createMockProviders(),
              ],
            },
            context,
          ),
        {
          document: '<!doctype html><html><body><app-home-page></app-home-page></body></html>',
          url: '/',
        },
      );
    } finally {
      ɵsetRootDomAdapter(previousDomAdapter);
      for (const key of Object.getOwnPropertyNames(globalThis)) {
        if (!previousGlobals.has(key)) {
          Reflect.deleteProperty(globalThis, key);
        }
      }
      for (const [key, value] of previousGlobals) {
        try {
          if (Reflect.get(globalThis, key) !== value) {
            Reflect.set(globalThis, key, value);
          }
        } catch {
          // Ignore read-only globals
        }
      }
    }

    expect(html).toContain('Lançamentos selecionados em BH');
    expect(html).toContain('Filtrar por objetivo ou bairro em BH');
    expect(html).toContain('Atendimento claro em BH');
    expect(html).not.toContain('<app-next-journey');
    expect(html).toContain('/lancamentos/prime-view');
    expect(html).toContain('/bairros/estoril');
    expect(html).toContain('/bairros/prado');

    expect(html).not.toMatch(/<h2[^>]*visibility:\s*hidden/i);
    expect(html).not.toContain('featured-launches-placeholder');
    expect(html).not.toContain('guided-discovery-placeholder');
    expect(html).not.toContain('trust-concierge-placeholder');

    const preloadMatches =
      html.match(
        /<link\b[^>]*rel="preload"[^>]*as="image"[^>]*>|<link\b[^>]*as="image"[^>]*rel="preload"[^>]*>/gi,
      ) ?? [];
    expect(preloadMatches.length).toBeLessThanOrEqual(1);

    const highPriorityImgs = html.match(/<img\b[^>]*fetchpriority="high"[^>]*>/gi) ?? [];
    expect(highPriorityImgs).toHaveLength(1);
    expect(highPriorityImgs[0]).toContain('data-testid="hero-lead-cover-image"');
    expect(highPriorityImgs[0]).toContain('loading="eager"');
    expect(highPriorityImgs[0]).toContain(`sizes="${HOME_LEAD_IMAGE_SIZES}"`);

    const launchCoverImgs =
      html.match(/<img\b[^>]*data-testid="lancamentos-cover-image"[^>]*>/gi) ?? [];
    expect(launchCoverImgs.length).toBeGreaterThan(0);
    const leadLaunch = LANCAMENTOS[0]!;
    for (const secondaryImg of launchCoverImgs) {
      expect(secondaryImg).toContain('loading="lazy"');
      expect(secondaryImg).not.toContain('fetchpriority="high"');
      expect(secondaryImg).not.toContain(`data-slug="${leadLaunch.slug}"`);
    }

    const leadHeadingPattern = new RegExp(
      `<h[23]\\b[^>]*>[\\s\\S]*?${leadLaunch.nome}[\\s\\S]*?</h[23]>`,
      'gi',
    );
    expect(html.match(leadHeadingPattern) ?? []).toHaveLength(1);

    // Footer + cobogo backdrop + guided discovery + trust concierge
    const deferData = extractNghDeferData(html);
    expect(Object.keys(deferData)).toHaveLength(4);
    expect(html).toMatch(/<app-footer\b[^>]*ngb="d\d+"/);
  });
});
