import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection, signal, type Type } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { BAIRROS_BH } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { SeoService } from '../core/seo.service';
import { BairroDetailPageComponent } from './bairro-detail.page';
import { BairrosPageComponent } from './bairros.page';
import { CompararPageComponent } from './comparar.page';
import { HomePageComponent } from './home.page';
import { LancamentoDetailPageComponent } from './lancamento-detail.page';
import { LancamentosPageComponent } from './lancamentos.page';
import { LegalPageComponent } from './legal.page';
import { NotFoundPageComponent } from './not-found.page';

class StubIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[] = [];

  observe(): void {
    // No-op stub for jsdom
  }
  unobserve(): void {
    // No-op stub for jsdom
  }
  disconnect(): void {
    // No-op stub for jsdom
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

const LEGACY_MAIN_IDS = ['homepage', 'bairros-index', 'bairro-detail', 'legal-content'] as const;

describe('Unified main#main-content landmark across all 7 page components', () => {
  let originalIntersectionObserver: typeof IntersectionObserver | undefined;
  let originalMatchMedia: typeof window.matchMedia | undefined;

  beforeEach(() => {
    originalIntersectionObserver = globalThis.IntersectionObserver;
    originalMatchMedia = window.matchMedia;
    globalThis.IntersectionObserver = StubIntersectionObserver;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    if (originalIntersectionObserver) {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    }
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  async function renderPage<T>(
    component: Type<T>,
    inputs: Record<string, unknown> = {},
  ): Promise<HTMLElement> {
    const testBairros = BAIRROS_BH.map((bairro) => ({ ...bairro, media: undefined }));

    TestBed.configureTestingModule({
      imports: [component],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
        {
          provide: SeoService,
          useValue: {
            updateHomeMeta: vi.fn(),
            updateLancamentosMeta: vi.fn(),
            updateLancamentoDetailMeta: vi.fn(),
            updateBairrosIndexMeta: vi.fn(),
            updateBairroMeta: vi.fn(),
            clearBairroJsonLd: vi.fn(),
            updateLegalMeta: vi.fn(),
            updateCompararMeta: vi.fn(),
            updateNotFoundMeta: vi.fn(),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(testBairros).asReadonly(),
            isLoadingDetail: signal(false).asReadonly(),
            getBySlug: (slug: string) => testBairros.find((b) => b.slug === slug),
            loadBairros: vi.fn().mockResolvedValue(testBairros),
            loadBySlug: vi.fn().mockResolvedValue(testBairros[0]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(component);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const pageCases: readonly {
    name: string;
    component: Type<unknown>;
    inputs?: Record<string, unknown>;
  }[] = [
    { name: 'HomePageComponent', component: HomePageComponent },
    { name: 'LancamentosPageComponent', component: LancamentosPageComponent },
    {
      name: 'LancamentoDetailPageComponent',
      component: LancamentoDetailPageComponent,
      inputs: { slug: 'prime-view' },
    },
    { name: 'BairrosPageComponent', component: BairrosPageComponent },
    { name: 'CompararPageComponent', component: CompararPageComponent },
    {
      name: 'BairroDetailPageComponent',
      component: BairroDetailPageComponent,
      inputs: { slug: 'estoril' },
    },
    {
      name: 'LegalPageComponent (privacidade)',
      component: LegalPageComponent,
      inputs: { kind: 'privacidade' },
    },
    {
      name: 'LegalPageComponent (termos)',
      component: LegalPageComponent,
      inputs: { kind: 'termos' },
    },
    { name: 'NotFoundPageComponent', component: NotFoundPageComponent },
  ];

  for (const pageCase of pageCases) {
    it(`${pageCase.name} renders a single <main id="main-content" tabindex="-1"> with 58px top scroll margin`, async () => {
      const host = await renderPage(pageCase.component, pageCase.inputs);

      const mains = host.querySelectorAll('main');
      expect(mains).toHaveLength(1);

      const main = mains[0] as HTMLElement;
      expect(main.id).toBe('main-content');
      expect(main.getAttribute('tabindex')).toBe('-1');
      expect(main.classList.contains('scroll-mt-[58px]')).toBe(true);

      for (const legacyId of LEGACY_MAIN_IDS) {
        expect(host.querySelector(`#${legacyId}`)).toBeNull();
      }
    });
  }
});
