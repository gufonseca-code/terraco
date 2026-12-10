import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  FavoritesService,
  LancamentosService,
  LiveAnnouncerService,
  STORAGE_KEY,
} from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { FavoriteButtonComponent } from './favorite-button.component';

describe('FavoriteButtonComponent', () => {
  let fixture: ComponentFixture<FavoriteButtonComponent>;
  let liveAnnouncer: LiveAnnouncerService;
  let favoritesService: FavoritesService;

  beforeEach(async () => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [FavoriteButtonComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadLancamentos: vi.fn(() => Promise.resolve(LANCAMENTOS)),
          },
        },
      ],
    });

    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    favoritesService = TestBed.inject(FavoritesService);
    fixture = TestBed.createComponent(FavoriteButtonComponent);
    fixture.componentRef.setInput('slug', 'prime-view');
    fixture.componentRef.setInput('nome', 'Prime View');
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('uses neutral scale and reduced-motion guards when not favorited', () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    const classes = (svg.getAttribute('class') ?? '').split(/\s+/);

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(classes).toContain('scale-100');
    expect(classes).not.toContain('scale-110');
    expect(classes).toContain('motion-reduce:transition-none');
    expect(classes).toContain('motion-reduce:group-active:scale-100');
  });

  it('adds motion-reduce:scale-100 alongside scale-110 when favorited', async () => {
    favoritesService.toggle('prime-view');
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    const classes = (svg.getAttribute('class') ?? '').split(/\s+/);

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(classes).toContain('scale-110');
    expect(classes).toContain('motion-reduce:scale-100');
    expect(classes).toContain('fill-current');
    expect(classes).toContain('motion-reduce:transition-none');
    expect(classes).toContain('motion-reduce:group-active:scale-100');
  });

  it('toggles favorite state on click and stops propagation', async () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    const stopPropagationSpy = vi.spyOn(event, 'stopPropagation');

    button.dispatchEvent(event);
    await fixture.whenStable();

    expect(event.defaultPrevented).toBe(true);
    expect(stopPropagationSpy).toHaveBeenCalledTimes(1);
    expect(favoritesService.isFavorited('prime-view')).toBe(true);
  });

  it('announces saving the first favorite and removing it on subsequent click', async () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    button.click();
    await fixture.whenStable();
    expect(favoritesService.favorites()).toEqual(['prime-view']);
    expect(liveAnnouncer.message()).toBe('Prime View salvo nos favoritos. 1 lançamento salvo.');

    button.click();
    await fixture.whenStable();
    expect(favoritesService.favorites()).toEqual([]);
    expect(liveAnnouncer.message()).toBe(
      'Prime View removido dos favoritos. Nenhum lançamento salvo.',
    );
  });

  it('announces saving and keeps pressed state when localStorage.setItem throws', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    button.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['prime-view']);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(liveAnnouncer.message()).toBe('Prime View salvo nos favoritos. 1 lançamento salvo.');

    button.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([]);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(liveAnnouncer.message()).toBe(
      'Prime View removido dos favoritos. Nenhum lançamento salvo.',
    );
  });

  it('announces resolved count excluding removed slugs stored in localStorage', async () => {
    favoritesService.addMany(['removed-slug']);
    await fixture.whenStable();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['removed-slug', 'prime-view']);
    expect(liveAnnouncer.message()).toBe('Prime View salvo nos favoritos. 1 lançamento salvo.');
  });
});
