import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FavoritesService,
  LANCAMENTOS,
  LancamentosService,
  type Lancamento,
  STORAGE_KEY,
  ToastService,
} from '../../core';
import { FavoritesTrayComponent } from './favorites-tray.component';

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let favoritesService: FavoritesService;
  let toastService: ToastService;

  const sampleLaunches = LANCAMENTOS.slice(0, 2);
  const firstSlug = sampleLaunches[0].slug;
  const secondSlug = sampleLaunches[1].slug;
  const launchesSignal = signal<Lancamento[]>(sampleLaunches);

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: launchesSignal.asReadonly(),
          },
        },
      ],
    });

    favoritesService = TestBed.inject(FavoritesService);
    toastService = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(FavoritesTrayComponent);
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    toastService.dismiss();
  });

  it('renders a vertical divider and destructive styling on the clear button', async () => {
    favoritesService.toggle(firstSlug);
    favoritesService.toggle(secondSlug);
    await fixture.whenStable();

    const divider = fixture.nativeElement.querySelector(
      '[data-testid="favorites-tray-clear-divider"]',
    ) as HTMLElement | null;
    const clearButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement | null;

    expect(divider).not.toBeNull();
    expect(clearButton).not.toBeNull();
    expect(clearButton?.className).toContain('text-error-fg');
  });

  it('shows an undo snackbar when clearing shortlist and restores saved slugs on Desfazer', async () => {
    favoritesService.toggle(firstSlug);
    favoritesService.toggle(secondSlug);
    await fixture.whenStable();

    const clearButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar lançamentos salvos"]',
    ) as HTMLButtonElement | null;
    expect(clearButton).not.toBeNull();

    clearButton?.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([]);
    expect(toastService.current()?.message).toBe('2 lançamentos removidos');
    expect(toastService.current()?.action?.label).toBe('Desfazer');

    toastService.triggerAction();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([firstSlug, secondSlug]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify([firstSlug, secondSlug]));
  });

  it('re-promotes an active snackbar when opening the comparison modal dialog', async () => {
    favoritesService.toggle(firstSlug);
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement | null;
    expect(dialog).not.toBeNull();
    const showModalSpy = vi.fn(() => {
      dialog?.setAttribute('open', '');
    });
    const closeSpy = vi.fn(() => {
      dialog?.removeAttribute('open');
    });
    if (dialog) {
      dialog.showModal = showModalSpy;
      dialog.close = closeSpy;
    }

    toastService.success('Link copiado');
    const promoteSpy = vi.spyOn(toastService, 'promoteActiveToTopLayer');

    fixture.componentInstance.open();
    await fixture.whenStable();

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(promoteSpy).toHaveBeenCalledTimes(1);
  });
});
