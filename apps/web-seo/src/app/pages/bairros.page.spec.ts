import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../app.config';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { renderComponentForSsrHydration } from '../testing/ssr-hydration-test.utils';
import { BairrosPageComponent } from './bairros.page';

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function getVisibleText(anchor: HTMLAnchorElement): string {
  const clone = anchor.cloneNode(true) as HTMLAnchorElement;
  for (const srOnly of clone.querySelectorAll('.sr-only')) {
    srOnly.remove();
  }
  return normalizeWhitespace(clone.textContent ?? '');
}

function getAccessibleName(anchor: HTMLAnchorElement): string {
  const ariaLabel = anchor.getAttribute('aria-label');
  if (ariaLabel !== null) {
    return normalizeWhitespace(ariaLabel);
  }
  const imgAlts = Array.from(anchor.querySelectorAll('img'))
    .map((img) => img.getAttribute('alt') ?? '')
    .filter((alt) => alt.trim().length > 0);
  const textContent = normalizeWhitespace(anchor.textContent ?? '');
  return normalizeWhitespace([textContent, ...imgAlts].join(' '));
}

function createBairro(
  overrides: Partial<BairroGuide> & { slug: string; nome: string },
): BairroGuide {
  return {
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: `Lançamentos no ${overrides.nome} | Terraço`,
    descricaoSeo: `Guia do bairro ${overrides.nome}.`,
    resumo: `Resumo do bairro ${overrides.nome}.`,
    mobilidade: `Mobilidade do bairro ${overrides.nome}.`,
    servicos: `Serviços do bairro ${overrides.nome}.`,
    perfilImoveis: `Perfil de imóveis no ${overrides.nome}.`,
    matchBairros: [overrides.nome],
    faqs: [],
    published: true,
    ...overrides,
  };
}

describe('BairrosPageComponent', () => {
  async function renderWithBairros(
    bairros: readonly BairroGuide[],
    lancamentos: readonly Lancamento[] = [],
    options: { isLoadingLaunches?: boolean; isLoadingBairros?: boolean } = {},
  ): Promise<ComponentFixture<BairrosPageComponent>> {
    const bairrosSignal = signal<readonly BairroGuide[]>(bairros).asReadonly();
    const lancamentosSignal = signal<readonly Lancamento[]>(lancamentos).asReadonly();
    const isLoadingBairrosSignal = signal<boolean>(options.isLoadingBairros ?? false).asReadonly();
    const isLoadingLaunchesSignal = signal<boolean>(
      options.isLoadingLaunches ?? false,
    ).asReadonly();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairrosPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: { bairros: bairrosSignal, isLoadingList: isLoadingBairrosSignal },
        },
        {
          provide: LancamentosService,
          useValue: { lancamentos: lancamentosSignal, isLoadingList: isLoadingLaunchesSignal },
        },
        { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();
    return fixture;
  }

  function getCardMediaLinks(fixture: ComponentFixture<BairrosPageComponent>): HTMLAnchorElement[] {
    const articles = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('article'));
    return articles
      .map((article) => article.querySelector<HTMLAnchorElement>(':scope > div:first-child a'))
      .filter((anchor): anchor is HTMLAnchorElement => anchor !== null);
  }

  it('renders neighborhood-specific accessible names and routes Ver lançamentos to /bairros/:slug#bairro-lancamentos', async () => {
    const fixture = await renderWithBairros(BAIRROS_BH, LANCAMENTOS);
    const component = fixture.componentInstance;

    const rows = component.filteredRows();
    expect(rows.length).toBeGreaterThan(0);

    const articles = Array.from(fixture.nativeElement.querySelectorAll('article')) as HTMLElement[];
    expect(articles.length).toBe(rows.length);

    expect(fixture.nativeElement.querySelectorAll('a[href^="/lancamentos?"]')).toHaveLength(0);

    rows.forEach((row, idx) => {
      const article = articles[idx];
      expect(article).toBeDefined();
      if (!article) return;
      const links = Array.from(
        article.querySelectorAll('app-editorial-link a'),
      ) as HTMLAnchorElement[];

      const guideLink = links[0];
      expect(guideLink).toBeDefined();
      if (!guideLink) return;
      expect(guideLink.getAttribute('href')).toBe(`/bairros/${row.bairro.slug}`);
      expect(guideLink.textContent?.trim()).toBe(`Ler guia do bairro ${row.bairro.nome}`);
      expect(guideLink.querySelector('span:not(.sr-only)')?.textContent).toBe('Ler guia do bairro');
      expect(guideLink.querySelector('span.sr-only')?.textContent).toBe(` ${row.bairro.nome}`);
      expect(guideLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

      if (row.launchCount > 0) {
        const launchesLink = links[1];
        const expectedSuffix = row.isNearbyOnly
          ? `próximos de ${row.bairro.nome}`
          : `em ${row.bairro.nome}`;

        expect(launchesLink).toBeDefined();
        if (!launchesLink) return;
        expect(launchesLink.getAttribute('href')).toBe(
          `/bairros/${row.bairro.slug}#bairro-lancamentos`,
        );
        expect(launchesLink.getAttribute('rel')).toBeNull();
        expect(launchesLink.textContent?.trim()).toBe(`Ver lançamentos ${expectedSuffix}`);
        expect(launchesLink.querySelector('span:not(.sr-only)')?.textContent).toBe(
          'Ver lançamentos',
        );
        expect(launchesLink.querySelector('span.sr-only')?.textContent).toBe(` ${expectedSuffix}`);
        expect(launchesLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      } else {
        expect(links.length).toBe(1);
      }
    });
  });

  it('renders descriptive media alt text while preserving visible caption and sr-only destination context on card links', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'estoril',
        nome: 'Estoril',
        media: {
          url: '/images/lancamentos/prime-view/cover.webp',
          alt: 'Fachada do Prime View no Estoril',
          width: 1024,
          height: 614,
          caption: 'Prime View · Estoril',
        },
      }),
    ]);

    const [link] = getCardMediaLinks(fixture);
    expect(link).toBeTruthy();
    if (!link) return;
    expect(link.hasAttribute('aria-label')).toBe(false);

    const img = link.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('alt')).toBe('Fachada do Prime View no Estoril');

    const visibleText = getVisibleText(link);
    const accessibleName = getAccessibleName(link);

    expect(visibleText).toBe('Prime View · Estoril');
    expect(accessibleName).toContain(visibleText);
    expect(accessibleName).toContain('Fachada do Prime View no Estoril');
    expect(accessibleName).toContain('ler guia do bairro Estoril');
  });

  it('omits empty caption pill and keeps image alt plus sr-only destination label when media caption is empty or whitespace', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'prado',
        nome: 'Prado',
        media: {
          url: '/images/lancamentos/brumadinho-165/cover.webp',
          alt: 'Fachada no Prado',
          width: 1024,
          height: 614,
          caption: '   ',
        },
      }),
      createBairro({
        slug: 'serrano',
        nome: 'Serrano',
        media: {
          url: '/images/lancamentos/horizon/cover.webp',
          alt: 'Fachada no Serrano',
          width: 1024,
          height: 614,
          caption: '',
        },
      }),
    ]);

    const links = getCardMediaLinks(fixture);
    expect(links).toHaveLength(2);

    for (const [index, expected] of [
      { nome: 'Prado', alt: 'Fachada no Prado' },
      { nome: 'Serrano', alt: 'Fachada no Serrano' },
    ].entries()) {
      const link = links[index];
      expect(link).toBeDefined();
      if (!link) continue;
      expect(link.hasAttribute('aria-label')).toBe(false);
      expect(link.querySelector('img')?.getAttribute('alt')).toBe(expected.alt);
      expect(getVisibleText(link)).toBe('');
      const accessibleName = getAccessibleName(link);
      expect(accessibleName).toContain(expected.alt);
      expect(accessibleName).toContain(`Ler guia do bairro ${expected.nome}`);
    }
  });

  it('falls back to the neighborhood name for img alt when media.alt is empty or whitespace', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'estoril',
        nome: 'Estoril',
        media: {
          url: '/images/lancamentos/prime-view/cover.webp',
          alt: '',
          width: 1024,
          height: 614,
          caption: 'Prime View · Estoril',
        },
      }),
      createBairro({
        slug: 'prado',
        nome: 'Prado',
        media: {
          url: '/images/lancamentos/brumadinho-165/cover.webp',
          alt: '   ',
          width: 1024,
          height: 614,
          caption: '',
        },
      }),
    ]);

    const links = getCardMediaLinks(fixture);
    expect(links).toHaveLength(2);
    expect(links[0]?.querySelector('img')?.getAttribute('alt')).toBe('Estoril');
    expect(links[1]?.querySelector('img')?.getAttribute('alt')).toBe('Prado');
  });

  it('computes @else fallback card link accessible name from visible text plus sr-only destination context', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'savassi',
        nome: 'Savassi',
        media: undefined,
      }),
    ]);

    const [link] = getCardMediaLinks(fixture);
    expect(link).toBeTruthy();
    if (!link) return;
    expect(link.hasAttribute('aria-label')).toBe(false);
    expect(link.querySelector('img')).toBeNull();

    const visibleText = getVisibleText(link);
    const accessibleName = getAccessibleName(link);

    expect(visibleText).toBe('Pré-lançamento em curadoria · Savassi');
    expect(accessibleName.startsWith(visibleText)).toBe(true);
    expect(accessibleName).toContain('ler guia do bairro Savassi');
  });

  it('includes below-the-fold CTA, next journey, footer, and incremental hydration boundaries in initial SSR HTML', async () => {
    const bairrosSignal = signal<readonly BairroGuide[]>(BAIRROS_BH).asReadonly();
    const lancamentosSignal = signal<readonly Lancamento[]>(LANCAMENTOS).asReadonly();

    const { html, deferData } = await renderComponentForSsrHydration(BairrosPageComponent, {
      document: '<!doctype html><html><body><app-bairros-page></app-bairros-page></body></html>',
      url: '/',
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        { provide: BairrosService, useValue: { bairros: bairrosSignal } },
        { provide: LancamentosService, useValue: { lancamentos: lancamentosSignal } },
        { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    expect(html).toContain('<app-bairro-decision-profile-cta');
    expect(html).not.toContain('<app-next-journey');
    expect(html).toContain('id="contato"');
    expect(html).toContain('<app-footer-cobogo-backdrop');

    // Footer + cobogo backdrop + decision profile CTA
    expect(Object.keys(deferData)).toHaveLength(3);
    expect(html).toMatch(/<app-bairro-decision-profile-cta\b[^>]*ngb="d\d+"/);
    expect(html).toMatch(/<app-footer\b[^>]*ngb="d\d+"/);
  });

  it('shows a neutral loading pill instead of Pré-lançamento while launches load', async () => {
    const fixture = await renderWithBairros(BAIRROS_BH, [], { isLoadingLaunches: true });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Carregando lançamentos…');
    expect(root.textContent).not.toContain('Pré-lançamento · Guia do bairro');

    fixture.destroy();
  });

  it('renders a loading placeholder inside @empty during initial hydration when bairros list is empty', async () => {
    const fixture = await renderWithBairros([], [], { isLoadingBairros: true });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[aria-label="Carregando bairros"]')).not.toBeNull();
    expect(root.textContent).not.toContain('Nenhum bairro encontrado neste filtro');

    fixture.destroy();
  });

  it('renders @empty recovery state on zero-match filter and resets to todos when clicking Ver todos os bairros', async () => {
    const fixture = await renderWithBairros(BAIRROS_BH, []);
    const component = fixture.componentInstance;

    component.setFilter('com-lancamentos');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('article')).toHaveLength(0);
    expect(root.textContent).toContain('Nenhum bairro encontrado neste filtro');

    const resetButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => normalizeWhitespace(btn.textContent ?? '') === 'Ver todos os bairros',
    );
    expect(resetButton).toBeDefined();
    expect(resetButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(resetButton?.classList.contains('bg-action')).toBe(false);
    resetButton?.click();
    await fixture.whenStable();

    expect(component.selectedFilter()).toBe('todos');
    expect(root.querySelectorAll('article').length).toBe(BAIRROS_BH.length);

    fixture.destroy();
  });

  it('renders inline recovery card with Tentar novamente button when listError is true and recovers on retry', async () => {
    const bairrosSignal = signal<readonly BairroGuide[]>([]);
    const listErrorSignal = signal<boolean>(true);
    const isLoadingListSignal = signal<boolean>(false);
    const retryList = vi.fn().mockImplementation(async () => {
      listErrorSignal.set(false);
      bairrosSignal.set(BAIRROS_BH);
      return BAIRROS_BH;
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairrosPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: bairrosSignal,
            isLoadingList: isLoadingListSignal,
            listError: listErrorSignal,
            retryList,
          },
        },
        {
          provide: LancamentosService,
          useValue: { lancamentos: signal(LANCAMENTOS), isLoadingList: signal(false) },
        },
        { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('main')).toHaveLength(1);
    expect(root.textContent).toContain('Não foi possível carregar os bairros agora');

    const retryButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((btn) =>
      btn.textContent?.includes('Tentar novamente'),
    );
    expect(retryButton).toBeDefined();
    expect(retryButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(retryButton?.classList.contains('bg-action')).toBe(false);
    retryButton?.click();
    await fixture.whenStable();

    expect(retryList).toHaveBeenCalledTimes(1);
    expect(root.querySelectorAll('article').length).toBe(BAIRROS_BH.length);

    fixture.destroy();
  });

  it('renders inline recovery card with Tentar novamente button and single main landmark when @boundary catches an error', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const shouldThrow = signal<boolean>(true);
    const retryList = vi.fn().mockImplementation(async () => {
      shouldThrow.set(false);
      return BAIRROS_BH;
    });

    try {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BairrosPageComponent],
        deferBlockBehavior: DeferBlockBehavior.Playthrough,
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          { provide: IMAGE_LOADER, useValue: terracoImageLoader },
          {
            provide: BairrosService,
            useValue: {
              bairros: signal(BAIRROS_BH),
              isLoadingList: signal(false),
              listError: signal(false),
              retryList,
            },
          },
          {
            provide: LancamentosService,
            useValue: {
              lancamentos: signal(LANCAMENTOS),
              isLoadingList: () => {
                if (shouldThrow()) {
                  throw new Error('Simulated render failure inside /bairros @boundary');
                }
                return false;
              },
            },
          },
          { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
          {
            provide: UtmService,
            useValue: {
              buildWhatsAppUrl: (msg: string) =>
                `https://wa.me/test?text=${encodeURIComponent(msg)}`,
            },
          },
        ],
      });

      const fixture = TestBed.createComponent(BairrosPageComponent);
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelectorAll('main')).toHaveLength(1);
      expect(root.textContent).toContain('Não foi possível carregar os bairros agora');

      const retryButton = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
        (btn) => btn.textContent?.includes('Tentar novamente'),
      );
      expect(retryButton).toBeDefined();
      expect(retryButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
      expect(retryButton?.classList.contains('bg-action')).toBe(false);
      retryButton?.click();
      await fixture.whenStable();

      expect(retryList).toHaveBeenCalledTimes(1);
      expect(root.querySelectorAll('article').length).toBe(BAIRROS_BH.length);

      fixture.destroy();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('keeps neighborhood cards readable, shows inline launch recovery notice, and replaces Pré-lançamento pills when launches fail', async () => {
    const bairrosSignal = signal<readonly BairroGuide[]>(BAIRROS_BH);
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
      imports: [BairrosPageComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: bairrosSignal,
            isLoadingList: signal(false),
            listError: signal(false),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            isLoadingList: isLoadingLaunchesSignal,
            listError: launchesErrorSignal,
            retryList: retryLaunches,
          },
        },
        { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('article')).toHaveLength(BAIRROS_BH.length);
    expect(root.textContent).not.toContain('Pré-lançamento · Guia do bairro');
    expect(root.textContent).toContain('Lançamentos indisponíveis no momento');

    const notice = root.querySelector<HTMLElement>(
      '[data-testid="bairros-launches-error-recovery"]',
    );
    expect(notice).not.toBeNull();
    expect(notice?.getAttribute('role')).toBe('alert');

    const retryButton = notice?.querySelector<HTMLButtonElement>('button');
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

    expect(root.querySelector('[data-testid="bairros-launches-error-recovery"]')).toBeNull();
    expect(root.textContent).not.toContain('Lançamentos indisponíveis no momento');

    fixture.destroy();
  });

  it('updates inline neighborhood guide links when switching routine profiles in the decision CTA', async () => {
    const fixture = await renderWithBairros(BAIRROS_BH, LANCAMENTOS);
    const root = fixture.nativeElement as HTMLElement;
    const cta = root.querySelector('app-bairro-decision-profile-cta');
    expect(cta).not.toBeNull();

    const readGuideLinks = () =>
      Array.from(
        cta!.querySelectorAll<HTMLAnchorElement>('[data-testid="bairros-recommended-guides"] a'),
      ).map((anchor) => ({
        href: anchor.getAttribute('href'),
        text: normalizeWhitespace(anchor.textContent ?? ''),
      }));

    expect(readGuideLinks()).toEqual([
      { href: '/bairros/estoril', text: 'Ler guia · Estoril' },
      { href: '/bairros/serrano', text: 'Ler guia · Serrano' },
    ]);

    const profileButtons = Array.from(
      cta!.querySelectorAll<HTMLButtonElement>('div[role="group"] button'),
    );
    expect(profileButtons).toHaveLength(3);

    profileButtons[1]!.click();
    await fixture.whenStable();
    expect(readGuideLinks()).toEqual([
      { href: '/bairros/prado', text: 'Ler guia · Prado' },
      { href: '/bairros/santa-efigenia', text: 'Ler guia · Santa Efigênia' },
    ]);

    profileButtons[2]!.click();
    await fixture.whenStable();
    expect(readGuideLinks()).toEqual([
      { href: '/bairros/buritis', text: 'Ler guia · Buritis' },
      { href: '/bairros/estoril', text: 'Ler guia · Estoril' },
    ]);

    fixture.destroy();
  });

  it('omits unloaded or unpublished neighborhood slugs from the decision CTA guide links', async () => {
    const onlyEstoril = BAIRROS_BH.filter((item) => item.slug === 'estoril');
    const fixture = await renderWithBairros(onlyEstoril, LANCAMENTOS);
    const root = fixture.nativeElement as HTMLElement;
    const cta = root.querySelector('app-bairro-decision-profile-cta');
    expect(cta).not.toBeNull();

    const links = Array.from(
      cta!.querySelectorAll<HTMLAnchorElement>('[data-testid="bairros-recommended-guides"] a'),
    );
    expect(links.map((anchor) => anchor.getAttribute('href'))).toEqual(['/bairros/estoril']);

    const profileButtons = Array.from(
      cta!.querySelectorAll<HTMLButtonElement>('div[role="group"] button'),
    );
    profileButtons[1]!.click();
    await fixture.whenStable();
    expect(cta!.querySelector('[data-testid="bairros-recommended-guides"]')).toBeNull();

    fixture.destroy();
  });

  it('renders bairros-list as a single-column vertical stack without terraco-mobile-rail and with full-width mobile image sizes', async () => {
    const fixture = await renderWithBairros(BAIRROS_BH, LANCAMENTOS);
    const root = fixture.nativeElement as HTMLElement;

    const list = root.querySelector<HTMLElement>('[data-testid="bairros-list"]');
    expect(list).not.toBeNull();
    expect(list?.classList.contains('terraco-mobile-rail')).toBe(false);
    expect(list?.classList.contains('grid')).toBe(true);
    expect(list?.classList.contains('grid-cols-1')).toBe(true);
    expect(list?.classList.contains('divide-y')).toBe(true);
    expect(list?.classList.contains('divide-border-subtle')).toBe(true);
    expect(list?.classList.contains('border-y')).toBe(true);
    expect(list?.classList.contains('border-border-subtle')).toBe(true);

    const articles = Array.from(list?.querySelectorAll<HTMLElement>('article') ?? []);
    expect(articles.length).toBe(BAIRROS_BH.length);
    for (const article of articles) {
      expect(article.classList.contains('terraco-mobile-rail-item')).toBe(false);
    }

    const firstImg = articles[0]?.querySelector<HTMLImageElement>('img');
    expect(firstImg?.getAttribute('sizes')).toBe(
      '(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 480px',
    );

    fixture.destroy();
  });
});
