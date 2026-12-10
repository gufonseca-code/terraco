import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FAVORITES_EVENT, FavoritesService, STORAGE_KEY } from './favorites.service';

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
});
