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
      expect(service.canUndoClear()).toBe(true);
      expect(service.lastCleared()).toEqual(['prime-view', 'upside-square', 'unpublished-slug']);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });

  it('restores the last cleared snapshot to localStorage and signal on restoreLastCleared()', () => {
    service.toggle('prime-view');
    service.toggle('brumadinho-165');
    service.clearAll();

    expect(service.favorites()).toEqual([]);
    expect(service.canUndoClear()).toBe(true);

    const listener = vi.fn();
    window.addEventListener(FAVORITES_EVENT, listener);

    try {
      const restored = service.restoreLastCleared();
      expect(restored).toBe(true);
      expect(service.favorites()).toEqual(['prime-view', 'brumadinho-165']);
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
        JSON.stringify(['prime-view', 'brumadinho-165']),
      );
      expect(service.canUndoClear()).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);

      // Subsequent restore is a no-op once snapshot has been consumed
      expect(service.restoreLastCleared()).toBe(false);
    } finally {
      window.removeEventListener(FAVORITES_EVENT, listener);
    }
  });

  it('clears pending undo snapshot when saving a new launch or calling clearUndoSnapshot()', () => {
    service.toggle('prime-view');
    service.clearAll();
    expect(service.canUndoClear()).toBe(true);

    service.toggle('brumadinho-165');
    expect(service.canUndoClear()).toBe(false);
    expect(service.restoreLastCleared()).toBe(false);

    service.clearAll();
    expect(service.canUndoClear()).toBe(true);
    service.clearUndoSnapshot();
    expect(service.canUndoClear()).toBe(false);
    expect(service.restoreLastCleared()).toBe(false);
  });

  it('increments comparatorOpenRequest only when favorites exist and consumes opener', () => {
    expect(service.comparatorOpenRequest()).toBe(0);
    service.requestComparatorOpen();
    expect(service.comparatorOpenRequest()).toBe(0);

    service.toggle('prime-view');
    const button = document.createElement('button');
    service.requestComparatorOpen(button);
    expect(service.comparatorOpenRequest()).toBe(1);
    expect(service.consumeComparatorOpener()).toBe(button);
    expect(service.consumeComparatorOpener()).toBeNull();
  });

  it('non-destructively merges slugs into favorites without duplicating existing entries', () => {
    service.toggle('brumadinho-165');

    const added = service.merge(['prime-view', 'brumadinho-165', 'upside-square', 'prime-view']);
    expect(added).toBe(2);
    expect(service.favorites()).toEqual(['brumadinho-165', 'prime-view', 'upside-square']);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(['brumadinho-165', 'prime-view', 'upside-square']),
    );

    expect(service.merge(['prime-view', 'upside-square'])).toBe(0);
  });
});
