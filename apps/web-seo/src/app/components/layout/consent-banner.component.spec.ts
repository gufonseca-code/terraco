import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ConsentService } from '../../core/consent.service';
import {
  CONSENT_BANNER_INSET_CSS_VAR,
  ViewportInsetsService,
} from '../../core/viewport-insets.service';
import { ConsentBannerComponent } from './consent-banner.component';

describe('ConsentBannerComponent focus lifecycle', () => {
  let fixture: ComponentFixture<ConsentBannerComponent>;
  let consentService: ConsentService;
  let hostEl: HTMLElement;
  let mainEl: HTMLElement;
  let footerCookiesBtn: HTMLButtonElement;

  beforeEach(async () => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    consentService = TestBed.inject(ConsentService);

    mainEl = document.createElement('main');
    mainEl.setAttribute('tabindex', '-1');
    footerCookiesBtn = document.createElement('button');
    footerCookiesBtn.textContent = 'Cookies';
    document.body.append(mainEl, footerCookiesBtn);

    fixture = TestBed.createComponent(ConsentBannerComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
    mainEl.remove();
    footerCookiesBtn.remove();
    window.localStorage.clear();
  });

  it('preserves document.body focus on initial auto-open and does not yank focus on dismiss', async () => {
    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]');
    expect(banner).not.toBeNull();
    expect(consentService.bannerOpenedByUser()).toBe(false);
    expect(document.activeElement).toBe(document.body);

    const dismissButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar aviso de cookies"]',
    )!;
    dismissButton.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(consentService.status()).toBe('declined');
    expect(JSON.parse(window.localStorage.getItem('terraco-consent')!)).toMatchObject({
      choice: 'declined',
    });
    expect(document.activeElement).not.toBe(mainEl);
  });

  it('moves focus to banner and restores focus to opener button (footer Cookies) on Accept, Decline, Close, and Escape', async () => {
    // First dismiss initial auto-opened banner
    consentService.dismiss();
    await fixture.whenStable();

    // Open from footer Cookies button and Accept
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]')!;
    expect(consentService.bannerOpenedByUser()).toBe(true);
    expect(document.activeElement).toBe(banner);

    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;
    acceptBtn.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(footerCookiesBtn);

    // Reopen from footer Cookies button and Decline
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const declineBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Recusar',
    )!;
    declineBtn.click();
    await fixture.whenStable();

    expect(document.activeElement).toBe(footerCookiesBtn);

    // Reopen from footer Cookies button and Close via X button
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const closeBtn = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar aviso de cookies"]',
    )!;
    closeBtn.click();
    await fixture.whenStable();

    expect(document.activeElement).toBe(footerCookiesBtn);

    // Reopen from footer Cookies button and press Escape
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(footerCookiesBtn);
  });

  it('uses an in-flow header row, M3 ink variant on Aceitar, and safe-area-inset-bottom clearance', () => {
    const wrapper = hostEl.querySelector<HTMLElement>('.fixed.inset-x-0.bottom-0');
    expect(wrapper?.className).toContain('env(safe-area-inset-bottom');

    const title = hostEl.querySelector<HTMLElement>('#consent-banner-title')!;
    const closeBtn = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar aviso de cookies"]',
    )!;
    expect(title.classList.contains('sr-only')).toBe(true);
    expect(title.classList.contains('sm:not-sr-only')).toBe(true);
    expect(closeBtn.parentElement).toBe(title.parentElement);
    expect(closeBtn.classList.contains('absolute')).toBe(false);
    expect(closeBtn.classList.contains('h-11')).toBe(true);
    expect(closeBtn.classList.contains('w-11')).toBe(true);

    const description = hostEl.querySelector<HTMLElement>('#consent-banner-description')!;
    expect(description.textContent).toContain('Usamos cookies de medição.');

    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;
    expect(acceptBtn.classList.contains('terraco-btn')).toBe(true);
    expect(acceptBtn.classList.contains('bg-ink')).toBe(true);
    expect(acceptBtn.classList.contains('text-ink-inverse')).toBe(true);
    expect(acceptBtn.classList.contains('bg-action')).toBe(false);
  });

  it('discloses both measurement (Google Analytics 4) and marketing (Meta Pixel) cookies and clarifies optional tools load only after acceptance', () => {
    const description = hostEl.querySelector<HTMLElement>('#consent-banner-description');
    const text = description?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

    expect(text).toContain('Google Analytics 4');
    expect(text).toContain('Meta Pixel');
    expect(text).toContain('medição');
    expect(text).toContain('marketing');
    expect(text).toContain(
      'Ferramentas opcionais de medição e marketing só são carregadas após o seu aceite.',
    );
    expect(text).not.toContain('Nada é carregado antes da sua escolha');
  });

  it('hides status badge and sets aria-pressed="false" without checkmarks on first visit (pending)', () => {
    expect(consentService.status()).toBe('pending');
    expect(hostEl.querySelector('[data-testid="consent-banner-status"]')).toBeNull();

    const declineBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Recusar',
    )!;
    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;

    expect(declineBtn.getAttribute('aria-pressed')).toBe('false');
    expect(acceptBtn.getAttribute('aria-pressed')).toBe('false');
    expect(declineBtn.querySelector('app-icon[name="check"]')).toBeNull();
    expect(acceptBtn.querySelector('app-icon[name="check"]')).toBeNull();
  });

  it('shows Status atual: Aceito badge and marks Aceitar active when reopened after accepting', async () => {
    consentService.accept();
    await fixture.whenStable();

    consentService.openBanner();
    await fixture.whenStable();

    const statusBadge = hostEl.querySelector<HTMLElement>('[data-testid="consent-banner-status"]');
    expect(statusBadge).not.toBeNull();
    expect(statusBadge?.textContent?.trim()).toBe('Status atual: Aceito');
    expect(statusBadge?.classList.contains('bg-brand-soft')).toBe(true);
    expect(statusBadge?.classList.contains('text-brand')).toBe(true);
    expect(statusBadge?.classList.contains('bg-surface')).toBe(false);

    const declineBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Recusar',
    )!;
    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;

    expect(acceptBtn.getAttribute('aria-pressed')).toBe('true');
    expect(acceptBtn.querySelector('app-icon[name="check"]')).not.toBeNull();
    expect(declineBtn.getAttribute('aria-pressed')).toBe('false');
    expect(declineBtn.querySelector('app-icon[name="check"]')).toBeNull();
  });

  it('shows Status atual: Recusado badge and marks Recusar active when reopened after declining', async () => {
    consentService.decline();
    await fixture.whenStable();

    consentService.openBanner();
    await fixture.whenStable();

    const statusBadge = hostEl.querySelector<HTMLElement>('[data-testid="consent-banner-status"]');
    expect(statusBadge).not.toBeNull();
    expect(statusBadge?.textContent?.trim()).toBe('Status atual: Recusado');
    expect(statusBadge?.classList.contains('bg-surface')).toBe(true);
    expect(statusBadge?.classList.contains('text-ink-muted')).toBe(true);
    expect(statusBadge?.classList.contains('bg-brand-soft')).toBe(false);

    const declineBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Recusar',
    )!;
    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;

    expect(declineBtn.getAttribute('aria-pressed')).toBe('true');
    expect(declineBtn.querySelector('app-icon[name="check"]')).not.toBeNull();
    expect(acceptBtn.getAttribute('aria-pressed')).toBe('false');
    expect(acceptBtn.querySelector('app-icon[name="check"]')).toBeNull();
  });
});

describe('ConsentBannerComponent viewport inset registration', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('registers the banner overlay without safe-area double counting, delays inset clear for 200ms leave animation, and avoids ResizeObserver leaks', async () => {
    window.localStorage.clear();

    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    const scrollBySpy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    let activeObservers = 0;
    const observeSpy = vi.fn();
    const unobserveSpy = vi.fn();
    const disconnectSpy = vi.fn(() => {
      activeObservers--;
    });
    class MockResizeObserver {
      constructor() {
        activeObservers++;
      }
      observe = observeSpy;
      unobserve = unobserveSpy;
      disconnect = disconnectSpy;
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    // Give the banner section a realistic bottom-viewport rect and simulate iOS safe-area paddingBottom
    const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.getAttribute('aria-labelledby') === 'consent-banner-title') {
        return {
          top: 660,
          bottom: 784,
          left: 16,
          right: 592,
          width: 576,
          height: 124,
          x: 16,
          y: 660,
          toJSON: () => ({}),
        };
      }
      return originalGetBoundingClientRect.call(this);
    });

    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      if (el instanceof HTMLElement && el.classList.contains('fixed')) {
        return {
          paddingTop: '16px',
          paddingBottom: '50px', // 16px + 34px iOS safe-area
          top: 'auto',
        } as CSSStyleDeclaration;
      }
      return originalGetComputedStyle(el);
    });

    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const consentService = TestBed.inject(ConsentService);
    const viewportInsets = TestBed.inject(ViewportInsetsService);
    const footerCookiesBtn = document.createElement('button');
    footerCookiesBtn.textContent = 'Cookies';
    document.body.appendChild(footerCookiesBtn);

    const fixture = TestBed.createComponent(ConsentBannerComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      // Initial auto-open: preserves document.body focus and excludes iOS safe-area from inset
      await fixture.whenStable();
      const initialBanner = hostEl.querySelector<HTMLElement>('section[role="region"]');
      expect(initialBanner).not.toBeNull();
      expect(document.activeElement).toBe(document.body);
      expect(activeObservers).toBe(1);
      expect(observeSpy).toHaveBeenCalledWith(initialBanner);

      flushRaf();
      expect(scrollBySpy).not.toHaveBeenCalled();
      expect(viewportInsets.consentBannerInset()).toBe(140); // 124 + 16 (not 124 + 50)
      expect(document.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe(
        '140px',
      );

      vi.useFakeTimers();

      // Dismiss and reopen twice via footer Cookies button
      for (let cycle = 0; cycle < 2; cycle++) {
        consentService.dismiss();
        fixture.detectChanges();

        // Inset remains active during the 200ms leave animation
        expect(viewportInsets.consentBannerInset()).toBe(140);
        expect(activeObservers).toBe(1);

        vi.advanceTimersByTime(199);
        expect(viewportInsets.consentBannerInset()).toBe(140);

        vi.advanceTimersByTime(1);
        expect(viewportInsets.consentBannerInset()).toBe(0);
        expect(activeObservers).toBe(0);

        footerCookiesBtn.focus();
        consentService.openBanner();
        fixture.detectChanges();

        const reopenedBanner = hostEl.querySelector<HTMLElement>('section[role="region"]');
        expect(reopenedBanner).not.toBeNull();
        expect(document.activeElement).toBe(reopenedBanner);
        expect(activeObservers).toBe(1);

        flushRaf();
        expect(scrollBySpy).not.toHaveBeenCalled();
      }

      fixture.destroy();
      expect(activeObservers).toBe(0);
    } finally {
      hostEl.remove();
      footerCookiesBtn.remove();
    }
  });

  it('clears --terraco-consent-banner-inset immediately on dismiss when prefers-reduced-motion is active', async () => {
    window.localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const consentService = TestBed.inject(ConsentService);
    const viewportInsets = TestBed.inject(ViewportInsetsService);
    const fixture = TestBed.createComponent(ConsentBannerComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      await fixture.whenStable();
      expect(viewportInsets.consentBannerInset()).toBeGreaterThan(0);

      consentService.dismiss();
      await fixture.whenStable();

      expect(viewportInsets.consentBannerInset()).toBe(0);
      expect(document.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe(
        '0px',
      );
    } finally {
      hostEl.remove();
    }
  });
});
