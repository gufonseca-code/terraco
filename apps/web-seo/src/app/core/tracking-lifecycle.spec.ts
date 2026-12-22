import { Injectable, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { CONSENT_STORAGE_KEY, ConsentService } from './consent.service';
import {
  PRODUCTION_HOSTNAMES,
  TrackingLifecycleHandle,
  createConsentGatedTrackingLifecycle,
  isTrackingAllowed,
  normalizeTrackingId,
} from './tracking-lifecycle';

const TEST_FLAG = '__TERRACO_TEST_TRACKING_HELPER__';
const TEST_SCRIPT_ID = 'terraco-test-tracking-js';

interface TestTrackingWindow extends Window {
  [TEST_FLAG]?: boolean;
}

describe('tracking-lifecycle', () => {
  describe('PRODUCTION_HOSTNAMES', () => {
    it('contains only the official production hostnames', () => {
      expect(Array.from(PRODUCTION_HOSTNAMES)).toEqual([
        'meuterraco.com.br',
        'www.meuterraco.com.br',
      ]);
    });
  });

  describe('normalizeTrackingId', () => {
    it('returns null for nullish, empty, or whitespace-only values and trims valid IDs', () => {
      expect(normalizeTrackingId(null)).toBeNull();
      expect(normalizeTrackingId(undefined)).toBeNull();
      expect(normalizeTrackingId('')).toBeNull();
      expect(normalizeTrackingId('   \t\n ')).toBeNull();
      expect(normalizeTrackingId('  G-TEST123  ')).toBe('G-TEST123');
    });
  });

  describe('isTrackingAllowed', () => {
    const createFakeWindow = (hostname: string, flagValue?: unknown): Window =>
      ({
        location: { hostname },
        [TEST_FLAG]: flagValue,
      }) as unknown as Window;

    it('returns false when not running in a browser platform', () => {
      expect(
        isTrackingAllowed({
          isBrowser: false,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('meuterraco.com.br', true),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);
    });

    it('returns false when trackingId is missing or whitespace', () => {
      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: '   ',
          windowRef: createFakeWindow('meuterraco.com.br', true),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);
    });

    it('returns false when windowRef is null', () => {
      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: null,
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);
    });

    it('allows non-production hostnames only when testFlag is strictly true', () => {
      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('localhost', true),
          testFlag: TEST_FLAG,
        }),
      ).toBe(true);

      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('localhost', 'true'),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);

      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('localhost', false),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);
    });

    it('allows production hostnames and rejects lookalike or staging hostnames without testFlag', () => {
      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('meuterraco.com.br'),
          testFlag: TEST_FLAG,
        }),
      ).toBe(true);

      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('www.meuterraco.com.br'),
          testFlag: TEST_FLAG,
        }),
      ).toBe(true);

      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('staging.meuterraco.com.br'),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);

      expect(
        isTrackingAllowed({
          isBrowser: true,
          trackingId: 'G-TEST123',
          windowRef: createFakeWindow('meuterraco.com.br.example.com'),
          testFlag: TEST_FLAG,
        }),
      ).toBe(false);
    });
  });

  describe('createConsentGatedTrackingLifecycle', () => {
    let routerEvents$: Subject<NavigationEnd>;
    let mockRouter: {
      events: Subject<NavigationEnd>;
      navigated: boolean;
      url: string;
    };

    const getWindow = (): TestTrackingWindow => window as TestTrackingWindow;

    beforeEach(() => {
      vi.useFakeTimers();
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
      document.getElementById(TEST_SCRIPT_ID)?.remove();
      getWindow()[TEST_FLAG] = true;

      routerEvents$ = new Subject<NavigationEnd>();
      mockRouter = {
        events: routerEvents$,
        navigated: true,
        url: '/lancamentos',
      };
    });

    afterEach(() => {
      vi.useRealTimers();
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
      document.getElementById(TEST_SCRIPT_ID)?.remove();
      delete getWindow()[TEST_FLAG];
    });

    it('returns a no-op handle on non-browser platforms', () => {
      const onActivate = vi.fn();
      const onRevoke = vi.fn();
      const onPageView = vi.fn();

      @Injectable()
      class ServerTrackingHarness {
        readonly handle: TrackingLifecycleHandle = createConsentGatedTrackingLifecycle({
          getTrackingId: () => 'ID-123',
          testFlag: TEST_FLAG,
          scriptId: TEST_SCRIPT_ID,
          getScriptUrl: () => 'https://example.com/tracker.js',
          onActivate,
          onRevoke,
          onPageView,
        });
      }

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: Router, useValue: mockRouter },
          ServerTrackingHarness,
        ],
      });

      const consentService = TestBed.inject(ConsentService);
      const harness = TestBed.inject(ServerTrackingHarness);
      consentService.accept();
      TestBed.tick();
      vi.runAllTimers();

      expect(harness.handle.isActive()).toBe(false);
      expect(harness.handle.isAllowed()).toBe(false);
      expect(onActivate).not.toHaveBeenCalled();
      expect(onRevoke).not.toHaveBeenCalled();
      expect(onPageView).not.toHaveBeenCalled();
      expect(document.getElementById(TEST_SCRIPT_ID)).toBeNull();
    });

    it('cancels a pending page view when consent is revoked before the timer fires', () => {
      const onActivate = vi.fn();
      const onRevoke = vi.fn();
      const onPageView = vi.fn();

      @Injectable()
      class RevokeBeforeTimerHarness {
        readonly handle = createConsentGatedTrackingLifecycle({
          getTrackingId: () => '  ID-123  ',
          testFlag: TEST_FLAG,
          scriptId: TEST_SCRIPT_ID,
          getScriptUrl: (id) => `https://example.com/tracker.js?id=${id}`,
          onActivate,
          onRevoke,
          onPageView,
        });
      }

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: Router, useValue: mockRouter },
          RevokeBeforeTimerHarness,
        ],
      });

      const consentService = TestBed.inject(ConsentService);
      const harness = TestBed.inject(RevokeBeforeTimerHarness);
      TestBed.tick();

      consentService.accept();
      TestBed.tick();
      expect(harness.handle.isActive()).toBe(true);
      expect(onActivate).toHaveBeenCalledWith(
        expect.objectContaining({ trackingId: 'ID-123', isFirstActivation: true }),
      );

      // Revoke before setTimeout(..., 0) runs.
      consentService.decline();
      TestBed.tick();
      vi.runAllTimers();

      expect(harness.handle.isActive()).toBe(false);
      expect(onRevoke).toHaveBeenCalledTimes(1);
      expect(onPageView).not.toHaveBeenCalled();
    });

    it('cancels pending page-view timers on destroy and does not duplicate pre-existing script tags', () => {
      const existingScript = document.createElement('script');
      existingScript.id = TEST_SCRIPT_ID;
      document.head.appendChild(existingScript);

      const onPageView = vi.fn();

      @Injectable()
      class DestroyHarness {
        readonly handle = createConsentGatedTrackingLifecycle({
          getTrackingId: () => 'ID-123',
          testFlag: TEST_FLAG,
          scriptId: TEST_SCRIPT_ID,
          getScriptUrl: () => 'https://example.com/tracker.js',
          onActivate: vi.fn(),
          onRevoke: vi.fn(),
          onPageView,
        });
      }

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: Router, useValue: mockRouter },
          DestroyHarness,
        ],
      });

      const consentService = TestBed.inject(ConsentService);
      TestBed.inject(DestroyHarness);
      TestBed.tick();

      consentService.accept();
      TestBed.tick();
      expect(document.querySelectorAll(`#${TEST_SCRIPT_ID}`)).toHaveLength(1);

      // Destroy injector before pending page view fires.
      TestBed.resetTestingModule();
      vi.runAllTimers();

      expect(onPageView).not.toHaveBeenCalled();
    });

    it('coalesces rapid NavigationEnd events to the latest URL and waits when router has not navigated yet', () => {
      mockRouter.navigated = false;
      const onPageView = vi.fn();

      @Injectable()
      class NavigationHarness {
        readonly handle = createConsentGatedTrackingLifecycle({
          getTrackingId: () => 'ID-123',
          testFlag: TEST_FLAG,
          scriptId: TEST_SCRIPT_ID,
          getScriptUrl: () => 'https://example.com/tracker.js',
          onActivate: vi.fn(),
          onRevoke: vi.fn(),
          onPageView,
        });
      }

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: Router, useValue: mockRouter },
          NavigationHarness,
        ],
      });

      const consentService = TestBed.inject(ConsentService);
      TestBed.inject(NavigationHarness);
      TestBed.tick();

      consentService.accept();
      TestBed.tick();
      vi.runAllTimers();

      // router.navigated was false, so no initial page view fired yet.
      expect(onPageView).not.toHaveBeenCalled();

      routerEvents$.next(new NavigationEnd(1, '/a', '/a'));
      routerEvents$.next(new NavigationEnd(2, '/b', '/b'));
      vi.runAllTimers();

      expect(onPageView).toHaveBeenCalledTimes(1);
      expect(onPageView).toHaveBeenCalledWith(expect.objectContaining({ url: '/b' }));
    });
  });
});
