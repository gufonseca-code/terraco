import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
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

  it('atomically clears all favorites from localStorage, resets signal, and dispatches FAVORITES_EVENT', () => {
    service.toggle('prime-view');
    service.toggle('upside-square');
    service.toggle('unpublished-slug');
    expect(service.favorites()).toEqual(['prime-view', 'upside-square', 'unpublished-slug']);

    const listener = vi.fn();
    window.addEventListener(FAVORITES_EVENT, listener);

    try {
      service.clearAll();
      expect(service.favorites()).toEqual([]);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify([]));
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });
});
