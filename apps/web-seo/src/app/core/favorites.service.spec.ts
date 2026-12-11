import { ApplicationRef, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FAVORITES_EVENT, FavoritesService, STORAGE_KEY } from './favorites.service';
import { LANCAMENTOS } from './lancamentos.data';
import { type LancamentoSummary } from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';

describe('FavoritesService', () => {
  let service: FavoritesService;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(FavoritesService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('starts with an empty favorites list when storage is empty', () => {
    expect(service.favorites()).toEqual([]);
    expect(service.isFavorited('prime-view')).toBe(false);
  });

  it('toggles a slug on and off and persists to localStorage', () => {
    service.toggle('prime-view');
    expect(service.favorites()).toEqual(['prime-view']);
    expect(service.isFavorited('prime-view')).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(['prime-view']));

    service.toggle('prime-view');
    expect(service.favorites()).toEqual([]);
    expect(service.isFavorited('prime-view')).toBe(false);
  });

  it('clears all favorites in a single operation and dispatches one change event', () => {
    service.toggle('prime-view');
    service.toggle('horizon');
    expect(service.favorites()).toEqual(['prime-view', 'horizon']);

    let eventCount = 0;
    const listener = () => {
      eventCount += 1;
    };
    window.addEventListener(FAVORITES_EVENT, listener);

    service.clear();
    window.removeEventListener(FAVORITES_EVENT, listener);

    expect(service.favorites()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(eventCount).toBe(1);
  });

  it('restores a previous slug list in original order, persists to localStorage, and dispatches one change event', () => {
    service.toggle('prime-view');
    service.toggle('horizon');
    service.clear();
    expect(service.favorites()).toEqual([]);

    let eventCount = 0;
    const listener = () => {
      eventCount += 1;
    };
    window.addEventListener(FAVORITES_EVENT, listener);

    try {
      service.restore(['horizon', ' prime-view ', 'horizon', '']);
      expect(service.favorites()).toEqual(['horizon', 'prime-view']);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
        JSON.stringify(['horizon', 'prime-view']),
      );
      expect(eventCount).toBe(1);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });

  it('preserves in-memory favorites across consecutive toggles when localStorage.setItem throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    let eventCount = 0;
    const listener = () => {
      eventCount += 1;
    };
    window.addEventListener(FAVORITES_EVENT, listener);

    try {
      service.toggle('prime-view');
      expect(service.favorites()).toEqual(['prime-view']);
      expect(service.isFavorited('prime-view')).toBe(true);

      service.toggle('horizon');
      expect(service.favorites()).toEqual(['prime-view', 'horizon']);
      expect(service.isFavorited('prime-view')).toBe(true);
      expect(service.isFavorited('horizon')).toBe(true);

      service.toggle('prime-view');
      expect(service.favorites()).toEqual(['horizon']);
      expect(service.isFavorited('prime-view')).toBe(false);
      expect(service.isFavorited('horizon')).toBe(true);
      expect(eventCount).toBe(3);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });

  it('keeps favorites empty on clear() when localStorage.removeItem throws', () => {
    service.toggle('prime-view');
    service.toggle('horizon');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(['prime-view', 'horizon']),
    );

    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Storage access denied', 'SecurityError');
    });

    let eventCount = 0;
    const listener = () => {
      eventCount += 1;
    };
    window.addEventListener(FAVORITES_EVENT, listener);

    try {
      service.clear();
      expect(service.favorites()).toEqual([]);
      expect(service.isFavorited('prime-view')).toBe(false);
      expect(eventCount).toBe(1);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });

  it('still syncs from localStorage when an external FAVORITES_EVENT is dispatched', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['upside-square']));
    window.dispatchEvent(new Event(FAVORITES_EVENT));

    expect(service.favorites()).toEqual(['upside-square']);
    expect(service.isFavorited('upside-square')).toBe(true);
  });

  it('parses ?comparar= query values, ignoring empties and duplicates and capping at 6 slugs', () => {
    expect(service.parseComparisonParam(null)).toEqual([]);
    expect(service.parseComparisonParam('')).toEqual([]);
    expect(
      service.parseComparisonParam(
        ' prime-view, , horizon , prime-view, upside-square, brumadinho-165, slug-5, slug-6, slug-7 ',
      ),
    ).toEqual(['prime-view', 'horizon', 'upside-square', 'brumadinho-165', 'slug-5', 'slug-6']);
  });

  it('merges slugs with addMany without overwriting existing favorites or duplicating entries', () => {
    service.toggle('prime-view');
    const merged = service.addMany(['horizon', 'prime-view', 'upside-square', ' ']);

    expect(merged).toEqual(['prime-view', 'horizon', 'upside-square']);
    expect(service.favorites()).toEqual(['prime-view', 'horizon', 'upside-square']);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(['prime-view', 'horizon', 'upside-square']),
    );
  });

  it('builds a shareable comparison URL capped at 6 unique slugs', () => {
    const url = service.buildComparisonUrl(
      ['prime-view', 'horizon', 'prime-view', 'upside-square'],
      'https://meuterraco.com.br/',
    );
    expect(url).toBe(
      'https://meuterraco.com.br/comparar?comparar=prime-view,horizon,upside-square',
    );
    expect(service.buildComparisonUrl([], 'https://meuterraco.com.br')).toBe(
      'https://meuterraco.com.br/lancamentos',
    );
  });

  it('filters raw slugs against catalog summaries and detail cache in resolvedFavorites', () => {
    const summaries = signal<readonly LancamentoSummary[]>([]);
    const detailOnly = LANCAMENTOS[0]!;
    const summaryOnly = LANCAMENTOS[1]!;

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: summaries,
            getBySlug: (slug: string) => (slug === detailOnly.slug ? detailOnly : undefined),
            loadLancamentos: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const isolatedService = TestBed.inject(FavoritesService);
    isolatedService.addMany([detailOnly.slug, 'removed-slug', summaryOnly.slug]);

    expect(isolatedService.resolvedFavoriteSlugs()).toEqual([detailOnly.slug]);

    summaries.set([summaryOnly]);
    expect(isolatedService.resolvedFavoriteSlugs()).toEqual([detailOnly.slug, summaryOnly.slug]);
  });

  it('triggers lazy loadLancamentos() when localStorage has saved slugs and catalog is empty', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['prime-view']));
    const loadLancamentos = vi.fn(() => Promise.resolve(LANCAMENTOS));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly LancamentoSummary[]>([]),
            getBySlug: () => undefined,
            loadLancamentos,
          },
        },
      ],
    });

    TestBed.inject(FavoritesService);
    TestBed.inject(ApplicationRef).tick();

    expect(loadLancamentos).toHaveBeenCalledTimes(1);
  });

  it('does not trigger loadLancamentos() when localStorage has no saved slugs', () => {
    const loadLancamentos = vi.fn(() => Promise.resolve(LANCAMENTOS));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly LancamentoSummary[]>([]),
            getBySlug: () => undefined,
            loadLancamentos,
          },
        },
      ],
    });

    TestBed.inject(FavoritesService);
    TestBed.inject(ApplicationRef).tick();

    expect(loadLancamentos).not.toHaveBeenCalled();
  });
});
