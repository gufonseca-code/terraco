import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ConsentService } from '../../core/consent.service';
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

  it('restores focus to main landmark when dismissed after initial auto-open', async () => {
    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]');
    expect(banner).not.toBeNull();
    expect(document.activeElement).toBe(banner);

    const dismissButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar aviso de cookies"]',
    )!;
    dismissButton.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(mainEl);
  });

  it('restores focus to opener button (footer Cookies) on Accept, Decline, and Escape', async () => {
    // First dismiss initial banner
    consentService.dismiss();
    await fixture.whenStable();

    // Open from footer Cookies button and Accept
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]')!;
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

    // Reopen from footer Cookies button and press Escape
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(footerCookiesBtn);
  });

  it('styles Aceitar in dark graphite and applies safe-area-inset-bottom clearance', () => {
    const wrapper = hostEl.querySelector<HTMLElement>('.fixed.inset-x-0.bottom-0');
    expect(wrapper?.className).toContain('env(safe-area-inset-bottom');

    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;
    expect(acceptBtn.classList.contains('bg-ink')).toBe(true);
    expect(acceptBtn.classList.contains('text-ink-inverse')).toBe(true);
    expect(acceptBtn.classList.contains('bg-action')).toBe(false);
  });
});

describe('ConsentBannerComponent viewport inset registration', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('registers the banner overlay before focusing on initial open and reopen without calling window.scrollBy or leaking ResizeObserver', async () => {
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

    // Give the banner section a realistic bottom-viewport rect so any unguarded
    // focusin safeguard would attempt to scroll the window down.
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

    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const consentService = TestBed.inject(ConsentService);
    const footerCookiesBtn = document.createElement('button');
    footerCookiesBtn.textContent = 'Cookies';
    document.body.appendChild(footerCookiesBtn);

    const fixture = TestBed.createComponent(ConsentBannerComponent);
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      // Initial auto-open
      await fixture.whenStable();
      const initialBanner = hostEl.querySelector<HTMLElement>('section[role="region"]');
      expect(initialBanner).not.toBeNull();
      expect(document.activeElement).toBe(initialBanner);
      expect(activeObservers).toBe(1);
      expect(observeSpy).toHaveBeenCalledWith(initialBanner);

      flushRaf();
      expect(scrollBySpy).not.toHaveBeenCalled();

      // Dismiss and reopen twice via footer Cookies button
      for (let cycle = 0; cycle < 2; cycle++) {
        consentService.dismiss();
        await fixture.whenStable();
        expect(activeObservers).toBe(0);

        footerCookiesBtn.focus();
        consentService.openBanner();
        await fixture.whenStable();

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
});
