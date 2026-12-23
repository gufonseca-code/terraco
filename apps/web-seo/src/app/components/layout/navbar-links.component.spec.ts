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

  it('renders desktop and mobile heart badges as links routing to /comparar', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('brumadinho-165');
    await fixture.whenStable();

    const desktopLink = fixture.nativeElement.querySelector(
      '[data-testid="navbar-favorites-desktop"]',
    ) as HTMLAnchorElement | null;
    const mobileLink = fixture.nativeElement.querySelector(
      '[data-testid="navbar-favorites-mobile"]',
    ) as HTMLAnchorElement | null;

    expect(desktopLink?.tagName).toBe('A');
    expect(desktopLink?.getAttribute('href')).toBe('/comparar');
    expect(desktopLink?.getAttribute('aria-label')).toBe('Comparar 2 lançamentos salvos');
    expect(mobileLink?.tagName).toBe('A');
    expect(mobileLink?.getAttribute('href')).toBe('/comparar');
    expect(mobileLink?.getAttribute('aria-label')).toBe('Comparar 2 lançamentos salvos');
  });

  it('opens top-layer modal dialog via showModal(), sets closedby="any", omits manual backdrop, binds aria-controls, and moves focus to close button', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;

    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.getAttribute('closedby')).toBe('any');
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

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(showSpy).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(toggleBtn.getAttribute('aria-controls')).toBe('navbar-mobile-sheet');
    expect(
      fixture.nativeElement.querySelector('[data-testid="navbar-mobile-backdrop"]'),
    ).toBeNull();

    const closeBtn = dialog.querySelector(
      '[data-testid="navbar-mobile-close"]',
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.getAttribute('aria-label')).toBe('Fechar menu de navegação');
    expect(document.activeElement).toBe(closeBtn);

    const links = Array.from(dialog.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.length).toBeGreaterThanOrEqual(4);
  });

  it('supports backdrop light-dismiss via pointerdown/pointerup outside dialog bounds and ignores drags starting inside', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;
    const focusSpy = vi.spyOn(toggleBtn, 'focus');

    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 16,
      right: 374,
      top: 67,
      bottom: 320,
      width: 358,
      height: 253,
      x: 16,
      y: 67,
      toJSON: () => ({}),
    });

    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    // Drag starting inside dialog and releasing outside should NOT dismiss
    dialog.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 100, clientY: 150, bubbles: true }),
    );
    dialog.dispatchEvent(
      new MouseEvent('pointerup', { clientX: 100, clientY: 500, bubbles: true }),
    );
    await fixture.whenStable();
    expect(dialog.open).toBe(true);
    expect(focusSpy).not.toHaveBeenCalled();

    // Pointer press and release outside dialog bounds dismisses and restores focus
    dialog.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 100, clientY: 500, bubbles: true }),
    );
    dialog.dispatchEvent(
      new MouseEvent('pointerup', { clientX: 100, clientY: 500, bubbles: true }),
    );
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn.getAttribute('aria-controls')).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(1);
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

  it('restores focus to the toggle button on native dialog close and toggle button click', async () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      'button.terraco-nav-menu-trigger',
    ) as HTMLButtonElement;
    const dialog = fixture.nativeElement.querySelector('#navbar-mobile-sheet') as HTMLDialogElement;
    const focusSpy = vi.spyOn(toggleBtn, 'focus');

    // 1. Dismiss via native dialog close (e.g., Escape or native closedby="any")
    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    dialog.close();
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(fixture.componentInstance.mobileMenuOpen()).toBe(false);
    expect(toggleBtn.getAttribute('aria-controls')).toBeNull();
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // 2. Dismiss via toggle button
    toggleBtn.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);

    toggleBtn.click();
    await fixture.whenStable();

    expect(dialog.open).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(2);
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
