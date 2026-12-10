import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  PLATFORM_ID,
  provideZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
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
  observeViewportInset,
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
    const win = doc.defaultView!;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(win, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    let observerCallback: ResizeObserverCallback | null = null;
    const disconnect = vi.fn();
    const observe = vi.fn();
    const unobserve = vi.fn();

    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = unobserve;
    }

    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    const el = doc.createElement('div');
    const stop = service.observeElement('favorites-tray', 'bottom', el, {
      fallbackHeightPx: 56,
      extraMarginPx: 16,
    });

    expect(observe).toHaveBeenCalledWith(el);
    expect(service.bottomInset()).toBe(0);

    flushRaf();
    expect(service.bottomInset()).toBe(72);

    // Simulate resize callback updating height from 56px to 80px.
    const callback = observerCallback as ResizeObserverCallback | null;
    if (callback) {
      callback(
        [
          {
            target: el,
            borderBoxSize: [{ blockSize: 80, inlineSize: 300 }],
            contentRect: { height: 80, width: 300 },
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver,
      );
    }

    expect(service.bottomInset()).toBe(72);
    flushRaf();
    expect(service.bottomInset()).toBe(96);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('96px');

    stop();
    expect(unobserve).toHaveBeenCalledWith(el);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(service.bottomInset()).toBe(0);
    expect(doc.documentElement.style.getPropertyValue(BOTTOM_INSET_CSS_VAR)).toBe('0px');
  });

  it('shares one ResizeObserver and one window.resize listener across four overlays and batches reads before writes', () => {
    const win = doc.defaultView!;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const rafSpy = vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(win, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    const observerInstances: MockResizeObserver[] = [];
    const observeSpy = vi.fn();
    const unobserveSpy = vi.fn();
    const disconnectSpy = vi.fn();

    class MockResizeObserver {
      readonly callback: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.callback = cb;
        observerInstances.push(this);
      }
      observe = observeSpy;
      unobserve = unobserveSpy;
      disconnect = disconnectSpy;
    }

    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    const addListenerSpy = vi.spyOn(win, 'addEventListener');
    const removeListenerSpy = vi.spyOn(win, 'removeEventListener');

    const callOrder: string[] = [];
    const originalSetProperty = doc.documentElement.style.setProperty.bind(
      doc.documentElement.style,
    );
    const setPropertySpy = vi.spyOn(doc.documentElement.style, 'setProperty');
    setPropertySpy.mockImplementation((prop: string, value: string | null) => {
      callOrder.push(`write:${prop}`);
      originalSetProperty(prop, value);
    });

    const navbarEl = doc.createElement('header');
    const sectionNavEl = doc.createElement('nav');
    const bannerEl = doc.createElement('section');
    const bannerWrapperEl = doc.createElement('div');
    const trayEl = doc.createElement('aside');

    for (const el of [navbarEl, sectionNavEl, bannerEl, bannerWrapperEl, trayEl]) {
      doc.body.appendChild(el);
    }

    const mockRect = (el: HTMLElement, height: number, label: string): void => {
      vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => {
        callOrder.push(`read:rect:${label}`);
        return {
          top: 0,
          bottom: height,
          left: 0,
          right: 100,
          width: 100,
          height,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        };
      });
    };

    mockRect(navbarEl, 64, 'navbar');
    mockRect(sectionNavEl, 48, 'section-nav');
    mockRect(bannerEl, 100, 'consent-banner');
    mockRect(trayEl, 56, 'favorites-tray');

    vi.spyOn(win, 'getComputedStyle').mockImplementation((el) => {
      if (el === bannerWrapperEl) {
        callOrder.push('read:style:banner-wrapper');
        return { paddingBottom: '16px', top: 'auto' } as CSSStyleDeclaration;
      }
      if (el === sectionNavEl) {
        callOrder.push('read:style:section-nav');
        const currentNavbar = doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR);
        return {
          paddingBottom: '0px',
          top: currentNavbar || '59px',
        } as CSSStyleDeclaration;
      }
      return { paddingBottom: '0px', top: 'auto' } as CSSStyleDeclaration;
    });

    const stopNavbar = service.observeElement(NAVBAR_INSET_ID, 'top', navbarEl, {
      fallbackHeightPx: 59,
    });
    const stopSectionNav = service.observeElement('section-nav', 'top', sectionNavEl, {
      fallbackHeightPx: 72,
      includeStickyTop: true,
      stickyContainer: sectionNavEl,
    });
    const stopBanner = service.observeElement(CONSENT_BANNER_INSET_ID, 'bottom', bannerEl, {
      fallbackHeightPx: 120,
      marginElement: bannerWrapperEl,
    });
    const stopTray = service.observeElement('favorites-tray', 'bottom', trayEl, {
      fallbackHeightPx: 56,
      extraMarginPx: 16,
    });

    // Only one ResizeObserver, one passive window.resize listener, and one scheduled rAF.
    expect(observerInstances).toHaveLength(1);
    expect(observeSpy).toHaveBeenCalledTimes(4);
    const resizeAdds = addListenerSpy.mock.calls.filter(([type]) => type === 'resize');
    expect(resizeAdds).toHaveLength(1);
    expect(resizeAdds[0]?.[2]).toEqual({ passive: true });
    expect(rafSpy).toHaveBeenCalledTimes(1);
    expect(setPropertySpy).not.toHaveBeenCalled();

    // Frame 1: all DOM reads happen strictly before any :root CSS write.
    flushRaf();

    const firstWriteIndex = callOrder.findIndex((entry) => entry.startsWith('write:'));
    const lastReadIndex = callOrder.reduce(
      (last, entry, idx) => (entry.startsWith('read:') ? idx : last),
      -1,
    );
    expect(firstWriteIndex).toBeGreaterThan(lastReadIndex);

    // Each of the 4 CSS custom properties is written at most once in the frame.
    expect(setPropertySpy).toHaveBeenCalledTimes(4);
    expect(service.navbarHeight()).toBe(64);
    expect(service.topInset()).toBe(112); // max(64+48=112, 59+48=107)
    expect(service.consentBannerInset()).toBe(116); // 100 + 16
    expect(service.bottomInset()).toBe(188); // 116 + (56 + 16)

    // Because --terraco-navbar-height changed from 0 to 64px, section-nav is queued for frame 2
    // so it re-reads its sticky top (now 64px) without forcing a same-frame reflow.
    expect(rafQueue.size).toBe(1);
    flushRaf();
    expect(service.topInset()).toBe(112); // 64 + 48
    expect(rafQueue.size).toBe(0);

    // Tear down overlays one by one; resize listener detaches when no resize-dependent targets remain,
    // and ResizeObserver disconnects only when the last overlay stops observing.
    stopBanner();
    expect(removeListenerSpy.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(0);
    expect(disconnectSpy).not.toHaveBeenCalled();

    stopSectionNav();
    expect(removeListenerSpy.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);
    expect(disconnectSpy).not.toHaveBeenCalled();

    stopTray();
    expect(disconnectSpy).not.toHaveBeenCalled();

    stopNavbar();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    for (const el of [navbarEl, sectionNavEl, bannerEl, bannerWrapperEl, trayEl]) {
      el.remove();
    }
  });

  it('coalesces multiple window.resize events into a single requestAnimationFrame flush', () => {
    const win = doc.defaultView!;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const rafSpy = vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    const bannerEl = doc.createElement('section');
    const wrapperEl = doc.createElement('div');
    doc.body.appendChild(bannerEl);
    doc.body.appendChild(wrapperEl);

    let paddingBottom = '16px';
    const getComputedStyleSpy = vi.spyOn(win, 'getComputedStyle').mockImplementation(() => {
      return { paddingBottom, top: 'auto' } as CSSStyleDeclaration;
    });

    const stop = service.observeElement(CONSENT_BANNER_INSET_ID, 'bottom', bannerEl, {
      fallbackHeightPx: 100,
      marginElement: wrapperEl,
    });
    flushRaf();
    expect(service.consentBannerInset()).toBe(116);

    rafSpy.mockClear();
    getComputedStyleSpy.mockClear();

    // Dispatch 5 consecutive resize events in the same frame.
    paddingBottom = '24px';
    for (let i = 0; i < 5; i++) {
      win.dispatchEvent(new Event('resize'));
    }

    expect(rafSpy).toHaveBeenCalledTimes(1);
    expect(getComputedStyleSpy).not.toHaveBeenCalled();

    flushRaf();
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1);
    expect(service.consentBannerInset()).toBe(124);

    stop();
    bannerEl.remove();
    wrapperEl.remove();
  });

  it('reads marginProperty: paddingTop to exclude env(safe-area-inset-bottom) from --terraco-consent-banner-inset', () => {
    const win = doc.defaultView!;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    const bannerEl = doc.createElement('section');
    const wrapperEl = doc.createElement('div');
    doc.body.append(bannerEl, wrapperEl);

    // Simulate iOS Safari where paddingBottom = 16px + 34px safe-area = 50px while paddingTop = 16px.
    vi.spyOn(win, 'getComputedStyle').mockReturnValue({
      paddingTop: '16px',
      paddingBottom: '50px',
      top: 'auto',
    } as CSSStyleDeclaration);

    const stop = service.observeElement(CONSENT_BANNER_INSET_ID, 'bottom', bannerEl, {
      fallbackHeightPx: 120,
      marginElement: wrapperEl,
      marginProperty: 'paddingTop',
    });

    flushRaf();
    expect(service.consentBannerInset()).toBe(136); // 120 + 16 (not 120 + 50)
    expect(doc.documentElement.style.getPropertyValue(CONSENT_BANNER_INSET_CSS_VAR)).toBe('136px');

    stop();
    bannerEl.remove();
    wrapperEl.remove();
  });

  it('drops pending measurements if observation stops or a connected element disconnects before rAF runs', () => {
    const win = doc.defaultView!;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const cancelRafSpy = vi.spyOn(win, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };

    // Case 1: Caller stops observing before rAF runs.
    const el1 = doc.createElement('div');
    doc.body.appendChild(el1);
    const stop1 = service.observeElement('favorites-tray', 'bottom', el1, {
      fallbackHeightPx: 60,
    });
    stop1();
    expect(cancelRafSpy).toHaveBeenCalledTimes(1);
    flushRaf();
    expect(service.bottomInset()).toBe(0);
    el1.remove();

    // Case 2: Connected element disconnects from DOM before rAF runs.
    const el2 = doc.createElement('div');
    doc.body.appendChild(el2);
    const stop2 = service.observeElement('favorites-tray', 'bottom', el2, {
      fallbackHeightPx: 60,
    });
    el2.remove();
    flushRaf();
    expect(service.bottomInset()).toBe(0);
    stop2();
  });

  it('falls back to synchronous flush when requestAnimationFrame is unavailable', () => {
    const win = doc.defaultView!;
    const originalRaf = win.requestAnimationFrame;
    Object.defineProperty(win, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const el = doc.createElement('header');
    try {
      const stop = service.observeElement(NAVBAR_INSET_ID, 'top', el, {
        fallbackHeightPx: 59,
      });
      expect(service.navbarHeight()).toBe(59);
      expect(doc.documentElement.style.getPropertyValue(NAVBAR_HEIGHT_CSS_VAR)).toBe('59px');
      stop();
    } finally {
      Object.defineProperty(win, 'requestAnimationFrame', {
        configurable: true,
        writable: true,
        value: originalRaf,
      });
    }
  });

  it('cancels pending rAF, disconnects ResizeObserver, and removes resize listener on destroy', () => {
    const win = doc.defaultView!;
    const cancelRafSpy = vi.spyOn(win, 'cancelAnimationFrame');
    vi.spyOn(win, 'requestAnimationFrame').mockReturnValue(42);
    const removeListenerSpy = vi.spyOn(win, 'removeEventListener');

    const disconnectSpy = vi.fn();
    class MockResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = disconnectSpy;
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    const bannerEl = doc.createElement('section');
    const wrapperEl = doc.createElement('div');
    service.observeElement(CONSENT_BANNER_INSET_ID, 'bottom', bannerEl, {
      fallbackHeightPx: 100,
      marginElement: wrapperEl,
    });

    TestBed.resetTestingModule();

    expect(cancelRafSpy).toHaveBeenCalledWith(42);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(removeListenerSpy.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);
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

  it('does not call scrollBy when an overlay is observed via observeElement before focus or registered before the animation frame runs', () => {
    const win = doc.defaultView!;
    const scrollBySpy = vi.spyOn(win, 'scrollBy').mockImplementation(() => undefined);
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.spyOn(win, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.spyOn(win, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue.delete(id);
    });
    const flushRaf = (): void => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };
    Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });

    const bannerRect = {
      top: 680,
      bottom: 784,
      left: 0,
      right: 500,
      width: 500,
      height: 104,
      x: 0,
      y: 680,
      toJSON: () => ({}),
    };

    // Case 1: focusin fires BEFORE overlay registers (late register() before rAF).
    const lateBannerEl = doc.createElement('section');
    doc.body.appendChild(lateBannerEl);
    vi.spyOn(lateBannerEl, 'getBoundingClientRect').mockReturnValue(bannerRect);

    lateBannerEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(rafQueue.size).toBe(1);

    service.register(CONSENT_BANNER_INSET_ID, 'bottom', 120, { element: lateBannerEl });
    flushRaf();
    expect(scrollBySpy).not.toHaveBeenCalled();

    service.unregister(CONSENT_BANNER_INSET_ID);
    lateBannerEl.remove();

    // Case 2: focusin fires BEFORE observeElement(), so focus rAF is queued ahead of measurement rAF.
    const lateObservedEl = doc.createElement('section');
    doc.body.appendChild(lateObservedEl);
    vi.spyOn(lateObservedEl, 'getBoundingClientRect').mockReturnValue(bannerRect);

    lateObservedEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const stopLateObserved = service.observeElement(
      CONSENT_BANNER_INSET_ID,
      'bottom',
      lateObservedEl,
      { fallbackHeightPx: 120 },
    );
    flushRaf();
    expect(scrollBySpy).not.toHaveBeenCalled();

    stopLateObserved();
    lateObservedEl.remove();

    // Case 3: observeElement() is called BEFORE focusin (before measurement rAF flushes).
    const preObservedEl = doc.createElement('section');
    doc.body.appendChild(preObservedEl);
    vi.spyOn(preObservedEl, 'getBoundingClientRect').mockReturnValue(bannerRect);

    const stopPreObserved = service.observeElement(
      CONSENT_BANNER_INSET_ID,
      'bottom',
      preObservedEl,
      { fallbackHeightPx: 120 },
    );
    const rafCountAfterObserve = rafQueue.size;
    preObservedEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    // No focus rAF should even be scheduled because preObservedEl is already observed.
    expect(rafQueue.size).toBe(rafCountAfterObserve);

    flushRaf();
    expect(scrollBySpy).not.toHaveBeenCalled();

    stopPreObserved();
    preObservedEl.remove();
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

describe('observeViewportInset', () => {
  const originalMatchMedia = window.matchMedia;

  function mockRafQueue(): () => void {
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
    return () => {
      const callbacks = Array.from(rafQueue.values());
      rafQueue.clear();
      for (const cb of callbacks) {
        cb(0);
      }
    };
  }

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('observes an element in the browser, cleans up when hidden, and tears down on destroy', async () => {
    @Component({
      standalone: true,
      template: `@if (visible()) {
        <aside #overlay></aside>
      }`,
    })
    class TestOverlayComponent {
      readonly visible = signal(false);
      private readonly overlayRef = viewChild<ElementRef<HTMLElement>>('overlay');

      constructor() {
        observeViewportInset(
          'test-overlay',
          'bottom',
          () => (this.visible() ? (this.overlayRef()?.nativeElement ?? null) : null),
          {
            fallbackHeightPx: 56,
            extraMarginPx: 16,
          },
        );
      }
    }

    const flushRaf = mockRafQueue();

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

    TestBed.configureTestingModule({
      imports: [TestOverlayComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ViewportInsetsService);
    const fixture = TestBed.createComponent(TestOverlayComponent);
    const component = fixture.componentInstance;

    await fixture.whenStable();
    expect(service.bottomInset()).toBe(0);
    expect(observeSpy).not.toHaveBeenCalled();

    // Show overlay -> registers inset and observes element.
    component.visible.set(true);
    fixture.detectChanges();
    flushRaf();
    const overlayEl = fixture.nativeElement.querySelector('aside') as HTMLElement;
    expect(observeSpy).toHaveBeenCalledTimes(1);
    expect(observeSpy).toHaveBeenCalledWith(overlayEl);
    expect(service.bottomInset()).toBe(72);
    expect(activeObservers).toBe(1);

    // Hide overlay -> stops observing and clears inset.
    component.visible.set(false);
    fixture.detectChanges();
    expect(unobserveSpy).toHaveBeenCalledWith(overlayEl);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(service.bottomInset()).toBe(0);
    expect(activeObservers).toBe(0);

    // Show again and destroy component -> cleans up on DestroyRef.onDestroy.
    component.visible.set(true);
    fixture.detectChanges();
    flushRaf();
    expect(service.bottomInset()).toBe(72);
    expect(activeObservers).toBe(1);

    fixture.destroy();
    expect(service.bottomInset()).toBe(0);
    expect(activeObservers).toBe(0);
  });

  it('stops the previous observer before observing a swapped element and evaluates dynamic options', async () => {
    @Component({
      standalone: true,
      template: `@if (variant() === 'a') {
          <div #wrapper data-variant="a"><section #overlay></section></div>
        } @else {
          <div #wrapper data-variant="b"><section #overlay></section></div>
        }`,
    })
    class SwappingOverlayComponent {
      readonly variant = signal<'a' | 'b'>('a');
      private readonly overlayRef = viewChild<ElementRef<HTMLElement>>('overlay');
      private readonly wrapperRef = viewChild<ElementRef<HTMLElement>>('wrapper');

      constructor() {
        observeViewportInset(
          'swapping-overlay',
          'bottom',
          () => this.overlayRef()?.nativeElement ?? null,
          () => ({
            fallbackHeightPx: 100,
            marginElement: this.wrapperRef()?.nativeElement ?? null,
            marginProperty: 'paddingTop',
          }),
        );
      }
    }

    const flushRaf = mockRafQueue();
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      if (el instanceof HTMLElement && el.dataset['variant'] === 'b') {
        return { paddingTop: '24px', top: 'auto' } as CSSStyleDeclaration;
      }
      return { paddingTop: '16px', top: 'auto' } as CSSStyleDeclaration;
    });

    TestBed.configureTestingModule({
      imports: [SwappingOverlayComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ViewportInsetsService);
    const events: string[] = [];
    const originalObserveElement = service.observeElement.bind(service);
    vi.spyOn(service, 'observeElement').mockImplementation((id, edge, el, opts) => {
      events.push(`observe:${id}`);
      const stop = originalObserveElement(id, edge, el, opts);
      return () => {
        events.push(`stop:${id}`);
        stop();
      };
    });

    const fixture = TestBed.createComponent(SwappingOverlayComponent);
    await fixture.whenStable();
    flushRaf();
    const firstEl = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(events).toEqual(['observe:swapping-overlay']);
    expect(service.getInset('swapping-overlay')).toBe(116);

    // Swap directly to a different DOM element without passing through null.
    fixture.componentInstance.variant.set('b');
    fixture.detectChanges();
    flushRaf();
    const secondEl = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(secondEl).not.toBe(firstEl);
    expect(events).toEqual([
      'observe:swapping-overlay',
      'stop:swapping-overlay',
      'observe:swapping-overlay',
    ]);
    expect(service.getInset('swapping-overlay')).toBe(124);

    fixture.destroy();
    expect(events).toEqual([
      'observe:swapping-overlay',
      'stop:swapping-overlay',
      'observe:swapping-overlay',
      'stop:swapping-overlay',
    ]);
    expect(service.getInset('swapping-overlay')).toBe(0);
  });

  it('delays cleanup during leaveDurationMs, cancels if reopened, and clears immediately on reduced motion or destroy', async () => {
    @Component({
      standalone: true,
      template: `@if (visible()) {
        <section #overlay></section>
      }`,
    })
    class LeavingOverlayComponent {
      readonly visible = signal(true);
      private readonly overlayRef = viewChild<ElementRef<HTMLElement>>('overlay');

      constructor() {
        observeViewportInset(
          'leaving-overlay',
          'bottom',
          () => (this.visible() ? (this.overlayRef()?.nativeElement ?? null) : null),
          {
            fallbackHeightPx: 80,
            leaveDurationMs: 200,
          },
        );
      }
    }

    const flushRaf = mockRafQueue();

    TestBed.configureTestingModule({
      imports: [LeavingOverlayComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ViewportInsetsService);
    const fixture = TestBed.createComponent(LeavingOverlayComponent);
    await fixture.whenStable();
    flushRaf();
    expect(service.getInset('leaving-overlay')).toBe(80);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    // Hide -> inset stays active until 200ms elapses, unless reopened before then.
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    expect(service.getInset('leaving-overlay')).toBe(80);

    vi.advanceTimersByTime(100);
    expect(service.getInset('leaving-overlay')).toBe(80);

    // Reopen before timeout -> cancels pending teardown and keeps inset active.
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();
    flushRaf();
    vi.advanceTimersByTime(250);
    expect(service.getInset('leaving-overlay')).toBe(80);

    // Hide again and let timeout complete -> inset clears at 200ms.
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    vi.advanceTimersByTime(199);
    expect(service.getInset('leaving-overlay')).toBe(80);
    vi.advanceTimersByTime(1);
    expect(service.getInset('leaving-overlay')).toBe(0);

    // When prefers-reduced-motion is active, hide clears immediately without waiting 200ms.
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();
    flushRaf();
    expect(service.getInset('leaving-overlay')).toBe(80);
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    expect(service.getInset('leaving-overlay')).toBe(0);

    // Restore reduced motion off, show, hide, and destroy before timeout -> clears immediately.
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();
    flushRaf();
    expect(service.getInset('leaving-overlay')).toBe(80);
    fixture.componentInstance.visible.set(false);
    fixture.detectChanges();
    fixture.destroy();
    expect(service.getInset('leaving-overlay')).toBe(0);
  });

  it('skips observeElement and leaves no listeners behind during SSR', async () => {
    @Component({
      standalone: true,
      template: `<aside #overlay></aside>`,
    })
    class SsrOverlayComponent {
      private readonly overlayRef = viewChild<ElementRef<HTMLElement>>('overlay');

      constructor() {
        observeViewportInset(
          'ssr-overlay',
          'bottom',
          () => this.overlayRef()?.nativeElement ?? null,
          { fallbackHeightPx: 56 },
        );
      }
    }

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SsrOverlayComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const service = TestBed.inject(ViewportInsetsService);
    const observeSpy = vi.spyOn(service, 'observeElement');

    const fixture = TestBed.createComponent(SsrOverlayComponent);
    await fixture.whenStable();

    expect(observeSpy).not.toHaveBeenCalled();
    expect(service.bottomInset()).toBe(0);
    expect(() => fixture.destroy()).not.toThrow();
  });
});
