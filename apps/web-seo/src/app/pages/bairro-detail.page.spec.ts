import { IMAGE_LOADER } from '@angular/common';
import {
  Component,
  DOCUMENT,
  PLATFORM_ID,
  RESPONSE_INIT,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../app.config';
import { bairrosRoutes } from '../bairros.routes';
import { MAIN_CONTENT_ID } from '../components/layout/page-shell.component';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { bairroDetailResolver, bairrosListResolver } from '../core/bairros.resolvers';
import { BairrosService } from '../core/bairros.service';
import { type CatalogLoadStatus } from '../core/firestore-catalog.repository';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { lancamentosListResolver } from '../core/lancamentos.resolvers';
import { LancamentosService } from '../core/lancamentos.service';
import { JSONLD_SCRIPT_ID, SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { renderComponentForSsrHydration } from '../testing/ssr-hydration-test.utils';
import { BairroDetailPageComponent } from './bairro-detail.page';

@Component({
  selector: 'app-ssr-bairro-host',
  imports: [BairroDetailPageComponent],
  template: '<app-bairro-detail-page slug="estoril" />',
})
class SsrBairroDetailHostComponent {}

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
  options: { mockSeo?: boolean; isLoadingList?: boolean } = { mockSeo: true },
) {
  const bairrosSignal = signal<readonly BairroGuide[]>(bairros);
  const lancamentosSignal = signal<readonly Lancamento[]>(lancamentos);
  const isLoadingListSignal = signal<boolean>(options.isLoadingList ?? false);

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
        isLoadingList: isLoadingListSignal,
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
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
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
    expect(heroImg?.getAttribute('sizes')).toBe(
      '(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), (max-width: 1280px) calc(100vw - 64px), 1216px',
    );
    expect(heroImg?.getAttribute('srcset')).toContain('400w');
    expect(heroImg?.getAttribute('fetchpriority')).toBe('high');

    const cardImgs = Array.from(
      root.querySelectorAll('[data-testid="lancamentos-cover-image"]'),
    ) as HTMLImageElement[];
    expect(cardImgs.length).toBeGreaterThan(0);
    for (const cardImg of cardImgs) {
      expect(cardImg.getAttribute('fetchpriority')).not.toBe('high');
      expect(cardImg.getAttribute('loading')).toBe('lazy');
    }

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
    expect(mains[0]?.querySelector('main')).toBeNull();

    fixture.destroy();
  });

  it('renders TransientErrorPageComponent with retry button and single main landmark when @boundary catches a render error', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril');
    expect(estoril).toBeDefined();

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BairroDetailPageComponent],
        deferBlockBehavior: DeferBlockBehavior.Playthrough,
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
      expect(root.querySelector('app-transient-error-page')).not.toBeNull();
      expect(root.querySelector('app-not-found-page')).toBeNull();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe(
        'Não foi possível carregar esta página agora',
      );
      expect(root.textContent).toContain('Tentar novamente');

      const { mains, headers, footers } = getTopLevelLandmarks(root);
      expect(mains).toHaveLength(1);
      expect(headers).toHaveLength(1);
      expect(footers).toHaveLength(1);
      expect(mains[0]?.querySelector('main')).toBeNull();

      fixture.destroy();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('renders app-bairro-detail-skeleton without HTTP 503 or error metadata while loading, then renders detail or 404 on completion', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril')!;
    const currentBairro = signal<BairroGuide | undefined>(undefined);
    const detailStatus = signal<CatalogLoadStatus>('loading');
    const isLoadingDetail = signal<boolean>(true);
    const responseInit: ResponseInit = {};
    const updateBairroMeta = vi.fn();
    const updateNotFoundMeta = vi.fn();
    const updateTransientErrorMeta = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(BAIRROS_BH),
            isLoadingDetail,
            getBySlug: () => currentBairro(),
            getDetailStatus: () => detailStatus(),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            isLoadingList: signal(false),
          },
        },
        {
          provide: SeoService,
          useValue: { updateBairroMeta, updateNotFoundMeta, updateTransientErrorMeta },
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
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const skeleton = root.querySelector('app-bairro-detail-skeleton');
    expect(skeleton).not.toBeNull();
    expect(
      skeleton?.querySelector(
        '[role="status"][aria-busy="true"][aria-label="Carregando guia do bairro"]',
      ),
    ).not.toBeNull();
    expect(root.querySelector('app-transient-error-page')).toBeNull();
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(responseInit.status).toBeUndefined();
    expect(updateTransientErrorMeta).not.toHaveBeenCalled();
    expect(updateNotFoundMeta).not.toHaveBeenCalled();
    expect(updateBairroMeta).not.toHaveBeenCalled();

    const { mains, headers, footers } = getTopLevelLandmarks(root);
    expect(mains).toHaveLength(1);
    expect(headers).toHaveLength(1);
    expect(footers).toHaveLength(1);

    // Resolve with a neighborhood guide -> renders detail content and updates neighborhood SEO meta
    currentBairro.set(estoril);
    detailStatus.set('loaded');
    isLoadingDetail.set(false);
    await fixture.whenStable();

    expect(root.querySelector('app-bairro-detail-skeleton')).toBeNull();
    expect(root.querySelector('app-transient-error-page')).toBeNull();
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(root.querySelector('h1')?.textContent).toContain('Morar em Estoril, Belo Horizonte');
    expect(updateBairroMeta).toHaveBeenCalledWith(estoril, expect.any(Array));
    expect(updateTransientErrorMeta).not.toHaveBeenCalled();
    expect(updateNotFoundMeta).not.toHaveBeenCalled();

    // Transition to missing slug after load finishes -> renders 404 and updates not-found SEO meta
    currentBairro.set(undefined);
    detailStatus.set('not-found');
    await fixture.whenStable();

    expect(root.querySelector('app-not-found-page')).not.toBeNull();
    expect(updateNotFoundMeta).toHaveBeenCalled();

    fixture.destroy();
  });

  it('renders TransientErrorPageComponent with HTTP 503 on repository error and recovers on retry', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril')!;
    const currentBairro = signal<BairroGuide | undefined>(undefined);
    const detailStatus = signal<CatalogLoadStatus>('error');
    const isLoadingDetail = signal<boolean>(false);
    const responseInit: ResponseInit = {};
    const updateBairroMeta = vi.fn();
    const updateNotFoundMeta = vi.fn();
    const updateTransientErrorMeta = vi.fn();
    const retryBySlug = vi.fn().mockImplementation(async () => {
      detailStatus.set('loaded');
      currentBairro.set(estoril);
      return estoril;
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(BAIRROS_BH),
            isLoadingDetail,
            getBySlug: () => currentBairro(),
            getDetailStatus: () => detailStatus(),
            retryBySlug,
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            isLoadingList: signal(false),
          },
        },
        {
          provide: SeoService,
          useValue: { updateBairroMeta, updateNotFoundMeta, updateTransientErrorMeta },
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
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-transient-error-page')).not.toBeNull();
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(responseInit.status).toBe(503);
    expect(responseInit.statusText).toBe('Service Unavailable');
    expect(updateTransientErrorMeta).toHaveBeenCalled();
    expect(updateNotFoundMeta).not.toHaveBeenCalled();

    const retryButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((btn) =>
      btn.textContent?.includes('Tentar novamente'),
    );
    expect(retryButton).toBeDefined();
    retryButton?.click();
    await fixture.whenStable();

    expect(retryBySlug).toHaveBeenCalledWith('estoril');
    expect(root.querySelector('app-transient-error-page')).toBeNull();
    expect(root.querySelector('h1')?.textContent).toContain('Morar em Estoril, Belo Horizonte');

    fixture.destroy();
  });

  it('routes Buritis header catalog link to Estoril with nearby fallback label and caption', async () => {
    const fixture = await renderBairro('buritis');
    const root = fixture.nativeElement as HTMLElement;
    const header = root.querySelector('section[aria-labelledby="bairro-heading"] header');
    const catalogAnchor = header?.querySelector<HTMLAnchorElement>('a[href^="/lancamentos"]');

    expect(header?.textContent).toContain('1 lançamento nas proximidades');
    expect(catalogAnchor?.getAttribute('href')).toBe('/lancamentos?bairro=Estoril');
    expect(catalogAnchor?.getAttribute('rel')).toBe('nofollow');
    expect(catalogAnchor?.textContent?.trim()).toBe('Ver opções no Estoril no catálogo');
    expect(header?.textContent).toContain(
      'Sem lançamentos abertos no Buritis no momento · mostrando opção vizinha no Estoril',
    );

    const nearbySection = root.querySelector('section#bairro-lancamentos');
    const nearbyGuideLink = nearbySection?.querySelector<HTMLAnchorElement>(
      '[data-testid="bairro-nearby-guide-link"]',
    );
    expect(nearbyGuideLink).not.toBeNull();
    expect(nearbyGuideLink?.getAttribute('href')).toBe('/bairros/estoril');
    expect(nearbyGuideLink?.textContent?.trim()).toBe('Ler guia do Estoril');

    fixture.destroy();
  });

  it('omits nearby guide link when no published guide matches primaryNearbyBairro', async () => {
    const buritisOnly = BAIRROS_BH.filter((item) => item.slug === 'buritis');
    const fixture = await renderBairro('buritis', buritisOnly, LANCAMENTOS);
    const root = fixture.nativeElement as HTMLElement;
    const nearbySection = root.querySelector('section#bairro-lancamentos');

    expect(nearbySection?.textContent).toContain('A poucos minutos do Buritis');
    expect(nearbySection?.querySelector('[data-testid="bairro-nearby-guide-link"]')).toBeNull();

    fixture.destroy();
  });

  it('matches primaryNearbyBairro accent-insensitively and prevents self-links', async () => {
    const buritis = BAIRROS_BH.find((item) => item.slug === 'buritis')!;
    const santaEfigenia = BAIRROS_BH.find((item) => item.slug === 'santa-efigenia')!;
    const customBuritis: BairroGuide = {
      ...buritis,
      nearbyBairros: ['Santa Efigenia'],
    };

    const fixture = await renderBairro('buritis', [customBuritis, santaEfigenia], LANCAMENTOS);
    const root = fixture.nativeElement as HTMLElement;
    const nearbyGuideLink = root.querySelector<HTMLAnchorElement>(
      '[data-testid="bairro-nearby-guide-link"]',
    );
    expect(nearbyGuideLink?.getAttribute('href')).toBe('/bairros/santa-efigenia');
    expect(nearbyGuideLink?.textContent?.trim()).toBe('Ler guia do Santa Efigênia');
    fixture.destroy();

    const selfNearbyBuritis: BairroGuide = {
      ...buritis,
      matchBairros: ['Bairro Sem Match'],
      nearbyBairros: ['Buritis'],
    };
    const fakeBuritisLaunch: Lancamento = {
      ...LANCAMENTOS[0]!,
      slug: 'teste-buritis',
      bairro: 'Buritis',
    };
    const selfFixture = await renderBairro('buritis', [selfNearbyBuritis], [fakeBuritisLaunch]);
    const selfRoot = selfFixture.nativeElement as HTMLElement;
    expect(selfRoot.querySelector('[data-testid="bairro-nearby-guide-link"]')).toBeNull();
    selfFixture.destroy();
  });

  it('routes Estoril header catalog link to Estoril with default label and no nearby caption', async () => {
    const fixture = await renderBairro('estoril');
    const root = fixture.nativeElement as HTMLElement;
    const header = root.querySelector('section[aria-labelledby="bairro-heading"] header');
    const catalogAnchor = header?.querySelector<HTMLAnchorElement>('a[href^="/lancamentos"]');
    const sectionCatalogAnchor = root.querySelector<HTMLAnchorElement>(
      '#bairro-lancamentos a[href^="/lancamentos?"]',
    );

    expect(catalogAnchor?.getAttribute('href')).toBe('/lancamentos?bairro=Estoril');
    expect(catalogAnchor?.getAttribute('rel')).toBe('nofollow');
    expect(catalogAnchor?.textContent?.trim()).toBe('Abrir no catálogo completo');
    expect(sectionCatalogAnchor?.getAttribute('href')).toBe('/lancamentos?bairro=Estoril');
    expect(sectionCatalogAnchor?.getAttribute('rel')).toBe('nofollow');
    expect(header?.textContent).not.toContain('Sem lançamentos abertos');

    fixture.destroy();
  });

  it('routes header catalog link to /lancamentos without query params when neither direct nor nearby launches exist', async () => {
    const fixture = await renderBairro('serrano', BAIRROS_BH, []);
    const root = fixture.nativeElement as HTMLElement;
    const header = root.querySelector('section[aria-labelledby="bairro-heading"] header');
    const catalogAnchor = header?.querySelector<HTMLAnchorElement>('a[href^="/lancamentos"]');

    expect(header?.textContent).toContain('Pré-lançamento · Guia do bairro');
    expect(catalogAnchor?.getAttribute('href')).toBe('/lancamentos');
    expect(catalogAnchor?.getAttribute('rel')).toBeNull();
    expect(catalogAnchor?.textContent?.trim()).toBe('Abrir no catálogo completo');

    const emptyStateCatalogAnchor = root.querySelector<HTMLAnchorElement>(
      '#bairro-lancamentos a[href="/lancamentos"]',
    );
    expect(emptyStateCatalogAnchor?.getAttribute('rel')).toBeNull();

    fixture.destroy();
  });

  it('shows neutral loading badge and compact placeholders without flashing empty copy while launches load', async () => {
    const lancamentosSignal = signal<readonly Lancamento[]>([]);
    const isLoadingSignal = signal<boolean>(true);
    const bairrosSignal = signal<readonly BairroGuide[]>(BAIRROS_BH);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: bairrosSignal,
            getBySlug: (targetSlug: string) =>
              BAIRROS_BH.find((item) => item.slug === targetSlug.toLowerCase()),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            isLoadingList: isLoadingSignal,
          },
        },
        {
          provide: SeoService,
          useValue: { updateBairroMeta: vi.fn(), updateNotFoundMeta: vi.fn() },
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
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Carregando lançamentos…');
    expect(root.textContent).not.toContain('Pré-lançamento · Guia do bairro');
    expect(root.textContent).not.toContain('No momento não temos um lançamento aberto');
    expect(root.querySelector('[aria-label="Carregando lançamentos do bairro"]')).not.toBeNull();

    lancamentosSignal.set(LANCAMENTOS);
    isLoadingSignal.set(false);
    await fixture.whenStable();

    expect(root.textContent).not.toContain('Carregando lançamentos…');
    expect(root.textContent).toContain('lançamento ativo');
    expect(root.querySelector('[aria-label="Carregando lançamentos do bairro"]')).toBeNull();

    fixture.destroy();
  });

  it('registers lancamentos, bairros, and bairro resolvers on the bairros/:slug detail route', () => {
    const detailRoute = bairrosRoutes.find((route) => route.path === ':slug');
    expect(detailRoute?.resolve).toEqual({
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
      bairro: bairroDetailResolver,
    });
  });

  it('renders #outros-bairros-heading with peer links when other neighborhoods exist and omits it when otherBairros is empty', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril')!;
    const peerBairros = BAIRROS_BH.filter((item) => item.slug !== 'estoril');

    const populatedFixture = await renderBairro('estoril', BAIRROS_BH);
    const populatedRoot = populatedFixture.nativeElement as HTMLElement;
    expect(populatedRoot.querySelector('#outros-bairros-heading')).not.toBeNull();
    for (const peer of peerBairros) {
      expect(populatedRoot.querySelector(`a[href="/bairros/${peer.slug}"]`)).not.toBeNull();
    }
    populatedFixture.destroy();

    const soloFixture = await renderBairro('estoril', [estoril]);
    const soloRoot = soloFixture.nativeElement as HTMLElement;
    expect(soloRoot.querySelector('#outros-bairros-heading')).toBeNull();
    soloFixture.destroy();
  });

  it('renders all four sibling neighborhood chips under Outros bairros em Belo Horizonte when bairros list is populated', async () => {
    const fixture = await renderBairro('estoril');
    const root = fixture.nativeElement as HTMLElement;

    const heading = root.querySelector('#outros-bairros-heading');
    expect(heading?.textContent?.trim()).toBe('Outros bairros em Belo Horizonte');

    const section = heading?.closest('div')?.parentElement;
    const chipLabels = Array.from(
      section?.querySelectorAll<HTMLAnchorElement>('a[appm3chip]') ?? [],
    ).map((anchor) => anchor.textContent?.trim());
    expect(chipLabels).toEqual(['Prado', 'Santa Efigênia', 'Serrano', 'Buritis']);

    const indexLink = section?.querySelector<HTMLAnchorElement>('a[href="/bairros"]');
    expect(indexLink?.textContent).toContain('Ver índice de bairros');

    fixture.destroy();
  });

  it('hides the Outros bairros em Belo Horizonte block when otherBairros is empty', async () => {
    const estorilOnly = BAIRROS_BH.filter((item) => item.slug === 'estoril');
    const fixture = await renderBairro('estoril', estorilOnly);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#outros-bairros-heading')).toBeNull();
    expect(root.textContent).not.toContain('Outros bairros em Belo Horizonte');
    expect(root.textContent).not.toContain('Ver índice de bairros');

    fixture.destroy();
  });

  it('marks the bg-brand WhatsApp banner as a dark surface and uses inverse light CTA styling', async () => {
    const fixture = await renderBairro('estoril');

    const root = fixture.nativeElement as HTMLElement;
    const whatsappSection = root.querySelector<HTMLElement>(
      'section[aria-labelledby="bairro-whatsapp-heading"]',
    );
    expect(whatsappSection).not.toBeNull();

    const bannerContainer = whatsappSection?.querySelector<HTMLElement>('.bg-brand');
    expect(bannerContainer).not.toBeNull();
    expect(bannerContainer?.getAttribute('data-surface')).toBe('dark');

    const ctaLink = bannerContainer?.querySelector<HTMLAnchorElement>('a');
    expect(ctaLink).not.toBeNull();
    expect(ctaLink?.classList.contains('terraco-btn')).toBe(true);
    expect(ctaLink?.classList.contains('bg-canvas')).toBe(true);
    expect(ctaLink?.classList.contains('text-ink')).toBe(true);
    expect(ctaLink?.classList.contains('font-medium')).toBe(true);
    expect(ctaLink?.classList.contains('hover:bg-surface')).toBe(true);
    expect(ctaLink?.classList.contains('bg-action')).toBe(false);
    expect(ctaLink?.classList.contains('hover:bg-action-hover')).toBe(false);

    fixture.destroy();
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
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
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

  it('renders shared app-faq-accordion with ArrowDown, ArrowUp, Home, and End focus cycling', async () => {
    const fixture = await renderBairro('estoril');
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      const accordion = hostEl.querySelector('app-faq-accordion');
      expect(accordion).not.toBeNull();

      const triggers = Array.from(accordion!.querySelectorAll<HTMLButtonElement>('button'));
      expect(triggers.length).toBeGreaterThan(2);
      expect(triggers[0]?.getAttribute('aria-expanded')).toBe('true');
      expect(triggers[1]?.getAttribute('aria-expanded')).toBe('false');

      triggers[0]!.focus();
      triggers[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect(document.activeElement).toBe(triggers[1]);

      triggers[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      expect(document.activeElement).toBe(triggers[triggers.length - 1]);

      triggers[triggers.length - 1]!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      );
      expect(document.activeElement).toBe(triggers[triggers.length - 2]);

      triggers[triggers.length - 2]!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
      );
      expect(document.activeElement).toBe(triggers[0]);
    } finally {
      hostEl.remove();
      fixture.destroy();
    }
  });

  it('includes below-the-fold sections, anchors, and incremental hydration boundaries in initial SSR HTML', async () => {
    const { html, deferData } = await renderComponentForSsrHydration(SsrBairroDetailHostComponent, {
      document:
        '<!doctype html><html><body><app-ssr-bairro-host></app-ssr-bairro-host></body></html>',
      url: '/',
      providers: createSharedProviders(),
    });

    expect(html).toContain('id="bairro-lancamentos"');
    expect(html).toContain('id="bairro-whatsapp-heading"');
    expect(html).toContain('id="bairro-faq"');
    expect(html).toContain('id="contato"');
    expect(html).toContain('<app-faq-accordion');
    expect(html).not.toContain('<app-next-journey');
    expect(html).toContain('<app-footer-cobogo-backdrop');

    // Footer + cobogo backdrop + launch rail + WhatsApp CTA + FAQ accordion
    expect(Object.keys(deferData)).toHaveLength(5);
    expect(html).toMatch(/<app-faq-accordion\b[^>]*ngb="d\d+"/);
    expect(html).toMatch(/<app-footer\b[^>]*ngb="d\d+"/);

    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const faqTriggers = Array.from(
      parsed.querySelectorAll<HTMLButtonElement>('app-faq-accordion button[aria-expanded]'),
    );
    const faqPanels = Array.from(
      parsed.querySelectorAll<HTMLElement>('app-faq-accordion [role="region"]'),
    );
    expect(faqTriggers[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(faqPanels.length).toBeGreaterThan(1);
    for (const panel of faqPanels) {
      expect(panel.hasAttribute('inert')).toBe(false);
    }

    const mapPlaceholder = parsed.querySelector<HTMLElement>(
      '[data-testid="bairro-detail-map"] [role="region"]',
    );
    expect(mapPlaceholder).not.toBeNull();
    expect(mapPlaceholder?.getAttribute('aria-hidden')).toBeNull();
    expect(mapPlaceholder?.getAttribute('aria-label')).toBe('Mapa de lançamentos em Estoril');
    const mapsLink = mapPlaceholder?.querySelector<HTMLAnchorElement>(
      'a[href^="https://www.google.com/maps/search/"]',
    );
    expect(mapsLink).not.toBeNull();
    expect(mapsLink?.getAttribute('target')).toBe('_blank');
    expect(mapsLink?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('falls back to neighborhood name, city, and state in googleMapsHref when geo coordinates are absent', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril')!;
    const withoutGeo: BairroGuide = {
      ...estoril,
      geo: undefined,
    };
    const fixture = await renderBairro('estoril', [withoutGeo], LANCAMENTOS);

    expect(fixture.componentInstance.googleMapsHref()).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${withoutGeo.nome}, ${withoutGeo.cidade} - ${withoutGeo.uf}`)}`,
    );
    fixture.destroy();
  });

  it('keeps neighborhood guide readable and renders inline recovery card inside #bairro-lancamentos when launches fail', async () => {
    const lancamentosSignal = signal<readonly Lancamento[]>([]);
    const isLoadingLaunchesSignal = signal<boolean>(false);
    const launchesErrorSignal = signal<boolean>(true);
    let resolveRetry!: (value: readonly Lancamento[]) => void;

    const retryLaunches = vi.fn().mockImplementation(() => {
      isLoadingLaunchesSignal.set(true);
      return new Promise<readonly Lancamento[]>((resolve) => {
        resolveRetry = resolve;
      });
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        ...createSharedProviders(BAIRROS_BH, []),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            isLoadingList: isLoadingLaunchesSignal,
            listError: launchesErrorSignal,
            retryList: retryLaunches,
          },
        },
      ],
    });

    doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('Morar em Estoril, Belo Horizonte');
    expect(root.querySelector('#bairro-guia-heading')?.textContent).toContain(
      'O dia a dia em Estoril',
    );
    expect(root.textContent).not.toContain('Pré-lançamento · Guia do bairro');
    expect(root.textContent).toContain('Lançamentos indisponíveis no momento');

    const launchesSection = root.querySelector<HTMLElement>('#bairro-lancamentos');
    expect(launchesSection).not.toBeNull();
    expect(launchesSection?.textContent).not.toContain(
      'No momento não temos um lançamento aberto dentro do',
    );

    const recoveryCard = launchesSection?.querySelector<HTMLElement>(
      '[data-testid="bairro-launches-error-recovery"]',
    );
    expect(recoveryCard).not.toBeNull();
    expect(recoveryCard?.getAttribute('role')).toBe('alert');

    const retryButton = recoveryCard?.querySelector<HTMLButtonElement>('button');
    expect(retryButton).not.toBeNull();
    expect(retryButton?.textContent?.trim()).toBe('Tentar novamente');

    retryButton?.click();
    await fixture.whenStable();

    expect(retryLaunches).toHaveBeenCalledTimes(1);
    expect(retryButton?.disabled).toBe(true);
    expect(retryButton?.getAttribute('aria-busy')).toBe('true');
    expect(retryButton?.textContent?.trim()).toBe('Tentando novamente…');

    lancamentosSignal.set(LANCAMENTOS);
    launchesErrorSignal.set(false);
    isLoadingLaunchesSignal.set(false);
    resolveRetry(LANCAMENTOS);
    await fixture.whenStable();

    expect(root.querySelector('[data-testid="bairro-launches-error-recovery"]')).toBeNull();
    expect(launchesSection?.querySelectorAll('app-launch-card').length).toBeGreaterThan(0);

    fixture.destroy();
  });
});
