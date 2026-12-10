import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import {
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  STORAGE_KEY,
  type Lancamento,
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
