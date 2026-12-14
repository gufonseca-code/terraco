import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { FavoritesService, STORAGE_KEY } from '../../core';
import { NavbarLinksComponent } from './navbar-links.component';

describe('NavbarLinksComponent', () => {
  let fixture: ComponentFixture<NavbarLinksComponent>;
  let favoritesService: FavoritesService;
  let router: Router;

  beforeEach(async () => {
    window.localStorage.removeItem(STORAGE_KEY);

    TestBed.configureTestingModule({
      imports: [NavbarLinksComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    favoritesService = TestBed.inject(FavoritesService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavbarLinksComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('renders desktop and mobile heart badges as buttons that open the comparator without navigating', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('brumadinho-165');
    await fixture.whenStable();

    const navigateSpy = vi.spyOn(router, 'navigate');
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl');

    const desktopButton = fixture.nativeElement.querySelector(
      '[data-testid="navbar-favorites-desktop"]',
    ) as HTMLButtonElement | null;
    const mobileButton = fixture.nativeElement.querySelector(
      '[data-testid="navbar-favorites-mobile"]',
    ) as HTMLButtonElement | null;

    expect(desktopButton?.tagName).toBe('BUTTON');
    expect(desktopButton?.getAttribute('type')).toBe('button');
    expect(mobileButton?.tagName).toBe('BUTTON');
    expect(mobileButton?.getAttribute('type')).toBe('button');

    desktopButton?.click();
    expect(favoritesService.comparatorOpenRequest()).toBe(1);
    expect(favoritesService.consumeComparatorOpener()).toBe(desktopButton);

    mobileButton?.click();
    expect(favoritesService.comparatorOpenRequest()).toBe(2);
    expect(favoritesService.consumeComparatorOpener()).toBe(mobileButton);

    expect(navigateSpy).not.toHaveBeenCalled();
    expect(navigateByUrlSpy).not.toHaveBeenCalled();
  });
});
