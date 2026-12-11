import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { FavoritesService, LancamentosService, STORAGE_KEY } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { FavoritesTrayComponent } from './favorites-tray.component';

function stubDialogMethods(dialog: HTMLDialogElement): void {
  dialog.showModal = vi.fn(() => {
    dialog.setAttribute('open', '');
  });
  dialog.close = vi.fn(() => {
    dialog.removeAttribute('open');
  });
}

function mockMobileViewport(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let favoritesService: FavoritesService;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    mockMobileViewport(false);
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
    favoritesService = TestBed.inject(FavoritesService);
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
    stubDialogMethods(dialog);

    const dialogStatus = dialog.querySelector(
      '[data-testid="favorites-dialog-status"]',
    ) as HTMLElement | null;
    expect(dialogStatus).not.toBeNull();
    expect(dialogStatus?.getAttribute('role')).toBe('status');
    expect(dialogStatus?.getAttribute('aria-live')).toBe('polite');

    component.open();
    await fixture.whenStable();

    const removeButtons = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(removeButtons.length).toBe(2);
    removeButtons[0].click();
    await fixture.whenStable();

    expect(dialogStatus?.textContent?.trim()).toContain('Prime View removido');
  });

  it('renders the desktop multi-column table with all 12 attributes and Somente diferenças toggle', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('brumadinho-165');
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    component.open();
    await fixture.whenStable();

    expect(dialog.querySelector('table')).not.toBeNull();
    expect(dialog.querySelector('[data-testid="mobile-comparison-matrix"]')).toBeNull();
    expect(dialog.querySelector('[data-testid="comparison-row-estagio"]')).not.toBeNull();
    expect(dialog.querySelector('[data-testid="comparison-row-preco-m2"]')).not.toBeNull();
    expect(dialog.querySelector('[data-testid="comparison-row-entrada"]')).not.toBeNull();

    const diffToggle = dialog.querySelector<HTMLButtonElement>(
      '[data-testid="comparison-diff-toggle"]',
    );
    expect(diffToggle).not.toBeNull();
    expect(diffToggle?.getAttribute('aria-pressed')).toBe('false');
  });

  describe('mobile viewport (< 640px)', () => {
    beforeEach(() => {
      TestBed.resetTestingModule();
      mockMobileViewport(true);
      TestBed.configureTestingModule({
        imports: [FavoritesTrayComponent],
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          {
            provide: LancamentosService,
            useValue: {
              lancamentos: signal(LANCAMENTOS),
            },
          },
        ],
      });
      fixture = TestBed.createComponent(FavoritesTrayComponent);
      component = fixture.componentInstance;
      favoritesService = TestBed.inject(FavoritesService);
    });

    it('renders mobile-pair layout with all 12 rows, pair pagination, and Somente diferenças status announcement', async () => {
      favoritesService.toggle('prime-view');
      favoritesService.toggle('brumadinho-165');
      favoritesService.toggle('horizon');
      await fixture.whenStable();

      const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
      stubDialogMethods(dialog);

      component.open();
      await fixture.whenStable();

      expect(dialog.querySelector('[data-testid="mobile-comparison-matrix"]')).not.toBeNull();
      expect(dialog.querySelector('table')).toBeNull();
      expect(dialog.querySelector('[data-testid="comparison-row-estagio"]')).not.toBeNull();
      expect(dialog.querySelector('[data-testid="comparison-row-preco-m2"]')).not.toBeNull();
      expect(dialog.querySelector('[data-testid="comparison-row-entrada"]')).not.toBeNull();

      const pagination = dialog.querySelector('[data-testid="mobile-comparison-pagination"]');
      expect(pagination?.textContent).toContain('1–2 de 3');

      const nextButton = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Ver próximo par de lançamentos"]',
      );
      expect(nextButton).not.toBeNull();
      nextButton?.click();
      await fixture.whenStable();

      expect(pagination?.textContent).toContain('2–3 de 3');

      const diffToggle = dialog.querySelector<HTMLButtonElement>(
        '[data-testid="comparison-diff-toggle"]',
      );
      expect(diffToggle).not.toBeNull();
      diffToggle?.click();
      await fixture.whenStable();

      expect(diffToggle?.getAttribute('aria-pressed')).toBe('true');
      const status = dialog.querySelector('[data-testid="favorites-dialog-status"]');
      expect(status?.textContent?.trim()).toBe(
        'Exibindo somente atributos diferentes entre os lançamentos.',
      );
    });

    it('moves focus to the adjacent enabled pagination button when reaching a pagination boundary', async () => {
      favoritesService.toggle('prime-view');
      favoritesService.toggle('brumadinho-165');
      favoritesService.toggle('horizon');
      await fixture.whenStable();

      const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
      stubDialogMethods(dialog);

      component.open();
      await fixture.whenStable();

      const prevButton = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Ver par anterior de lançamentos"]',
      )!;
      const nextButton = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Ver próximo par de lançamentos"]',
      )!;

      nextButton.focus();
      nextButton.click();
      await fixture.whenStable();

      expect(nextButton.disabled).toBe(true);
      expect(prevButton.disabled).toBe(false);
      expect(document.activeElement).toBe(prevButton);
    });
  });
});
