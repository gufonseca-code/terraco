import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import {
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  STORAGE_KEY,
} from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { FavoritesTrayComponent } from './favorites-tray.component';

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let favoritesService: FavoritesService;
  let liveAnnouncer: LiveAnnouncerService;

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
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadBySlug: vi.fn(() => Promise.resolve(undefined)),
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
});
