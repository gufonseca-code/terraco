import { ɵgetDOM, ɵsetRootDomAdapter } from '@angular/common';
import {
  Component,
  InjectionToken,
  inject,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import {
  bootstrapApplication,
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideRouter } from '@angular/router';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH } from '../../core/bairros.data';
import { BairrosService } from '../../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { UtmService } from '../../core/utm.service';
import { extractNghDeferData } from '../../testing/ssr-hydration-test.utils';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

const TRANSPARENT_PIXEL_GIF =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const MOCK_LAUNCH_WITH_CONTEXT: Lancamento = {
  slug: 'prime-view',
  nome: 'Prime View',
  tagline: '2 quartos no Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua Teste, 100',
  badge: 'Lançamento',
  tags: ['2 quartos'],
  quartos: '2 quartos',
  metragem: '58 m²',
  tipologias: 'Tipo e Garden',
  vagas: '1 vaga',
  precoAPartirDe: 500_000,
  resumo: 'Resumo do empreendimento.',
  corCapa: 'moss',
  imagem: '/images/lancamentos/prime-view/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Fachada do Prime View',
  diferenciais: ['Varanda gourmet'],
  entorno: [{ local: 'Supernosso Estoril', tempo: '4 min a pé' }],
  contextoBairro: {
    titulo: 'Indicadores do Estoril',
    fonte: 'Fonte: Pesquisa local',
    indicadores: [
      { valor: 'R$ 12.500', rotulo: 'Preço médio do m²' },
      { valor: '94%', rotulo: 'Liquidez na região' },
    ],
    resumoDemanda: 'Demanda consistente por 2 quartos no bairro.',
  },
  whatsappMensagem: 'Olá, gostaria de saber mais sobre o Prime View.',
};

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];

  observe(): void {
    // No-op in jsdom unit tests.
  }

  unobserve(): void {
    // No-op in jsdom unit tests.
  }

  disconnect(): void {
    // No-op in jsdom unit tests.
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

const TEST_SSR_LAUNCH = new InjectionToken<Lancamento>('TEST_SSR_LAUNCH');

@Component({
  selector: 'app-ssr-launch-host',
  imports: [PrimeViewLandingComponent],
  template: '<app-prime-view-landing [item]="item" />',
})
class SsrLaunchHostComponent {
  readonly item = inject(TEST_SSR_LAUNCH);
}

function createMockProviders() {
  return [
    provideZonelessChangeDetection(),
    provideRouter([]),
    {
      provide: LancamentosService,
      useValue: {
        lancamentos: signal<Lancamento[]>([...LANCAMENTOS]),
        isLoadingList: signal(false),
      },
    },
    {
      provide: BairrosService,
      useValue: {
        bairros: signal([...BAIRROS_BH]),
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

describe('PrimeViewLandingComponent', () => {
  beforeAll(() => {
    if (!('IntersectionObserver' in globalThis)) {
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        writable: true,
        value: MockIntersectionObserver,
      });
    }
  });

  describe('semantic definition lists', () => {
    let fixture: ComponentFixture<PrimeViewLandingComponent>;

    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [PrimeViewLandingComponent],
        deferBlockBehavior: DeferBlockBehavior.Playthrough,
        providers: [provideZonelessChangeDetection(), provideRouter([])],
      });
      fixture = TestBed.createComponent(PrimeViewLandingComponent);
      fixture.componentRef.setInput('item', MOCK_LAUNCH_WITH_CONTEXT);
    });

    it('orders <dt> before <dd> inside every <dl> > div while preserving flex-col-reverse for neighborhood stats', async () => {
      await fixture.whenStable();

      const dlGroups = Array.from(
        fixture.nativeElement.querySelectorAll('dl > div'),
      ) as HTMLElement[];
      expect(dlGroups.length).toBeGreaterThan(0);

      for (const group of dlGroups) {
        const children = Array.from(group.children);
        const firstDtIndex = children.findIndex((el) => el.tagName === 'DT');
        const firstDdIndex = children.findIndex((el) => el.tagName === 'DD');
        expect(firstDtIndex).toBeGreaterThanOrEqual(0);
        expect(firstDdIndex).toBeGreaterThan(firstDtIndex);
      }

      const statGroups = dlGroups.filter((group) => group.classList.contains('flex-col-reverse'));
      expect(statGroups.length).toBe(2);
      expect(statGroups[0]?.children[0]?.tagName).toBe('DT');
      expect(statGroups[0]?.children[0]?.textContent?.trim()).toBe('Preço médio do m²');
      expect(statGroups[0]?.children[1]?.tagName).toBe('DD');
      expect(statGroups[0]?.children[1]?.textContent?.trim()).toBe('R$ 12.500');
    });
  });

  describe('secondary hero preview images', () => {
    let fixture: ComponentFixture<PrimeViewLandingComponent>;
    let component: PrimeViewLandingComponent;

    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');

    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [PrimeViewLandingComponent],
        deferBlockBehavior: DeferBlockBehavior.Manual,
        providers: [provideZonelessChangeDetection(), provideRouter([])],
      });
      fixture = TestBed.createComponent(PrimeViewLandingComponent);
      component = fixture.componentInstance;

      if (!primeView) {
        throw new Error('Expected prime-view launch fixture in LANCAMENTOS');
      }

      fixture.componentRef.setInput('item', primeView);
    });

    it('gates secondary hero preview images behind a desktop media query with lazy low-priority fallback', async () => {
      await fixture.whenStable();

      const secondaryPreviews = component.heroSecondaryImages();
      expect(secondaryPreviews.length).toBeGreaterThan(0);

      const pictures = Array.from(
        fixture.nativeElement.querySelectorAll('picture'),
      ) as HTMLPictureElement[];
      expect(pictures).toHaveLength(secondaryPreviews.length);

      secondaryPreviews.forEach((preview, index) => {
        const picture = pictures[index];
        expect(picture).toBeDefined();
        if (!picture) return;
        const source = picture.querySelector('source');
        const img = picture.querySelector('img');

        expect(source).not.toBeNull();
        expect(source?.getAttribute('media')).toBe('(min-width: 1024px)');
        expect(source?.getAttribute('srcset')).toBe(preview.url);

        expect(img).not.toBeNull();
        expect(img?.getAttribute('src')).toBe(TRANSPARENT_PIXEL_GIF);
        expect(img?.getAttribute('src')).not.toBe(preview.url);
        expect(img?.getAttribute('loading')).toBe('lazy');
        expect(img?.getAttribute('fetchpriority')).toBe('low');
        expect(img?.getAttribute('decoding')).toBe('async');
        expect(img?.getAttribute('alt')).toBe(preview.alt);
      });
    });

    it('opens the lightbox for the selected secondary preview when clicked', async () => {
      await fixture.whenStable();

      const secondaryPreviews = component.heroSecondaryImages();
      const firstPreview = secondaryPreviews[0];
      expect(firstPreview).toBeDefined();
      if (!firstPreview) return;
      const previewButton = fixture.nativeElement.querySelector(
        `button[aria-label="Ampliar foto: ${firstPreview.alt}"]`,
      ) as HTMLButtonElement | null;

      expect(previewButton).not.toBeNull();
      previewButton?.click();
      await fixture.whenStable();

      expect(component.lightboxOpen()).toBe(true);
      expect(component.lightboxIndex()).toBe(
        component.galleryImages().findIndex((media) => media.url === firstPreview.url),
      );
    });

    it('opens the lightbox scoped to a category or media mode when triggered from gallery or hero', async () => {
      fixture.componentRef.setInput('item', {
        ...primeView!,
        videos: [
          {
            title: 'Tour guiado Prime View',
            url: 'https://www.youtube-nocookie.com/embed/abc123',
          },
        ],
      });
      await fixture.whenStable();

      component.openLightboxForCategory({ category: 'apartamento', index: 1 });
      await fixture.whenStable();
      expect(component.lightboxOpen()).toBe(true);
      expect(component.lightboxMode()).toBe('photos');
      expect(component.lightboxCategory()).toBe('apartamento');
      expect(component.lightboxIndex()).toBe(1);

      component.openMediaHub('video');
      await fixture.whenStable();
      expect(component.lightboxOpen()).toBe(true);
      expect(component.lightboxMode()).toBe('video');
    });
  });
});

describe('PrimeViewLandingComponent SSR and initial content', () => {
  for (const launch of LANCAMENTOS) {
    it(`renders floor plans, simulator (when priced), and cross-links for /lancamentos/${launch.slug}`, async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [PrimeViewLandingComponent],
        deferBlockBehavior: DeferBlockBehavior.Playthrough,
        providers: createMockProviders(),
      });

      const fixture = TestBed.createComponent(PrimeViewLandingComponent);
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      const text = root.textContent ?? '';

      expect(text).toContain('Plantas e tipologias');
      expect(text).toContain(`Converse direto sobre o ${launch.nome}`);
      expect(root.querySelector('app-next-journey')).toBeNull();

      const floorPlansHost = root.querySelector('app-launch-floor-plans');
      expect(floorPlansHost?.classList.contains('block')).toBe(true);

      const plantasSection = root.querySelector('#plantas');
      expect(plantasSection).not.toBeNull();
      expect(plantasSection?.getAttribute('aria-hidden')).not.toBe('true');

      if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
        const simulatorSection = root.querySelector('#simulador');
        expect(simulatorSection).not.toBeNull();
        expect(simulatorSection?.getAttribute('aria-hidden')).not.toBe('true');
      }

      const hrefs = Array.from(root.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
      expect(hrefs).toContain('/lancamentos');
      expect(text).toContain(`Guia do bairro ${launch.bairro}`);
    });
  }

  it('routes floor plan inquiry to #contato-whatsapp with selected plan title and area', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    if (!primeView || !primeView.plantas?.length) {
      throw new Error('Expected prime-view launch fixture with floor plans');
    }

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: createMockProviders(),
    });

    const fixture = TestBed.createComponent(PrimeViewLandingComponent);
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const inquireAction = root.querySelector<HTMLAnchorElement>(
      '[data-testid="floor-plan-inquire-action"]',
    );
    expect(inquireAction).not.toBeNull();
    inquireAction!.click();
    await fixture.whenStable();

    const firstPlan = primeView.plantas[0]!;
    const preview =
      root.querySelector('[data-testid="launch-whatsapp-preview"]')?.textContent ?? '';
    const planBanner =
      root.querySelector('[data-testid="launch-whatsapp-selected-plan"]')?.textContent ?? '';
    expect(planBanner).toContain(firstPlan.titulo);
    expect(planBanner).toContain(firstPlan.metragem);
    expect(preview).toContain(firstPlan.titulo);
    expect(preview).toContain(firstPlan.metragem);

    const clearBtn = root.querySelector<HTMLButtonElement>(
      '[data-testid="launch-whatsapp-clear-plan"]',
    );
    clearBtn!.click();
    await fixture.whenStable();

    expect(root.querySelector('[data-testid="launch-whatsapp-selected-plan"]')).toBeNull();
  });

  it('routes hero CTA to #condicoes when a launch has no floor plans', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: createMockProviders(),
    });

    const fixture = TestBed.createComponent(PrimeViewLandingComponent);
    fixture.componentRef.setInput('item', { ...MOCK_LAUNCH_WITH_CONTEXT, plantas: [] });
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const heroCta = root.querySelector<HTMLAnchorElement>('app-launch-hero-header a.terraco-btn');
    expect(heroCta).not.toBeNull();
    expect(heroCta?.getAttribute('href')).toBe('#condicoes');
    expect(heroCta?.textContent?.trim()).toBe('Ver condições e tabela');
    expect(root.querySelector('#plantas')).toBeNull();
    expect(root.querySelector('#condicoes')).not.toBeNull();
  });

  it('shows Dúvidas in sticky navigation when launch has FAQs and hides it when FAQs are absent', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    if (!primeView || !primeView.faqs?.length) {
      throw new Error('Expected prime-view launch fixture with FAQs');
    }

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: createMockProviders(),
    });

    const fixture = TestBed.createComponent(PrimeViewLandingComponent);
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.hasFaqs()).toBe(true);
    expect(
      root.querySelector('app-launch-section-nav a[href="#perguntas-frequentes"]'),
    ).not.toBeNull();
    expect(root.querySelector('#perguntas-frequentes')).not.toBeNull();

    fixture.componentRef.setInput('item', { ...primeView, faqs: [] });
    await fixture.whenStable();

    expect(fixture.componentInstance.hasFaqs()).toBe(false);
    expect(root.querySelector('app-launch-section-nav a[href="#perguntas-frequentes"]')).toBeNull();
    expect(root.querySelector('#perguntas-frequentes')).toBeNull();
  });

  it('includes floor plans, simulator, and cross-links in initial SSR HTML across all four launch routes', async () => {
    const previousGlobals = new Map<string, unknown>();
    for (const key of Object.getOwnPropertyNames(globalThis)) {
      try {
        previousGlobals.set(key, Reflect.get(globalThis, key));
      } catch {
        // Ignore inaccessible globals
      }
    }
    const previousDomAdapter = ɵgetDOM();
    try {
      for (const launch of LANCAMENTOS) {
        const html = await renderApplication(
          (context) =>
            bootstrapApplication(
              SsrLaunchHostComponent,
              {
                providers: [
                  provideServerRendering(),
                  provideClientHydration(withEventReplay(), withIncrementalHydration()),
                  { provide: TEST_SSR_LAUNCH, useValue: launch },
                  ...createMockProviders(),
                ],
              },
              context,
            ),
          {
            document:
              '<!doctype html><html><body><app-ssr-launch-host></app-ssr-launch-host></body></html>',
            url: '/',
          },
        );

        expect(html, `SSR HTML for ${launch.slug} should include floor plans`).toContain(
          'Plantas e tipologias',
        );
        expect(
          html,
          `SSR HTML for ${launch.slug} should include contextual neighborhood guide link`,
        ).toContain(`Guia do bairro ${launch.bairro}`);
        expect(
          html,
          `SSR HTML for ${launch.slug} should not render app-next-journey`,
        ).not.toContain('<app-next-journey');
        expect(
          html,
          `SSR HTML for ${launch.slug} should not mount any third-party iframe during SSR`,
        ).not.toContain('<iframe');
        expect(
          html,
          `SSR HTML for ${launch.slug} should not have empty plantas placeholder`,
        ).not.toMatch(/id="plantas"[^>]*aria-hidden="true"/);
        expect(
          html,
          `SSR HTML for ${launch.slug} should not have empty simulador placeholder`,
        ).not.toMatch(/id="simulador"[^>]*aria-hidden="true"/);

        if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
          expect(html, `SSR HTML for ${launch.slug} should include simulator`).toContain(
            'id="simulador"',
          );
        }

        const deferData = extractNghDeferData(html);
        const hasPilaresOrEntorno = Boolean(
          launch.pilares?.length || launch.diferenciais.length > 0 || launch.entorno?.length,
        );
        const hasPrice = typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0;
        const hasPaymentConditions = Boolean(
          hasPrice && (launch.condicoesEspeciais?.length || launch.comparativoMercado?.length),
        );
        const hasGallery = Boolean(launch.galeria?.length);
        const hasOtherLaunches = LANCAMENTOS.some((item) => item.slug !== launch.slug);

        const expectedDeferCount =
          3 + // floor plans, launch journey, whatsapp intent strip
          (hasPilaresOrEntorno ? 1 : 0) +
          (hasPaymentConditions ? 1 : 0) +
          (hasPrice ? 1 : 0) + // simulator
          (hasGallery ? 1 : 0) +
          (hasOtherLaunches ? 1 : 0);

        expect(
          Object.keys(deferData),
          `SSR HTML for ${launch.slug} should serialize ${expectedDeferCount} incremental hydration boundaries`,
        ).toHaveLength(expectedDeferCount);
        expect(html).toMatch(/<app-launch-journey\b[^>]*ngb="d\d+"/);
        expect(html).toMatch(/<app-launch-whatsapp-intent-strip\b[^>]*ngb="d\d+"/);
      }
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
  });
});
