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

    if (!HTMLDialogElement.prototype.show) {
      HTMLDialogElement.prototype.show = function show(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return;
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
    }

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

  it('opens non-modal dialog without calling showModal(), renders backdrop, binds aria-controls, and moves focus inside', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;

    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.open).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn.getAttribute('aria-controls')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();

    const showSpy = vi.spyOn(dialog, 'show');
    const showModalSpy = vi.spyOn(dialog, 'showModal');

    toggleBtn.click();
    await fixture.whenStable();

    expect(showSpy).toHaveBeenCalledTimes(1);
    expect(showModalSpy).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(toggleBtn.getAttribute('aria-controls')).toBe('navbar-mobile-sheet');
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).not.toBeNull();

    const links = Array.from(dialog.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.length).toBeGreaterThanOrEqual(4);
    expect(document.activeElement).toBe(links[0]);
  });

  it('cycles Tab and Shift+Tab across the toggle button and open mobile dialog sheet links', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;

    toggleBtn.click();
    await fixture.whenStable();

    const links = Array.from(dialog.querySelectorAll('a')) as HTMLAnchorElement[];
    const first = links[0];
    const last = links[links.length - 1];

    // Shift+Tab on first link moves to toggle button
    first.focus();
    const shiftTabToToggle = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(shiftTabToToggle);
    expect(shiftTabToToggle.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(toggleBtn);

    // Shift+Tab on toggle button wraps to last link
    const shiftTabToLast = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    toggleBtn.dispatchEvent(shiftTabToLast);
    expect(shiftTabToLast.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    // Tab on last link wraps to toggle button
    const tabToToggle = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(tabToToggle);
    expect(tabToToggle.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(toggleBtn);

    // Tab on toggle button moves to first link
    const tabToFirst = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    toggleBtn.dispatchEvent(tabToFirst);
    expect(tabToFirst.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);
  });

  it('restores focus to the toggle button on Escape, toggle button click, and backdrop click', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;
    const focusSpy = vi.spyOn(toggleBtn, 'focus');

    // 1. Dismiss via Escape
    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(toggleBtn.getAttribute('aria-controls')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // 2. Dismiss via toggle button
    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    toggleBtn.click();
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(2);

    // 3. Dismiss via backdrop click
    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    const backdrop = fixture.nativeElement.querySelector(
      '[data-testid="navbar-mobile-backdrop"]',
    ) as HTMLDivElement | null;
    expect(backdrop).not.toBeNull();
    backdrop?.click();
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(3);
  });

  it('moves focus to #main-content instead of the toggle button after navigating from the mobile sheet', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }) as unknown as typeof window.matchMedia;
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const mainEl = document.createElement('main');
    mainEl.id = 'main-content';
    document.body.appendChild(mainEl);

    try {
      const toggleBtn = fixture.nativeElement.querySelector(
        'button.terraco-nav-menu-trigger',
      ) as HTMLButtonElement;
      const dialog = fixture.nativeElement.querySelector(
        '#navbar-mobile-sheet',
      ) as HTMLDialogElement;

      toggleBtn.click();
      await fixture.whenStable();

      const focusSpy = vi.spyOn(toggleBtn, 'focus');
      const lancamentosLink = Array.from(dialog.querySelectorAll('a')).find(
        (link) => link.textContent?.trim() === 'Lançamentos',
      ) as HTMLAnchorElement;
      expect(lancamentosLink).toBeDefined();

      lancamentosLink.click();
      await fixture.whenStable();
      await Promise.resolve();

      expect(dialog.open).toBe(false);
      expect(navigateSpy).toHaveBeenCalledWith(['/lancamentos']);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(mainEl.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(mainEl);
    } finally {
      mainEl.remove();
      window.matchMedia = originalMatchMedia;
    }
  });
});
