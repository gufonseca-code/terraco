import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import {
  FavoritesService,
  SITE_CONTACT_CHANNELS,
  STORAGE_KEY,
  UtmService,
  buildWhatsAppUrl,
} from '../../core';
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

    const closeBtn = dialog.querySelector(
      '[data-testid="navbar-mobile-close"]',
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.getAttribute('aria-label')).toBe('Fechar menu de navegação');
    expect(document.activeElement).toBe(closeBtn);

    const links = Array.from(dialog.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.length).toBeGreaterThanOrEqual(4);
  });

  it('cycles Tab and Shift+Tab across the toggle button, inner close button, and open mobile dialog sheet links', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;

    toggleBtn.click();
    await fixture.whenStable();

    const closeBtn = dialog.querySelector(
      '[data-testid="navbar-mobile-close"]',
    ) as HTMLButtonElement;
    const links = Array.from(dialog.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.length).toBe(4);
    const last = links[links.length - 1];

    // Initial focus is on the inner close button
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab on inner close button moves to toggle button
    const shiftTabToToggle = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(shiftTabToToggle);
    expect(shiftTabToToggle.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(toggleBtn);

    // Shift+Tab on toggle button wraps to last link (Contato)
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

    // Tab on toggle button moves to inner close button
    const tabToCloseBtn = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    toggleBtn.dispatchEvent(tabToCloseBtn);
    expect(tabToCloseBtn.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeBtn);
  });

  it('dismisses the mobile sheet via the inner close button and restores focus to the toggle button', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;
    const focusSpy = vi.spyOn(toggleBtn, 'focus');

    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    const closeBtn = dialog.querySelector(
      '[data-testid="navbar-mobile-close"]',
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();

    closeBtn?.click();
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn.getAttribute('aria-controls')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('closes the mobile sheet without restoring focus when matchMedia("(min-width: 768px)") matches', async () => {
    const originalMatchMedia = window.matchMedia;
    let desktopChangeHandler: ((event: MediaQueryListEvent) => void) | null = null;
    const addEventListenerSpy = vi.fn(
      (type: string, listener: EventListenerOrEventListenerObject) => {
        if (type === 'change' && typeof listener === 'function') {
          desktopChangeHandler = listener as (event: MediaQueryListEvent) => void;
        }
      },
    );
    const removeEventListenerSpy = vi.fn();

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: addEventListenerSpy,
      removeEventListener: removeEventListenerSpy,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    try {
      const responsiveFixture = TestBed.createComponent(NavbarLinksComponent);
      await responsiveFixture.whenStable();

      const toggleBtn = responsiveFixture.nativeElement.querySelector(
        'button.terraco-nav-menu-trigger',
      ) as HTMLButtonElement;
      const dialog = responsiveFixture.nativeElement.querySelector(
        '#navbar-mobile-sheet',
      ) as HTMLDialogElement;

      expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
      expect(addEventListenerSpy).toHaveBeenCalledWith('change', expect.any(Function));
      expect(desktopChangeHandler).not.toBeNull();

      toggleBtn.click();
      await responsiveFixture.whenStable();
      expect(dialog.open).toBe(true);

      const focusSpy = vi.spyOn(toggleBtn, 'focus');

      // Non-matching media change keeps menu open
      desktopChangeHandler!({ matches: false } as MediaQueryListEvent);
      await responsiveFixture.whenStable();
      expect(dialog.open).toBe(true);

      // Crossing >= 768px closes menu without focusing hidden mobile trigger
      desktopChangeHandler!({ matches: true } as MediaQueryListEvent);
      await responsiveFixture.whenStable();

      expect(dialog.open).toBe(false);
      expect(responsiveFixture.componentInstance.mobileMenuOpen()).toBe(false);
      expect(
        responsiveFixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
      ).toBeNull();
      expect(focusSpy).not.toHaveBeenCalled();

      responsiveFixture.destroy();
      expect(removeEventListenerSpy).toHaveBeenCalledWith('change', desktopChangeHandler);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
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

  it('renders desktop and mobile Contato links with the WhatsApp URL built from SITE_CONTACT_CHANNELS.whatsapp.defaultMessage', async () => {
    const utmService = TestBed.inject(UtmService);
    const nav = fixture.nativeElement.querySelector('[data-testid="site-navbar"]') as HTMLElement;
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;

    toggleBtn.click();
    await fixture.whenStable();

    const findContatoLink = (container: ParentNode): HTMLAnchorElement | undefined =>
      Array.from(container.querySelectorAll('a')).find(
        (link) => link.textContent?.trim() === 'Contato',
      );

    const desktopContato = findContatoLink(nav);
    const mobileContato = findContatoLink(dialog);
    const expectedDefaultHref = buildWhatsAppUrl(SITE_CONTACT_CHANNELS.whatsapp.defaultMessage);

    expect(desktopContato).toBeDefined();
    expect(mobileContato).toBeDefined();
    expect(desktopContato?.getAttribute('href')).toBe(expectedDefaultHref);
    expect(mobileContato?.getAttribute('href')).toBe(expectedDefaultHref);

    const utmParams = {
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'lancamentos-bh',
    };
    utmService.utm.set(utmParams);
    await fixture.whenStable();

    const expectedUtmHref = buildWhatsAppUrl(
      SITE_CONTACT_CHANNELS.whatsapp.defaultMessage,
      utmParams,
    );
    expect(desktopContato?.getAttribute('href')).toBe(expectedUtmHref);
    expect(mobileContato?.getAttribute('href')).toBe(expectedUtmHref);
  });
});
