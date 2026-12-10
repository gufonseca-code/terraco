import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  BOTTOM_INSET_CSS_VAR,
  CONSENT_BANNER_INSET_CSS_VAR,
  CONSENT_BANNER_INSET_ID,
  NAVBAR_HEIGHT_CSS_VAR,
  NAVBAR_INSET_ID,
  TOP_INSET_CSS_VAR,
  ViewportInsetsService,
} from './viewport-insets.service';

describe('ViewportInsetsService', () => {
  let service: ViewportInsetsService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(ViewportInsetsService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    doc.documentElement.style.removeProperty(TOP_INSET_CSS_VAR);
    doc.documentElement.style.removeProperty(BOTTOM_INSET_CSS_VAR);
    doc.documentElement.style.removeProperty(CONSENT_BANNER_INSET_CSS_VAR);
    doc.documentElement.style.removeProperty(NAVBAR_HEIGHT_CSS_VAR);
    vi.restoreAllMocks();
  });

  it('starts with zero insets and initializes bottom CSS custom properties to 0px', () => {
    expect(service.topInset()).toBe(0);
    expect(service.bottomInset()).toBe(0);
    expect(service.consentBannerInset()).toBe(0);
    expect(service.navbarHeight()).toBe(0);
    expect(doc.documentElement.style.getPropertyValue(TOP_INSET_CSS_VAR)).toBe('');
    expect(doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR)).toBe('');
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('0px');
    expect(doc.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe('0px');
  });

  it('stacks top overlays and accounts for secondary sticky bar top offset', () => {
    service.register(NAVBAR_INSET_ID, 'top', 59);
    expect(service.topInset()).toBe(59);
    expect(service.navbarHeight()).toBe(59);
    expect(doc.documentElement.style.getPropertyValue(TOP_INSET_CSS_VAR)).toBe('59px');
    expect(doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR)).toBe('59px');

    // Sticky section nav sits flush at top: 59px with height 72px => bottom edge at 131px.
    service.register('section-nav', 'top', 72, { stickyOffsetPx: 59 });
    expect(service.topInset()).toBe(131);
    expect(service.navbarHeight()).toBe(59);
    expect(doc.documentElement.style.getPropertyValue(TOP_INSET_CSS_VAR)).toBe('131px');
    expect(doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR)).toBe('59px');

    service.unregister('section-nav');
    expect(service.topInset()).toBe(59);
    expect(doc.documentElement.style.getPropertyValue(TOP_INSET_CSS_VAR)).toBe('59px');

    service.unregister(NAVBAR_INSET_ID);
    expect(service.topInset()).toBe(0);
    expect(service.navbarHeight()).toBe(0);
    expect(doc.documentElement.style.getPropertyValue(TOP_INSET_CSS_VAR)).toBe('');
    expect(doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR)).toBe('');
  });

  it('stacks bottom overlays and resets --terraco-bottom-inset to 0px when dismissed', () => {
    service.register(CONSENT_BANNER_INSET_ID, 'bottom', 112);
    expect(service.bottomInset()).toBe(112);
    expect(service.consentBannerInset()).toBe(112);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('112px');
    expect(doc.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe('112px');

    service.register('favorites-tray', 'bottom', 72);
    expect(service.bottomInset()).toBe(184);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('184px');

    service.unregister(CONSENT_BANNER_INSET_ID);
    expect(service.consentBannerInset()).toBe(0);
    expect(service.bottomInset()).toBe(72);
    expect(doc.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe('0px');
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('72px');

    service.unregister('favorites-tray');
    expect(service.bottomInset()).toBe(0);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('0px');
  });

  it('observes an element with ResizeObserver and cleans up on teardown', () => {
    let observerCallback: ResizeObserverCallback | null = null;
    const disconnect = vi.fn();
    const observe = vi.fn();

    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    }

    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    const el = doc.createElement('div');
    const stop = service.observeElement('favorites-tray', 'bottom', el, {
      fallbackHeightPx: 56,
      extraMarginPx: 16,
    });

    expect(observe).toHaveBeenCalledWith(el);
    expect(service.bottomInset()).toBe(72);

    // Simulate resize callback updating height from 56px to 80px.
    const callback = observerCallback as ResizeObserverCallback | null;
    if (callback) {
      callback(
        [
          {
            borderBoxSize: [{ blockSize: 80, inlineSize: 300 }],
            contentRect: { height: 80, width: 300 },
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver,
      );
    }

    expect(service.bottomInset()).toBe(96);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('96px');

    stop();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(service.bottomInset()).toBe(0);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('0px');
  });

  it('scrolls an obscured focused element into view via the focusin safeguard and ignores overlays', () => {
    const win = doc.defaultView!;
    const scrollBySpy = vi.spyOn(win, 'scrollBy').mockImplementation(() => undefined);
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });

    const bannerEl = doc.createElement('section');
    doc.body.appendChild(bannerEl);
    vi.spyOn(bannerEl, 'getBoundingClientRect').mockReturnValue({
      top: 680,
      bottom: 784,
      left: 0,
      right: 500,
      width: 500,
      height: 104,
      x: 0,
      y: 680,
      toJSON: () => ({}),
    });
    service.register(CONSENT_BANNER_INSET_ID, 'bottom', 120, { element: bannerEl });

    // Focusing a button inside the overlay should NOT trigger scrollBy.
    const bannerBtn = doc.createElement('button');
    bannerEl.appendChild(bannerBtn);
    bannerBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(scrollBySpy).not.toHaveBeenCalled();

    // Focusing a page button obscured by the bottom banner SHOULD scroll down.
    const pageBtn = doc.createElement('button');
    doc.body.appendChild(pageBtn);
    vi.spyOn(pageBtn, 'getBoundingClientRect').mockReturnValue({
      top: 700,
      bottom: 744,
      left: 20,
      right: 180,
      width: 160,
      height: 44,
      x: 20,
      y: 700,
      toJSON: () => ({}),
    });
    pageBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    // 744 - (680 - 16) = 80px scroll down with behavior: 'smooth' when reduced motion is off.
    expect(scrollBySpy).toHaveBeenCalledWith({ top: 80, behavior: 'smooth' });

    bannerEl.remove();
    pageBtn.remove();
  });

  it('uses auto scroll behavior in the focusin safeguard when prefers-reduced-motion is enabled', () => {
    const win = doc.defaultView!;
    const originalMatchMedia = win.matchMedia;
    Object.defineProperty(win, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    const scrollBySpy = vi.spyOn(win, 'scrollBy').mockImplementation(() => undefined);
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });

    const bannerEl = doc.createElement('section');
    doc.body.appendChild(bannerEl);
    vi.spyOn(bannerEl, 'getBoundingClientRect').mockReturnValue({
      top: 680,
      bottom: 784,
      left: 0,
      right: 500,
      width: 500,
      height: 104,
      x: 0,
      y: 680,
      toJSON: () => ({}),
    });
    service.register(CONSENT_BANNER_INSET_ID, 'bottom', 120, { element: bannerEl });

    const pageBtn = doc.createElement('button');
    doc.body.appendChild(pageBtn);
    vi.spyOn(pageBtn, 'getBoundingClientRect').mockReturnValue({
      top: 700,
      bottom: 744,
      left: 20,
      right: 180,
      width: 160,
      height: 44,
      x: 20,
      y: 700,
      toJSON: () => ({}),
    });

    try {
      pageBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      expect(scrollBySpy).toHaveBeenCalledWith({ top: 80, behavior: 'auto' });
    } finally {
      Object.defineProperty(win, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
      bannerEl.remove();
      pageBtn.remove();
    }
  });

  it('is SSR-safe when PLATFORM_ID is server', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const serverService = TestBed.inject(ViewportInsetsService);
    serverService.register('navbar', 'top', 60);
    expect(serverService.topInset()).toBe(60);

    const stop = serverService.observeElement('navbar', 'top', doc.createElement('header'), {
      fallbackHeightPx: 60,
    });
    expect(() => stop()).not.toThrow();
  });
});
