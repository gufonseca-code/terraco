import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FavoritesService, STORAGE_KEY } from './favorites.service';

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
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(
      JSON.stringify(['prime-view'])
    );

    service.toggle('prime-view');
    expect(service.favorites()).toEqual([]);
    expect(service.isFavorited('prime-view')).toBe(false);
  });
});
