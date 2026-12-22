import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FixedBannerOffsetService } from './fixed-banner-offset.service';

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];

  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: ResizeObserverCallback) {
    MockResizeObserver.instances.push(this);
  }

  trigger(entries: Partial<ResizeObserverEntry>[]): void {
    this.callback(entries as ResizeObserverEntry[], this as unknown as ResizeObserver);
  }
}

describe('FixedBannerOffsetService', () => {
  let service: FixedBannerOffsetService;
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    MockResizeObserver.instances = [];
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(FixedBannerOffsetService);
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    vi.restoreAllMocks();
  });

  it('publishes the maximum active height to --terraco-bottom-banner-height and keeps --terraco-consent-banner-height synced', () => {
    const consentEl = document.createElement('div');
    const errorEl = document.createElement('div');

    const cleanupConsent = service.observeBanner('consent', consentEl);
    const cleanupError = service.observeBanner('navigation-error', errorEl);

    expect(MockResizeObserver.instances).toHaveLength(2);
    const [consentObserver, errorObserver] = MockResizeObserver.instances;

    consentObserver.trigger([{ borderBoxSize: [{ blockSize: 132.2, inlineSize: 390 }] }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '133px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '133px',
    );

    errorObserver.trigger([{ borderBoxSize: [{ blockSize: 184.4, inlineSize: 390 }] }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '185px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '133px',
    );

    // Clearing the taller navigation error banner falls back to consent banner height
    cleanupError();
    expect(errorObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '133px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '133px',
    );

    // Clearing consent banner removes both CSS custom properties
    cleanupConsent();
    expect(consentObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );
  });

  it('deduplicates writes when rounded height does not change', () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');
    const consentEl = document.createElement('div');

    const cleanup = service.observeBanner('consent', consentEl);
    const observer = MockResizeObserver.instances[0];

    observer.trigger([{ borderBoxSize: [{ blockSize: 120.1, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(2);

    // Same rounded height (121px) should not write again
    observer.trigger([{ borderBoxSize: [{ blockSize: 120.9, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(2);

    cleanup();
  });

  it('falls back to getBoundingClientRect when ResizeObserver is unavailable', () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;
    const errorEl = document.createElement('div');
    vi.spyOn(errorEl, 'getBoundingClientRect').mockReturnValue({ height: 156.2 } as DOMRect);

    const cleanup = service.observeBanner('navigation-error', errorEl);

    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '157px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );

    cleanup();
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '',
    );
  });
});
