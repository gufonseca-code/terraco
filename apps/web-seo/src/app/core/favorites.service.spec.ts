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

  it('clears all favorites and removes storage key', () => {
    service.toggle('prime-view');
    service.toggle('horizon');

    const eventListener = vi.fn();
    window.addEventListener(FAVORITES_EVENT, eventListener);
    try {
      service.clear();
      expect(service.favorites()).toEqual([]);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(eventListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, eventListener);
    }
  });

  it('restores saved slugs in original order, deduplicates, and dispatches change event', () => {
    service.toggle('prime-view');
    service.toggle('horizon');
    service.clear();
    expect(service.favorites()).toEqual([]);

    const eventListener = vi.fn();
    window.addEventListener(FAVORITES_EVENT, eventListener);
    try {
      service.restore(['prime-view', 'horizon', 'prime-view', '']);

      expect(service.favorites()).toEqual(['prime-view', 'horizon']);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
        JSON.stringify(['prime-view', 'horizon']),
      );
      expect(eventListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, eventListener);
    }
  });
});
