import { ApplicationRef, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FAVORITES_EVENT, FavoritesService, STORAGE_KEY } from './favorites.service';
import { LANCAMENTOS } from './lancamentos.data';
import { type LancamentoSummary, toLancamentoSummary } from './lancamentos.helpers';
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

  it('memoizes favoriteSlugsSet across repeated isFavorited reads and updates on toggle, addMany, clear, and external FAVORITES_EVENT', () => {
    const initialSet = service.favoriteSlugsSet();
    expect(service.isFavorited('prime-view')).toBe(false);
    expect(service.isFavorited('horizon')).toBe(false);
    expect(service.favoriteSlugsSet()).toBe(initialSet);

    service.toggle('prime-view');
    const afterToggleSet = service.favoriteSlugsSet();
    expect(afterToggleSet).not.toBe(initialSet);
    expect(service.isFavorited('prime-view')).toBe(true);
    expect(service.isFavorited('horizon')).toBe(false);
    expect(service.favoriteSlugsSet()).toBe(afterToggleSet);

    service.addMany(['horizon', 'prime-view', 'upside-square']);
    const afterAddManySet = service.favoriteSlugsSet();
    expect(afterAddManySet).not.toBe(afterToggleSet);
    expect(service.isFavorited('horizon')).toBe(true);
    expect(service.isFavorited('upside-square')).toBe(true);
    expect(service.favoriteSlugsSet()).toBe(afterAddManySet);

    service.clear();
    const afterClearSet = service.favoriteSlugsSet();
    expect(afterClearSet).not.toBe(afterAddManySet);
    expect(afterClearSet.size).toBe(0);
    expect(service.isFavorited('prime-view')).toBe(false);
    expect(service.favoriteSlugsSet()).toBe(afterClearSet);

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['brumadinho-165']));
    window.dispatchEvent(new Event(FAVORITES_EVENT));
    const afterExternalEventSet = service.favoriteSlugsSet();
    expect(afterExternalEventSet).not.toBe(afterClearSet);
    expect(service.isFavorited('brumadinho-165')).toBe(true);
    expect(service.favoriteSlugsSet()).toBe(afterExternalEventSet);
  });

  it('memoizes launchesBySlug across favorite updates and scales on a 100-launch catalog with 20 saved slugs', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const baseSummary = toLancamentoSummary(baseLaunch);
    const syntheticCatalog: LancamentoSummary[] = Array.from({ length: 100 }, (_, index) => ({
      ...baseSummary,
      slug: `launch-${index}`,
      nome: `Launch ${index}`,
      imagemAlt: `Launch ${index}`,
    }));

    const catalogSignal = signal<readonly LancamentoSummary[]>(syntheticCatalog);
    let catalogReads = 0;
    const trackedLancamentos = (): readonly LancamentoSummary[] => {
      catalogReads += 1;
      return catalogSignal();
    };

    const hydratedLaunch = {
      ...baseLaunch,
      slug: 'launch-0',
      nome: 'Hydrated Launch 0',
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: trackedLancamentos,
            getBySlug: (slug: string) => (slug === 'launch-0' ? hydratedLaunch : undefined),
            loadLancamentos: vi.fn(() => Promise.resolve([])),
          },
        },
      ],
    });

    const isolatedService = TestBed.inject(FavoritesService);
    const savedSlugs = Array.from({ length: 20 }, (_, index) => `launch-${index}`);
    isolatedService.addMany(savedSlugs);

    const initialMap = isolatedService.launchesBySlug();
    const initialResolved = isolatedService.resolvedFavorites();
    expect(initialMap.size).toBe(100);
    expect(initialResolved.length).toBe(20);
    expect(initialResolved[0]?.nome).toBe('Hydrated Launch 0');

    const readsAfterInitialBuild = catalogReads;
    const setBeforeCardChecks = isolatedService.favoriteSlugsSet();

    // 100 card membership checks reuse the single memoized Set instance
    let favoritedCount = 0;
    for (const launch of syntheticCatalog) {
      if (isolatedService.isFavorited(launch.slug)) {
        favoritedCount += 1;
      }
    }
    expect(favoritedCount).toBe(20);
    expect(isolatedService.favoriteSlugsSet()).toBe(setBeforeCardChecks);

    // Toggling favorites updates resolvedFavorites without rebuilding launchesBySlug
    isolatedService.toggle('launch-20');
    expect(isolatedService.resolvedFavorites().length).toBe(21);
    expect(isolatedService.launchesBySlug()).toBe(initialMap);
    expect(catalogReads).toBe(readsAfterInitialBuild);

    isolatedService.toggle('launch-5');
    expect(isolatedService.resolvedFavorites().length).toBe(20);
    expect(isolatedService.launchesBySlug()).toBe(initialMap);
    expect(catalogReads).toBe(readsAfterInitialBuild);

    // Updating the catalog signal recomputes launchesBySlug automatically
    catalogSignal.set([
      ...syntheticCatalog,
      {
        ...syntheticCatalog[0]!,
        slug: 'launch-100',
        nome: 'Launch 100',
      },
    ]);
    const updatedMap = isolatedService.launchesBySlug();
    expect(updatedMap).not.toBe(initialMap);
    expect(updatedMap.size).toBe(101);
  });
});
