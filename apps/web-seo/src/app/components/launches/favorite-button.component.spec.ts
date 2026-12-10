import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FavoritesService, LiveAnnouncerService, STORAGE_KEY } from '../../core';
import { FavoriteButtonComponent } from './favorite-button.component';

describe('FavoriteButtonComponent', () => {
  let fixture: ComponentFixture<FavoriteButtonComponent>;
  let liveAnnouncer: LiveAnnouncerService;
  let favoritesService: FavoritesService;

  beforeEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [FavoriteButtonComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(FavoriteButtonComponent);
    liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    favoritesService = TestBed.inject(FavoritesService);
    fixture.componentRef.setInput('slug', 'prime-view');
    fixture.componentRef.setInput('nome', 'Prime View');
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('announces saving the first favorite and removing it on subsequent click', async () => {
    await fixture.whenStable();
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
});
