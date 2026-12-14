import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import {
  ConsentService,
  FavoritesService,
  LANCAMENTOS,
  type Lancamento,
  LancamentosService,
  STORAGE_KEY,
} from '../../core';
import { FavoritesTrayComponent, UNDO_CLEAR_WINDOW_MS } from './favorites-tray.component';

const PRIME_VIEW = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
const UPSIDE_SQUARE = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
const HORIZON = LANCAMENTOS.find((item) => item.slug === 'horizon')!;
const BRUMADINHO_165 = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let favoritesService: FavoritesService;
  let lancamentosSignal: ReturnType<typeof signal<Lancamento[]>>;
  let bannerOpenSignal: ReturnType<typeof signal<boolean>>;
  let loadBySlugSpy: ReturnType<typeof vi.fn<(slug: string) => Promise<Lancamento | undefined>>>;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);

    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return;
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
    }

    lancamentosSignal = signal<Lancamento[]>([]);
    bannerOpenSignal = signal<boolean>(false);
    loadBySlugSpy = vi.fn<(slug: string) => Promise<Lancamento | undefined>>(async (slug) => {
      const found = LANCAMENTOS.find((item) => item.slug === slug);
      if (found) {
        lancamentosSignal.update((current) =>
          current.some((item) => item.slug === found.slug) ? current : [...current, found],
        );
      }
      return found;
    });

    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal.asReadonly(),
            loadBySlug: loadBySlugSpy,
          },
        },
        {
          provide: ConsentService,
          useValue: {
            bannerOpen: bannerOpenSignal.asReadonly(),
          },
        },
      ],
    });

    favoritesService = TestBed.inject(FavoritesService);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
  }

  it('shows full saved count and loading indicator while missing launches hydrate on demand', async () => {
    const upsideDeferred = createDeferred<Lancamento | undefined>();
    const horizonDeferred = createDeferred<Lancamento | undefined>();

    // Simulate /lancamentos/prime-view where only prime-view is initially in memory
    lancamentosSignal.set([PRIME_VIEW]);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, HORIZON.slug]),
    );
    favoritesService.favorites.set([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, HORIZON.slug]);

    loadBySlugSpy.mockImplementation((slug: string) => {
      if (slug === UPSIDE_SQUARE.slug) return upsideDeferred.promise;
      if (slug === HORIZON.slug) return horizonDeferred.promise;
      return Promise.resolve(undefined);
    });

    createComponent();
    await fixture.whenStable();

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement | null;
    expect(aside).not.toBeNull();
    expect(aside?.textContent).toContain('3 lançamentos salvos');
    expect(aside?.getAttribute('aria-busy')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('[data-testid="favorites-tray-loading"]'),
    ).not.toBeNull();

    // Should only request the two missing slugs, not prime-view
    expect(loadBySlugSpy).toHaveBeenCalledTimes(2);
    expect(loadBySlugSpy).toHaveBeenCalledWith(UPSIDE_SQUARE.slug);
    expect(loadBySlugSpy).toHaveBeenCalledWith(HORIZON.slug);

    // Resolve both missing launches
    lancamentosSignal.set([PRIME_VIEW, UPSIDE_SQUARE, HORIZON]);
    upsideDeferred.resolve(UPSIDE_SQUARE);
    horizonDeferred.resolve(HORIZON);
    await Promise.resolve();
    await fixture.whenStable();

    expect(component.isHydrating()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="favorites-tray-loading"]'),
    ).toBeNull();
    expect(component.savedLaunches().map((l) => l.slug)).toEqual([
      PRIME_VIEW.slug,
      UPSIDE_SQUARE.slug,
      HORIZON.slug,
    ]);

    // Open modal and confirm all 3 launches render in the comparison table
    component.open();
    await fixture.whenStable();

    const headers = Array.from(
      fixture.nativeElement.querySelectorAll('dialog thead th'),
    ) as HTMLElement[];
    expect(headers.length).toBe(4); // "Comparativo" + 3 launches
    expect(fixture.nativeElement.querySelector('dialog')?.textContent).toContain(PRIME_VIEW.nome);
    expect(fixture.nativeElement.querySelector('dialog')?.textContent).toContain(
      UPSIDE_SQUARE.nome,
    );
    expect(fixture.nativeElement.querySelector('dialog')?.textContent).toContain(HORIZON.nome);
  });

  it('atomically clears all slugs including unloaded ones, shows timed undo pill, and hides after 6 seconds', async () => {
    const pending = createDeferred<Lancamento | undefined>();
    loadBySlugSpy.mockReturnValue(pending.promise);

    lancamentosSignal.set([PRIME_VIEW]);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, 'removed-launch']),
    );
    favoritesService.favorites.set([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, 'removed-launch']);

    createComponent();
    await fixture.whenStable();

    vi.useFakeTimers();

    const clearButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement;
    expect(clearButton).not.toBeNull();

    clearButton.click();
    fixture.detectChanges();

    expect(favoritesService.favorites()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify([]));

    const undoStatus = fixture.nativeElement.querySelector(
      '[data-testid="favorites-undo-status"]',
    ) as HTMLElement | null;
    expect(undoStatus).not.toBeNull();
    expect(undoStatus?.getAttribute('role')).toBe('status');
    expect(undoStatus?.textContent).toContain('Lista limpa');
    expect(fixture.nativeElement.querySelector('aside')?.textContent).toContain('Desfazer');

    // Still visible just before the 6-second window expires
    vi.advanceTimersByTime(UNDO_CLEAR_WINDOW_MS - 1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('aside')).not.toBeNull();

    // Hidden and snapshot cleared once the 6-second window expires
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('aside')).toBeNull();
    expect(favoritesService.canUndoClear()).toBe(false);

    vi.useRealTimers();
    pending.resolve(undefined);
  });

  it('restores exact cleared slugs when Desfazer is clicked within the undo window', async () => {
    lancamentosSignal.set([PRIME_VIEW, BRUMADINHO_165]);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([PRIME_VIEW.slug, BRUMADINHO_165.slug]),
    );
    favoritesService.favorites.set([PRIME_VIEW.slug, BRUMADINHO_165.slug]);

    createComponent();
    await fixture.whenStable();

    vi.useFakeTimers();

    const clearButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement;
    clearButton.click();
    fixture.detectChanges();

    expect(favoritesService.favorites()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify([]));

    const undoButton = Array.from(
      fixture.nativeElement.querySelectorAll('aside button') as NodeListOf<HTMLButtonElement>,
    ).find((btn) => btn.textContent?.trim() === 'Desfazer');
    expect(undoButton).toBeDefined();

    undoButton?.click();
    fixture.detectChanges();

    expect(favoritesService.favorites()).toEqual([PRIME_VIEW.slug, BRUMADINHO_165.slug]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify([PRIME_VIEW.slug, BRUMADINHO_165.slug]),
    );
    expect(fixture.nativeElement.querySelector('[data-testid="favorites-undo-status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('aside')?.textContent).toContain(
      '2 lançamentos salvos',
    );
  });

  it('cancels the undo window when a new launch is saved or when the component is destroyed', async () => {
    lancamentosSignal.set([PRIME_VIEW, UPSIDE_SQUARE]);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([PRIME_VIEW.slug]));
    favoritesService.favorites.set([PRIME_VIEW.slug]);

    createComponent();
    await fixture.whenStable();

    vi.useFakeTimers();

    const clearButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement;
    clearButton.click();
    fixture.detectChanges();
    expect(component.isUndoVisible()).toBe(true);

    // Saving a new launch cancels the pending undo pill and snapshot
    favoritesService.toggle(UPSIDE_SQUARE.slug);
    fixture.detectChanges();
    expect(component.isUndoVisible()).toBe(false);
    expect(favoritesService.canUndoClear()).toBe(false);
    expect(fixture.nativeElement.querySelector('aside')?.textContent).toContain(
      '1 lançamento salvo',
    );

    // Clear again and destroy component before timer expires
    const clearButtonAgain = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement;
    clearButtonAgain.click();
    fixture.detectChanges();
    expect(favoritesService.canUndoClear()).toBe(true);

    fixture.destroy();
    expect(favoritesService.canUndoClear()).toBe(false);
  });

  it('opens the comparator when FavoritesService.requestComparatorOpen() is triggered and restores focus to opener', async () => {
    lancamentosSignal.set([PRIME_VIEW, BRUMADINHO_165]);
    favoritesService.favorites.set([PRIME_VIEW.slug, BRUMADINHO_165.slug]);

    createComponent();
    await fixture.whenStable();

    const externalOpener = document.createElement('button');
    document.body.appendChild(externalOpener);
    const openerFocusSpy = vi.spyOn(externalOpener, 'focus');

    try {
      favoritesService.requestComparatorOpen(externalOpener);
      await fixture.whenStable();

      const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
      expect(component.isOpen()).toBe(true);
      expect(dialog.hasAttribute('open')).toBe(true);

      const closeButton = dialog.querySelector(
        'button[aria-label="Fechar comparador"]',
      ) as HTMLButtonElement;
      closeButton.click();
      await fixture.whenStable();

      expect(component.isOpen()).toBe(false);
      expect(openerFocusSpy).toHaveBeenCalledTimes(1);
    } finally {
      externalOpener.remove();
    }
  });

  it('renders Entrada mínima and Preço/m² rows when comparing Prime View and Brumadinho 165', async () => {
    lancamentosSignal.set([PRIME_VIEW, BRUMADINHO_165]);
    favoritesService.favorites.set([PRIME_VIEW.slug, BRUMADINHO_165.slug]);

    createComponent();
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('dialog tbody tr') as NodeListOf<HTMLTableRowElement>,
    );
    const rowByHeader = new Map(
      rows.map((row) => [
        row.querySelector('th')?.textContent?.trim() ?? '',
        Array.from(row.querySelectorAll('td')).map((td) => td.textContent?.trim() ?? ''),
      ]),
    );

    const headers = rows.map((row) => row.querySelector('th')?.textContent?.trim());
    const fromIndex = headers.indexOf('A partir de');
    expect(fromIndex).toBeGreaterThanOrEqual(0);
    expect(headers[fromIndex + 1]).toBe('Entrada mínima');
    expect(headers[fromIndex + 2]).toBe('Preço/m²');

    const entradaCells = rowByHeader.get('Entrada mínima') ?? [];
    expect(entradaCells[0]).toMatch(/R\$\s*38\.774/);
    expect(entradaCells[1]).toMatch(/R\$\s*89\.400/);

    const pricePerSqmCells = rowByHeader.get('Preço/m²') ?? [];
    expect(pricePerSqmCells).toEqual(['Sob consulta', 'A partir de R$ 10.000/m²']);
  });

  it('shows Entrada mínima and hides Preço/m² when no saved launch defines precoMetroQuadrado', async () => {
    lancamentosSignal.set([PRIME_VIEW, UPSIDE_SQUARE]);
    favoritesService.favorites.set([PRIME_VIEW.slug, UPSIDE_SQUARE.slug]);

    createComponent();
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    const headers = Array.from(
      fixture.nativeElement.querySelectorAll(
        'dialog tbody tr th',
      ) as NodeListOf<HTMLTableCellElement>,
    ).map((th) => th.textContent?.trim());

    expect(headers).toContain('Entrada mínima');
    expect(headers).not.toContain('Preço/m²');
    expect(component.hasAnyPricePerSqm()).toBe(false);
  });

  it('keeps tray mounted with inert while modal is open and restores focus to trigger on close', async () => {
    lancamentosSignal.set([PRIME_VIEW, UPSIDE_SQUARE]);
    favoritesService.favorites.set([PRIME_VIEW.slug, UPSIDE_SQUARE.slug]);

    createComponent();
    await fixture.whenStable();

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement;
    const trigger = aside.querySelector('button.terraco-btn-moss') as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const focusSpy = vi.spyOn(trigger, 'focus');

    // Open dialog via trigger
    trigger.click();
    await fixture.whenStable();

    // Tray stays mounted in DOM with inert while dialog is open
    expect(fixture.nativeElement.querySelector('aside')).toBe(aside);
    expect(aside.hasAttribute('inert')).toBe(true);
    expect(aside.getAttribute('aria-hidden')).toBe('true');
    expect(dialog.hasAttribute('open')).toBe(true);

    // 1. Close via close button
    const closeButton = dialog.querySelector(
      'button[aria-label="Fechar comparador"]',
    ) as HTMLButtonElement;
    closeButton.click();
    await fixture.whenStable();

    expect(aside.hasAttribute('inert')).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // 2. Reopen and close via native dialog close event (Escape / closedby="any" backdrop click)
    trigger.click();
    await fixture.whenStable();
    expect(aside.hasAttribute('inert')).toBe(true);

    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
    await fixture.whenStable();

    expect(aside.hasAttribute('inert')).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(2);
  });

  it('offsets the floating tray above ConsentBannerComponent whenever bannerOpen() is true', async () => {
    lancamentosSignal.set([PRIME_VIEW]);
    favoritesService.favorites.set([PRIME_VIEW.slug]);

    createComponent();
    await fixture.whenStable();

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement;
    expect(aside.getAttribute('data-consent-offset')).toBeNull();
    expect(aside.classList.contains('bottom-4')).toBe(true);

    bannerOpenSignal.set(true);
    await fixture.whenStable();

    expect(aside.getAttribute('data-consent-offset')).toBe('true');
    expect(aside.classList.contains('bottom-4')).toBe(false);
    expect(aside.className).toContain('--terraco-consent-banner-height');

    bannerOpenSignal.set(false);
    await fixture.whenStable();

    expect(aside.getAttribute('data-consent-offset')).toBeNull();
    expect(aside.classList.contains('bottom-4')).toBe(true);
  });

  it('allows opening modal and removing unresolved slugs when an unpublished slug is saved', async () => {
    lancamentosSignal.set([PRIME_VIEW]);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([PRIME_VIEW.slug, 'removed-launch']));
    favoritesService.favorites.set([PRIME_VIEW.slug, 'removed-launch']);

    createComponent();
    await fixture.whenStable();
    await Promise.resolve();
    await fixture.whenStable();

    expect(component.unresolvedSlugs()).toEqual(['removed-launch']);

    component.open();
    await fixture.whenStable();

    const notice = fixture.nativeElement.querySelector(
      '[data-testid="unresolved-favorites-notice"]',
    ) as HTMLElement | null;
    expect(notice).not.toBeNull();
    expect(fixture.nativeElement.querySelector('dialog')?.textContent).toContain(PRIME_VIEW.nome);

    const removeUnavailableBtn = notice?.querySelector('button') as HTMLButtonElement;
    removeUnavailableBtn.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([PRIME_VIEW.slug]);
    expect(component.unresolvedSlugs()).toEqual([]);
  });

  it('focuses #closeButton on open and hands off focus across Remover buttons when deleting launches', async () => {
    lancamentosSignal.set([PRIME_VIEW, UPSIDE_SQUARE, HORIZON]);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, HORIZON.slug]),
    );
    favoritesService.favorites.set([PRIME_VIEW.slug, UPSIDE_SQUARE.slug, HORIZON.slug]);

    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    document.body.appendChild(main);

    try {
      createComponent();
      await fixture.whenStable();

      const trigger = fixture.nativeElement.querySelector(
        'aside button.terraco-btn-moss',
      ) as HTMLButtonElement;
      trigger.click();
      await fixture.whenStable();

      const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
      const closeButton = dialog.querySelector(
        'button[aria-label="Fechar comparador"]',
      ) as HTMLButtonElement;
      expect(document.activeElement).toBe(closeButton);

      // Remove first column (Prime View) -> focus moves to next remaining Remover (Upside Square)
      const firstRemoveBtn = dialog.querySelector(
        `button[aria-label="Remover ${PRIME_VIEW.nome} dos salvos"]`,
      ) as HTMLButtonElement;
      firstRemoveBtn.click();
      await fixture.whenStable();

      const upsideRemoveBtn = dialog.querySelector(
        `button[aria-label="Remover ${UPSIDE_SQUARE.nome} dos salvos"]`,
      ) as HTMLButtonElement;
      expect(document.activeElement).toBe(upsideRemoveBtn);

      // Remove last column (Horizon) -> focus moves to previous remaining Remover (Upside Square)
      const horizonRemoveBtn = dialog.querySelector(
        `button[aria-label="Remover ${HORIZON.nome} dos salvos"]`,
      ) as HTMLButtonElement;
      horizonRemoveBtn.click();
      await fixture.whenStable();

      expect(document.activeElement).toBe(upsideRemoveBtn);

      // Remove final saved launch -> dialog closes and focus moves to main#main-content instead of body
      upsideRemoveBtn.click();
      await fixture.whenStable();

      expect(component.isOpen()).toBe(false);
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(main);
    } finally {
      main.remove();
    }
  });

  it('falls back to #closeButton when removing the last resolved launch while an unresolved slug keeps the dialog open', async () => {
    lancamentosSignal.set([PRIME_VIEW]);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([PRIME_VIEW.slug, 'removed-launch']));
    favoritesService.favorites.set([PRIME_VIEW.slug, 'removed-launch']);

    createComponent();
    await fixture.whenStable();
    await Promise.resolve();
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const closeButton = dialog.querySelector(
      'button[aria-label="Fechar comparador"]',
    ) as HTMLButtonElement;
    const removeBtn = dialog.querySelector(
      `button[aria-label="Remover ${PRIME_VIEW.nome} dos salvos"]`,
    ) as HTMLButtonElement;

    removeBtn.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(true);
    expect(document.activeElement).toBe(closeButton);
  });
});
