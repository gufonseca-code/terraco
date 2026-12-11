import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import {
  CONSENT_BANNER_INSET_ID,
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  STORAGE_KEY,
  ViewportInsetsService,
  type Lancamento,
  type LancamentoSummary,
} from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { FavoritesTrayComponent } from './favorites-tray.component';

const MOCK_LAUNCHES: readonly Lancamento[] = [
  {
    slug: 'prime-view',
    nome: 'Prime View',
    tagline: '',
    bairro: 'Estoril',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '2 quartos',
    metragem: '65 m²',
    tipologias: '2 quartos',
    vagas: '1 vaga',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/prime-view.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Prime View',
    diferenciais: ['Varanda gourmet'],
    whatsappMensagem: '',
    published: true,
  },
  {
    slug: 'upside-square',
    nome: 'Upside Square',
    tagline: '',
    bairro: 'Prado',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '1 quarto',
    metragem: '45 m²',
    tipologias: 'Studio',
    vagas: '1 vaga',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/upside-square.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Upside Square',
    diferenciais: ['Rooftop'],
    whatsappMensagem: '',
    published: true,
  },
  {
    slug: 'horizon',
    nome: 'Horizon',
    tagline: '',
    bairro: 'Buritis',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '3 quartos',
    metragem: '95 m²',
    tipologias: 'Cobertura',
    vagas: '2 vagas',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/horizon.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Horizon',
    diferenciais: ['Piscina'],
    whatsappMensagem: '',
    published: true,
  },
];

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let favoritesService: FavoritesService;
  let liveAnnouncer: LiveAnnouncerService;
  let loadBySlugMock: ReturnType<typeof vi.fn>;
  let loadBySlugsMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    loadBySlugMock = vi.fn(() => Promise.resolve(undefined));
    loadBySlugsMock = vi.fn(() => Promise.resolve([]));
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadBySlug: loadBySlugMock,
            loadBySlugs: loadBySlugsMock,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
    favoritesService = TestBed.inject(FavoritesService);
    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it('renders a persistent sr-only role="status" inside the dialog and announces removals while open', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('horizon');
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open');
    });

    const dialogStatus = dialog.querySelector(
      '[data-testid="favorites-dialog-status"]',
    ) as HTMLElement | null;
    expect(dialogStatus).not.toBeNull();
    expect(dialogStatus?.getAttribute('role')).toBe('status');
    expect(dialogStatus?.getAttribute('aria-live')).toBe('polite');
    expect(dialogStatus?.getAttribute('aria-atomic')).toBe('true');

    component.open();
    await fixture.whenStable();

    component.removeLaunch('prime-view');
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['horizon']);
    expect(dialogStatus?.textContent?.trim()).toBe(
      'Prime View removido dos salvos. 1 lançamento salvo.',
    );

    // Removing the last item closes the dialog and announces via the root LiveAnnouncerService.
    component.removeLaunch('horizon');
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([]);
    expect(liveAnnouncer.message()).toBe('Horizon removido dos salvos. Nenhum lançamento salvo.');
  });

  it('clears all favorites in one call and emits a single announcement', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('horizon');
    await fixture.whenStable();

    const clearSpy = vi.spyOn(favoritesService, 'clear');
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');

    component.clearAll();
    await fixture.whenStable();

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(favoritesService.favorites()).toEqual([]);
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(liveAnnouncer.message()).toBe('Todos os lançamentos salvos foram removidos.');
  });

  it('calls loadBySlugs once with all saved slugs on open() instead of calling loadBySlug in a loop', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('horizon');
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });

    component.open();
    await fixture.whenStable();

    expect(loadBySlugsMock).toHaveBeenCalledTimes(1);
    expect(loadBySlugsMock).toHaveBeenCalledWith(['prime-view', 'horizon']);
    expect(loadBySlugMock).not.toHaveBeenCalled();
  });

  it('renders the tray action CTA with the moss variant instead of Terracotta primary', async () => {
    favoritesService.toggle('prime-view');
    await fixture.whenStable();

    const trayButton = fixture.nativeElement.querySelector(
      'aside button',
    ) as HTMLButtonElement | null;
    expect(trayButton).not.toBeNull();
    expect(trayButton?.textContent?.trim()).toBe('Ver salvo');
    expect(trayButton?.classList.contains('bg-brand')).toBe(true);
    expect(trayButton?.classList.contains('terraco-btn-moss')).toBe(true);
    expect(trayButton?.classList.contains('bg-action')).toBe(false);

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement | null;
    expect(aside?.classList.contains('transition-[bottom]')).toBe(true);
    expect(aside?.classList.contains('duration-[var(--duration-ui)]')).toBe(true);
    expect(aside?.classList.contains('ease-[var(--ease-ui)]')).toBe(true);
    expect(aside?.classList.contains('motion-reduce:transition-none')).toBe(true);
  });

  it('renders share buttons in both the floating tray and comparison dialog footer with ?comparar= URL', async () => {
    favoritesService.addMany(['prime-view', 'horizon']);
    await fixture.whenStable();

    const trayShareHost = fixture.nativeElement.querySelector(
      'aside app-share-button',
    ) as HTMLElement | null;
    const trayShareButton = trayShareHost?.querySelector('button') as HTMLButtonElement | null;
    const trayShareLabel = trayShareButton?.querySelector('span') as HTMLElement | null;
    expect(trayShareHost?.classList.contains('hidden')).toBe(false);
    expect(trayShareHost?.classList.contains('inline-flex')).toBe(true);
    expect(trayShareButton).not.toBeNull();
    expect(trayShareButton?.classList.contains('min-h-[44px]')).toBe(true);
    expect(trayShareButton?.classList.contains('min-w-[44px]')).toBe(true);
    expect(trayShareLabel?.classList.contains('hidden')).toBe(true);
    expect(trayShareLabel?.classList.contains('sm:inline')).toBe(true);
    expect(trayShareButton?.getAttribute('aria-label')).toBe('Compartilhar lançamentos salvos');
    expect(trayShareButton?.getAttribute('aria-haspopup')).toBe('menu');
    expect(component.comparisonShareUrl()).toContain('/comparar?comparar=prime-view,horizon');

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    component.open();
    await fixture.whenStable();

    const footerShareButton = dialog.querySelector(
      'footer app-share-button button',
    ) as HTMLButtonElement | null;
    expect(footerShareButton).not.toBeNull();
    expect(footerShareButton?.getAttribute('aria-label')).toBe('Compartilhar link do comparativo');
  });

  it('opens the comparison dialog once when pendingComparisonOpen is set and clears the flag', async () => {
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open');
    });

    // Existing favorite is preserved when merging parsed ?comparar= slugs (unknown slugs ignored in savedLaunches)
    favoritesService.toggle('upside-square');
    const parsed = favoritesService.parseComparisonParam('prime-view,unknown-slug,horizon');
    favoritesService.addMany(parsed);
    favoritesService.pendingComparisonOpen.set(true);
    await fixture.whenStable();

    expect(favoritesService.pendingComparisonOpen()).toBe(false);
    expect(component.isOpen()).toBe(true);
    expect(component.savedLaunches().map((launch) => launch.slug)).toEqual([
      'upside-square',
      'prime-view',
      'horizon',
    ]);
    expect(loadBySlugMock).toHaveBeenCalledWith('unknown-slug');
  });

  it('excludes removed slugs from comparisonShareUrl', async () => {
    favoritesService.addMany(['prime-view', 'removed-slug']);
    await fixture.whenStable();

    expect(component.savedCount()).toBe(1);
    expect(component.comparisonShareUrl()).toContain('/lancamentos?comparar=prime-view');
    expect(component.comparisonShareUrl()).not.toContain('removed-slug');
  });

  it('restores focus to an external navbar opener button when closing the dialog opened via pendingComparisonOpen', async () => {
    const externalOpener = document.createElement('button');
    externalOpener.type = 'button';
    externalOpener.textContent = 'Comparar 1';
    document.body.appendChild(externalOpener);

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    });

    try {
      favoritesService.toggle('prime-view');
      await fixture.whenStable();

      favoritesService.pendingComparisonOpener.set(externalOpener);
      favoritesService.pendingComparisonOpen.set(true);
      await fixture.whenStable();

      expect(component.isOpen()).toBe(true);

      component.close();
      await fixture.whenStable();

      expect(component.isOpen()).toBe(false);
      expect(document.activeElement).toBe(externalOpener);
    } finally {
      externalOpener.remove();
    }
  });
});

describe('FavoritesTrayComponent focus lifecycle and scrollable table', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let hostEl: HTMLElement;
  let mainEl: HTMLElement;
  let favoritesService: FavoritesService;
  const slugs = MOCK_LAUNCHES.map((l) => l.slug);

  function stubDialogMethods(dialog: HTMLDialogElement): void {
    dialog.showModal = () => {
      dialog.setAttribute('open', '');
    };
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
  }

  beforeEach(async () => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: () => Promise.resolve(undefined),
            loadBySlugs: () => Promise.resolve([]),
          },
        },
      ],
    });

    favoritesService = TestBed.inject(FavoritesService);

    mainEl = document.createElement('main');
    mainEl.setAttribute('tabindex', '-1');
    document.body.appendChild(mainEl);

    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    const dialog = hostEl.querySelector<HTMLDialogElement>('dialog')!;
    stubDialogMethods(dialog);

    for (const slug of slugs) {
      favoritesService.toggle(slug);
    }
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
    mainEl.remove();
    window.localStorage.clear();
  });

  it('adds keyboard-scrollable region attributes to the comparison table wrapper', async () => {
    component.open();
    await fixture.whenStable();

    const tableRegion = hostEl.querySelector<HTMLElement>(
      '[role="region"][aria-label="Tabela comparativa de lançamentos"]',
    );
    expect(tableRegion).not.toBeNull();
    expect(tableRegion?.getAttribute('tabindex')).toBe('0');
  });

  it('restores focus to the floating tray trigger button when closing the comparison dialog', async () => {
    const initialTrigger = hostEl.querySelector<HTMLButtonElement>('aside button')!;
    initialTrigger.focus();
    initialTrigger.click();
    await fixture.whenStable();
    expect(component.isOpen()).toBe(true);

    const closeButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar comparador"]',
    )!;
    closeButton.focus();
    closeButton.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(false);
    const remountedTrigger = hostEl.querySelector<HTMLButtonElement>('aside button')!;
    expect(document.activeElement).toBe(remountedTrigger);
  });

  it('hands off focus to adjacent Remover button and falls back to main when last launch is removed', async () => {
    component.open();
    await fixture.whenStable();

    // Remove first launch -> focus moves to the new first Remover button (originally 2nd launch)
    const initialRemoveButtons = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(initialRemoveButtons.length).toBe(3);

    initialRemoveButtons[0]?.focus();
    initialRemoveButtons[0]?.click();
    await fixture.whenStable();

    const afterFirstRemove = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(afterFirstRemove.length).toBe(2);
    expect(document.activeElement).toBe(afterFirstRemove[0]);

    // Remove last item in remaining pair -> focus moves to the previous remaining Remover button
    afterFirstRemove[1]?.focus();
    afterFirstRemove[1]?.click();
    await fixture.whenStable();

    const afterSecondRemove = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(afterSecondRemove.length).toBe(1);
    expect(document.activeElement).toBe(afterSecondRemove[0]);

    // Remove final launch -> dialog closes and focus lands on <main>
    afterSecondRemove[0]?.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(false);
    expect(component.savedCount()).toBe(0);
    expect(document.activeElement).toBe(mainEl);
  });

  it('moves focus to main landmark when clearAll unmounts the tray', async () => {
    const clearButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Limpar lançamentos salvos"]',
    )!;
    clearButton.focus();
    clearButton.click();
    await fixture.whenStable();

    expect(component.savedCount()).toBe(0);
    expect(hostEl.querySelector('aside')).toBeNull();
    expect(document.activeElement).toBe(mainEl);
  });
});

describe('FavoritesTrayComponent mobile tray, consent deferral, and hydration skeletons', () => {
  const originalMatchMedia = window.matchMedia;

  function mockMobileMatchMedia(matches: boolean): { trigger: (next: boolean) => void } {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const mql = {
      matches,
      media: '(max-width: 639.98px)',
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.delete(listener);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
    };

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => mql),
    });

    return {
      trigger: (next: boolean) => {
        mql.matches = next;
        for (const listener of listeners) {
          listener({ matches: next, media: mql.media } as MediaQueryListEvent);
        }
      },
    };
  }

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    vi.restoreAllMocks();
  });

  it('renders compact mobile tray classes, shortened copy, and 44x44 icon clear button', async () => {
    mockMobileMatchMedia(true);

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const favoritesService = TestBed.inject(FavoritesService);
    favoritesService.toggle('prime-view');
    await fixture.whenStable();

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement | null;
    expect(aside).not.toBeNull();
    expect(aside?.classList.contains('min-w-0')).toBe(true);
    expect(aside?.classList.contains('overflow-hidden')).toBe(false);
    expect(aside?.textContent).toContain('1 salvo');

    const trayShareHost = aside?.querySelector('app-share-button') as HTMLElement | null;
    const trayShareBtn = trayShareHost?.querySelector('button') as HTMLButtonElement | null;
    expect(trayShareHost?.classList.contains('hidden')).toBe(false);
    expect(trayShareHost?.classList.contains('inline-flex')).toBe(true);
    expect(trayShareBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(trayShareBtn?.classList.contains('min-w-[44px]')).toBe(true);

    const clearBtn = aside?.querySelector<HTMLButtonElement>(
      'button[aria-label="Limpar lançamentos salvos"]',
    );
    expect(clearBtn).not.toBeNull();
    expect(clearBtn?.classList.contains('min-h-[44px]')).toBe(true);
    expect(clearBtn?.classList.contains('min-w-[44px]')).toBe(true);
    expect(clearBtn?.querySelector('svg')).not.toBeNull();

    favoritesService.toggle('upside-square');
    await fixture.whenStable();
    expect(aside?.textContent).toContain('2 salvos');
  });

  it('defers the floating tray on mobile while ConsentBannerComponent inset is active and reveals it once dismissed', async () => {
    const media = mockMobileMatchMedia(true);

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const favoritesService = TestBed.inject(FavoritesService);
    const viewportInsets = TestBed.inject(ViewportInsetsService);

    viewportInsets.register(CONSENT_BANNER_INSET_ID, 'bottom', 168);
    favoritesService.toggle('prime-view');
    await fixture.whenStable();

    // Deferred on mobile while consent banner is open
    expect(fixture.componentInstance.isTrayDeferredByConsent()).toBe(true);
    expect(fixture.nativeElement.querySelector('aside')).toBeNull();

    // Switching to desktop immediately allows stacking above consent banner
    media.trigger(false);
    await fixture.whenStable();
    expect(fixture.componentInstance.isTrayDeferredByConsent()).toBe(false);
    expect(fixture.nativeElement.querySelector('aside')).not.toBeNull();

    // Back to mobile -> deferred again until consent banner unregisters
    media.trigger(true);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('aside')).toBeNull();

    viewportInsets.unregister(CONSENT_BANNER_INSET_ID);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('aside')).not.toBeNull();
  });

  it('renders adaptive 1-column, 2-column, and paginated 3-launch mobile comparison matrix without a wide table', async () => {
    mockMobileMatchMedia(true);

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const component = fixture.componentInstance;
    const favoritesService = TestBed.inject(FavoritesService);
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn(() => dialog.removeAttribute('open'));

    // 1 launch -> single full-width column, no table, no pagination
    favoritesService.toggle('prime-view');
    await fixture.whenStable();
    component.open();
    await fixture.whenStable();

    expect(dialog.querySelector('table')).toBeNull();
    const matrix = dialog.querySelector('[data-testid="mobile-comparison-matrix"]');
    expect(matrix).not.toBeNull();
    expect(matrix?.getAttribute('role')).toBe('table');
    expect(matrix?.getAttribute('aria-labelledby')).toBe('favorites-dialog-title');
    expect(matrix?.querySelectorAll('[role="rowgroup"]').length).toBe(2);
    expect(dialog.querySelector('[data-testid="mobile-comparison-pagination"]')).toBeNull();

    const singleHeaders = dialog.querySelector('[data-testid="mobile-comparison-headers"]');
    expect(singleHeaders?.getAttribute('role')).toBe('row');
    expect(singleHeaders?.classList.contains('grid-cols-1')).toBe(true);
    expect(singleHeaders?.classList.contains('grid-cols-2')).toBe(false);
    expect(singleHeaders?.querySelectorAll('[role="columnheader"]').length).toBe(2);
    expect(singleHeaders?.querySelector('[role="columnheader"].sr-only')?.textContent?.trim()).toBe(
      'Especificação',
    );
    expect(singleHeaders?.querySelectorAll('h3 a').length).toBe(1);
    expect(matrix?.querySelectorAll('[role="rowheader"]').length).toBeGreaterThanOrEqual(8);
    expect(matrix?.querySelectorAll('[role="cell"]').length).toBeGreaterThanOrEqual(8);

    // 2 launches -> two equal columns, no pagination
    favoritesService.toggle('upside-square');
    await fixture.whenStable();
    expect(dialog.querySelector('[data-testid="mobile-comparison-pagination"]')).toBeNull();
    const pairHeaders = dialog.querySelector('[data-testid="mobile-comparison-headers"]');
    expect(pairHeaders?.classList.contains('grid-cols-2')).toBe(true);
    expect(pairHeaders?.querySelectorAll('[role="columnheader"]').length).toBe(3);
    expect(pairHeaders?.querySelectorAll('h3 a').length).toBe(2);
    expect(pairHeaders?.textContent).toContain('Prime View');
    expect(pairHeaders?.textContent).toContain('Upside Square');

    // 3 launches -> pair pagination controls appear, preserve focus at boundaries, and announce range
    favoritesService.toggle('horizon');
    await fixture.whenStable();
    const pagination = dialog.querySelector('[data-testid="mobile-comparison-pagination"]');
    const statusRegion = dialog.querySelector('[data-testid="favorites-dialog-status"]');
    expect(pagination).not.toBeNull();
    expect(pagination?.textContent).toContain('1–2 de 3');

    const prevBtn = pagination?.querySelector<HTMLButtonElement>(
      'button[aria-label="Ver par anterior de lançamentos"]',
    );
    const nextBtn = pagination?.querySelector<HTMLButtonElement>(
      'button[aria-label="Ver próximo par de lançamentos"]',
    );
    expect(prevBtn?.disabled).toBe(true);
    expect(nextBtn?.disabled).toBe(false);

    nextBtn?.focus();
    expect(document.activeElement).toBe(nextBtn);
    nextBtn?.click();
    await fixture.whenStable();

    expect(pagination?.textContent).toContain('2–3 de 3');
    expect(pairHeaders?.textContent).toContain('Upside Square');
    expect(pairHeaders?.textContent).toContain('Horizon');
    expect(pairHeaders?.textContent).not.toContain('Prime View');
    expect(nextBtn?.disabled).toBe(true);
    expect(prevBtn?.disabled).toBe(false);
    expect(document.activeElement).toBe(prevBtn);
    expect(statusRegion?.textContent?.trim()).toBe('Comparando 2–3 de 3: Upside Square, Horizon.');

    prevBtn?.click();
    await fixture.whenStable();

    expect(pagination?.textContent).toContain('1–2 de 3');
    expect(prevBtn?.disabled).toBe(true);
    expect(nextBtn?.disabled).toBe(false);
    expect(document.activeElement).toBe(nextBtn);
    expect(statusRegion?.textContent?.trim()).toBe(
      'Comparando 1–2 de 3: Prime View, Upside Square.',
    );

    // Removing a launch after pagination lets parent statusMessage take priority
    const removeFirstBtn = pairHeaders?.querySelector<HTMLButtonElement>(
      'button[aria-label="Remover Prime View dos salvos"]',
    );
    expect(removeFirstBtn).not.toBeNull();
    removeFirstBtn?.click();
    await fixture.whenStable();

    expect(dialog.querySelector('[data-testid="mobile-comparison-pagination"]')).toBeNull();
    expect(statusRegion?.textContent?.trim()).toBe(
      'Prime View removido dos salvos. 2 lançamentos salvos.',
    );
  });

  it('shows hydration skeletons for Condições especiais and Principais diferenciais without flashing Sob consulta before loadBySlugs settles', async () => {
    mockMobileMatchMedia(true);

    const summaries: LancamentoSummary[] = MOCK_LAUNCHES.slice(0, 2).map((item) => ({
      slug: item.slug,
      nome: item.nome,
      tagline: item.tagline,
      bairro: item.bairro,
      cidade: item.cidade,
      uf: item.uf,
      badge: item.badge,
      tags: item.tags,
      quartos: item.quartos,
      metragem: item.metragem,
      tipologias: item.tipologias,
      vagas: item.vagas,
      resumo: item.resumo,
      corCapa: item.corCapa,
      imagem: item.imagem,
      imagemWidth: item.imagemWidth,
      imagemHeight: item.imagemHeight,
      imagemAlt: item.imagemAlt,
    }));

    const fullDetails: Lancamento[] = [
      {
        ...MOCK_LAUNCHES[0]!,
        condicoesEspeciais: ['Entrada facilitada em 36x'],
        diferenciais: ['Varanda gourmet', 'Lazer no rooftop'],
      },
      {
        ...MOCK_LAUNCHES[1]!,
        condicoesEspeciais: ['Sinal a partir de 5%'],
        diferenciais: ['Coworking equipado'],
      },
    ];

    const detailCache = signal<ReadonlyMap<string, Lancamento>>(new Map());
    let resolveLoad!: (value: Lancamento[]) => void;
    const pendingLoad = new Promise<Lancamento[]>((resolve) => {
      resolveLoad = resolve;
    });

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly LancamentoSummary[]>(summaries),
            getBySlug: (slug: string) => detailCache().get(slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => pendingLoad),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const component = fixture.componentInstance;
    const favoritesService = TestBed.inject(FavoritesService);
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn(() => dialog.removeAttribute('open'));

    favoritesService.toggle('prime-view');
    favoritesService.toggle('upside-square');
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    // While hydrating: slugs are tracked, skeletons render for both rows, no "Sob consulta" flash
    expect(component.hydratingSlugs().has('prime-view')).toBe(true);
    expect(component.hydratingSlugs().has('upside-square')).toBe(true);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-condicoes"]').length).toBe(2);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-diferenciais"]').length).toBe(
      2,
    );
    expect(dialog.textContent).toContain('Condições especiais');
    expect(dialog.textContent).toContain('Principais diferenciais');

    // Resolve details -> skeletons clear and real copy renders
    detailCache.set(new Map(fullDetails.map((item) => [item.slug, item])));
    resolveLoad(fullDetails);
    await pendingLoad;
    await fixture.whenStable();

    expect(component.hydratingSlugs().size).toBe(0);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-condicoes"]').length).toBe(0);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-diferenciais"]').length).toBe(
      0,
    );
    expect(dialog.textContent).toContain('Entrada facilitada em 36x');
    expect(dialog.textContent).toContain('Varanda gourmet');
    expect(dialog.textContent).toContain('Coworking equipado');
  });

  it('uses dynamic 88dvh height, safe-area footer padding, split sticky headers on mobile and desktop, and singular vs plural copy', async () => {
    const media = mockMobileMatchMedia(true);

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const component = fixture.componentInstance;
    const favoritesService = TestBed.inject(FavoritesService);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      const dialog = hostEl.querySelector('dialog') as HTMLDialogElement;
      dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
      dialog.close = vi.fn(() => dialog.removeAttribute('open'));

      // Dynamic viewport height on <dialog>
      expect(dialog.classList.contains('max-h-[88dvh]')).toBe(true);
      expect(dialog.classList.contains('max-h-[90vh]')).toBe(false);

      // 1 saved launch on mobile -> singular copy + split scrolling thumbnails and sticky identity headers
      favoritesService.toggle('prime-view');
      await fixture.whenStable();
      component.open();
      await fixture.whenStable();

      const footer = dialog.querySelector('footer');
      expect(footer?.classList.contains('pb-[calc(1rem+env(safe-area-inset-bottom,0px))]')).toBe(
        true,
      );

      const mobileThumbnails = dialog.querySelector('[data-testid="mobile-comparison-thumbnails"]');
      const mobileHeaders = dialog.querySelector('[data-testid="mobile-comparison-headers"]');
      expect(mobileThumbnails).not.toBeNull();
      expect(mobileThumbnails?.classList.contains('sticky')).toBe(false);
      expect(mobileThumbnails?.querySelectorAll('img').length).toBe(1);
      expect(mobileHeaders?.classList.contains('sticky')).toBe(true);
      expect(mobileHeaders?.classList.contains('top-0')).toBe(true);
      expect(mobileHeaders?.classList.contains('z-20')).toBe(true);
      expect(mobileHeaders?.classList.contains('bg-elevated')).toBe(true);
      expect(mobileHeaders?.querySelectorAll('img').length).toBe(0);

      const shareButtonSingle = footer?.querySelector<HTMLButtonElement>('app-share-button button');
      const whatsappLinkSingle = footer?.querySelector<HTMLAnchorElement>('a[href]');
      expect(shareButtonSingle?.getAttribute('aria-label')).toBe(
        'Compartilhar link do lançamento salvo',
      );
      expect(whatsappLinkSingle?.textContent?.trim()).toBe(
        'Receber plantas e condições no meu WhatsApp',
      );
      expect(decodeURIComponent(component.whatsappComparatorHref())).toContain(
        'as plantas, tabela e condições no meu WhatsApp',
      );

      // Switch to desktop with 1 saved launch -> single table, Detalhes corner cell + split thead
      media.trigger(false);
      await fixture.whenStable();

      expect(dialog.querySelectorAll('table').length).toBe(1);
      expect(dialog.querySelectorAll('button[aria-label^="Remover "]').length).toBe(
        component.savedCount(),
      );

      const desktopThumbRow = dialog.querySelector('[data-testid="desktop-comparison-thumbnails"]');
      const desktopHeaderRow = dialog.querySelector('[data-testid="desktop-comparison-headers"]');
      expect(desktopThumbRow).not.toBeNull();
      expect(desktopThumbRow?.querySelectorAll('img').length).toBe(1);
      expect(desktopThumbRow?.querySelector('a')?.classList.contains('max-w-xs')).toBe(true);
      expect(desktopHeaderRow).not.toBeNull();
      expect(desktopHeaderRow?.querySelectorAll('img').length).toBe(0);

      const desktopHeaderCells = desktopHeaderRow?.querySelectorAll('th') ?? [];
      const cornerCell = desktopHeaderCells[0];
      const firstLaunchCell = desktopHeaderCells[1];
      expect(cornerCell?.textContent?.trim()).toBe('Detalhes');
      expect(cornerCell?.classList.contains('sticky')).toBe(true);
      expect(cornerCell?.classList.contains('top-0')).toBe(true);
      expect(cornerCell?.classList.contains('left-0')).toBe(true);
      expect(cornerCell?.classList.contains('z-30')).toBe(true);
      expect(cornerCell?.classList.contains('bg-elevated')).toBe(true);
      expect(firstLaunchCell?.classList.contains('sticky')).toBe(true);
      expect(firstLaunchCell?.classList.contains('top-0')).toBe(true);
      expect(firstLaunchCell?.classList.contains('z-20')).toBe(true);
      expect(firstLaunchCell?.classList.contains('bg-elevated')).toBe(true);

      // Add 2nd saved launch -> plural comparison copy restored and single table with 2 remove buttons
      favoritesService.toggle('upside-square');
      await fixture.whenStable();

      expect(dialog.querySelectorAll('table').length).toBe(1);
      const desktopRemoveButtons = Array.from(
        dialog.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
      );
      expect(desktopRemoveButtons.length).toBe(component.savedCount());
      expect(desktopRemoveButtons[0]?.classList.contains('min-w-[44px]')).toBe(true);

      const cornerCellPlural = dialog.querySelector(
        '[data-testid="desktop-comparison-headers"] th',
      );
      const shareButtonPlural = footer?.querySelector<HTMLButtonElement>('app-share-button button');
      const whatsappLinkPlural = footer?.querySelector<HTMLAnchorElement>('a[href]');
      expect(cornerCellPlural?.textContent?.trim()).toBe('Comparativo');
      expect(shareButtonPlural?.getAttribute('aria-label')).toBe(
        'Compartilhar link do comparativo',
      );
      expect(whatsappLinkPlural?.textContent?.trim()).toBe(
        'Receber esse comparativo no meu WhatsApp',
      );
      expect(decodeURIComponent(component.whatsappComparatorHref())).toContain(
        'Pode me enviar esse comparativo no meu WhatsApp?',
      );

      // Removing a launch on desktop hands off focus to the adjacent remaining remove button
      desktopRemoveButtons[0]?.focus();
      desktopRemoveButtons[0]?.click();
      await fixture.whenStable();

      const remainingRemoveButtons = Array.from(
        dialog.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
      );
      expect(remainingRemoveButtons.length).toBe(component.savedCount());
      expect(remainingRemoveButtons.length).toBe(1);
      expect(document.activeElement).toBe(remainingRemoveButtons[0]);
    } finally {
      hostEl.remove();
    }
  });

  it('renders Estágio, Preço por m², Entrada mínima, Somente diferenças filter, and restores focus on mobile launch removal', async () => {
    mockMobileMatchMedia(true);

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((l) => l.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const component = fixture.componentInstance;
    const favoritesService = TestBed.inject(FavoritesService);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      const dialog = hostEl.querySelector('dialog') as HTMLDialogElement;
      dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
      dialog.close = vi.fn(() => dialog.removeAttribute('open'));

      favoritesService.addMany(['prime-view', 'brumadinho-165', 'horizon']);
      await fixture.whenStable();

      component.open();
      await fixture.whenStable();

      expect(dialog.querySelector('[data-testid="comparison-row-estagio"]')?.textContent).toContain(
        'Estágio',
      );
      expect(
        dialog.querySelector('[data-testid="comparison-row-preco-m2"]')?.textContent,
      ).toContain('Preço por m²');
      expect(dialog.querySelector('[data-testid="comparison-row-entrada"]')?.textContent).toContain(
        'Entrada mínima',
      );

      const diffToggle = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="comparison-diff-toggle"]',
      );
      const statusRegion = dialog.querySelector('[data-testid="favorites-dialog-status"]');
      expect(diffToggle).not.toBeNull();
      expect(diffToggle?.getAttribute('aria-pressed')).toBe('false');

      diffToggle?.click();
      await fixture.whenStable();

      expect(diffToggle?.getAttribute('aria-pressed')).toBe('true');
      expect(statusRegion?.textContent?.trim()).toBe(
        'Exibindo somente atributos diferentes entre os lançamentos.',
      );

      // Removing the first launch on mobile restores focus to the next remaining Remover button
      const mobileRemoveButtons = Array.from(
        dialog.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
      );
      expect(mobileRemoveButtons.length).toBe(2);
      mobileRemoveButtons[0]?.focus();
      mobileRemoveButtons[0]?.click();
      await fixture.whenStable();

      const remainingRemoveButtons = Array.from(
        dialog.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
      );
      expect(remainingRemoveButtons.length).toBe(2);
      expect(document.activeElement).toBe(remainingRemoveButtons[0]);
    } finally {
      hostEl.remove();
    }
  });

  it('shows mobile hydration skeletons for Preço por m² and Entrada mínima until loadBySlugs settles', async () => {
    mockMobileMatchMedia(true);

    const summaries: LancamentoSummary[] = MOCK_LAUNCHES.slice(0, 2).map((item) => ({
      slug: item.slug,
      nome: item.nome,
      tagline: item.tagline,
      bairro: item.bairro,
      cidade: item.cidade,
      uf: item.uf,
      badge: item.badge,
      tags: item.tags,
      quartos: item.quartos,
      metragem: item.metragem,
      tipologias: item.tipologias,
      vagas: item.vagas,
      resumo: item.resumo,
      corCapa: item.corCapa,
      imagem: item.imagem,
      imagemWidth: item.imagemWidth,
      imagemHeight: item.imagemHeight,
      imagemAlt: item.imagemAlt,
    }));

    const detailCache = signal<ReadonlyMap<string, Lancamento>>(new Map());
    let resolveLoad!: (value: Lancamento[]) => void;
    const pendingLoad = new Promise<Lancamento[]>((resolve) => {
      resolveLoad = resolve;
    });

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly LancamentoSummary[]>(summaries),
            getBySlug: (slug: string) => detailCache().get(slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
            loadBySlugs: vi.fn(() => pendingLoad),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FavoritesTrayComponent);
    const component = fixture.componentInstance;
    const favoritesService = TestBed.inject(FavoritesService);
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn(() => dialog.removeAttribute('open'));

    favoritesService.toggle('prime-view');
    favoritesService.toggle('upside-square');
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-preco-m2"]').length).toBe(2);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-entrada"]').length).toBe(2);

    resolveLoad([]);
    await pendingLoad;
    await Promise.resolve();
    await fixture.whenStable();

    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-preco-m2"]').length).toBe(0);
    expect(dialog.querySelectorAll('[data-testid="comparison-skeleton-entrada"]').length).toBe(0);
    expect(dialog.querySelector('[data-testid="comparison-row-preco-m2"]')?.textContent).toContain(
      'Sob consulta',
    );
    expect(dialog.querySelector('[data-testid="comparison-row-entrada"]')?.textContent).toContain(
      'Sob consulta',
    );
  });
});
