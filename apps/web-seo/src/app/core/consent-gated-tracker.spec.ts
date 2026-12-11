import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  PLATFORM_ID,
  provideZonelessChangeDetection,
  signal,
  type WritableSignal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createConsentGatedTracker,
  type ConsentGatedTracker,
  type ConsentGatedTrackerActivationContext,
  type ConsentGatedTrackerOptions,
} from './consent-gated-tracker';
import { ConsentService, type ConsentStatus } from './consent.service';
import { FirebaseService } from './firebase.service';
import type { FirebaseEnvironmentConfig } from './site.config';

interface MockTrackerWindow extends Window {
  __TEST_TRACKER_FLAG__?: boolean;
  __OTHER_TRACKER_FLAG__?: boolean;
}

interface MockRouterState {
  events$: Subject<unknown>;
  router: {
    events: ReturnType<Subject<unknown>['asObservable']>;
    navigated: boolean;
    url: string;
  };
}

function createMockRouter(initialUrl = '/', navigated = false): MockRouterState {
  const events$ = new Subject<unknown>();
  return {
    events$,
    router: {
      events: events$.asObservable(),
      navigated,
      url: initialUrl,
    },
  };
}

function createDocumentWithHostname(hostname: string): {
  doc: Document;
  win: MockTrackerWindow;
} {
  const realDoc = document.implementation.createHTMLDocument('Test');
  const win = {
    location: { hostname, pathname: '/' },
  } as unknown as MockTrackerWindow;

  Object.defineProperty(realDoc, 'defaultView', {
    configurable: true,
    value: win,
  });

  return { doc: realDoc, win };
}

describe('createConsentGatedTracker', () => {
  let consentStatus: WritableSignal<ConsentStatus>;
  let mockRouter: MockRouterState;
  let firebaseConfig: Partial<FirebaseEnvironmentConfig>;
  let mockDoc: Document;
  let mockWin: MockTrackerWindow;

  let onActivate: ReturnType<
    typeof vi.fn<(ctx: ConsentGatedTrackerActivationContext<MockTrackerWindow>) => boolean | void>
  >;
  let onDeactivate: ReturnType<typeof vi.fn<(win: MockTrackerWindow | null) => void>>;
  let onPageView: ReturnType<typeof vi.fn<(url: string, win: MockTrackerWindow) => void>>;

  function setupTracker(overrides?: {
    platformId?: string;
    hostname?: string;
    navigated?: boolean;
    initialUrl?: string;
    config?: Partial<FirebaseEnvironmentConfig>;
    trackerOptions?: Partial<ConsentGatedTrackerOptions<MockTrackerWindow>>;
  }): ConsentGatedTracker {
    consentStatus = signal<ConsentStatus>('pending');
    mockRouter = createMockRouter(overrides?.initialUrl ?? '/', overrides?.navigated ?? false);
    firebaseConfig = {
      measurementId: 'G-TEST1234',
      useEmulators: false,
      ...overrides?.config,
    };
    const env = createDocumentWithHostname(overrides?.hostname ?? 'meuterraco.com.br');
    mockDoc = env.doc;
    mockWin = env.win;

    onActivate = vi.fn();
    onDeactivate = vi.fn();
    onPageView = vi.fn();

    @Injectable()
    class TestTrackerHost {
      readonly tracker = createConsentGatedTracker<MockTrackerWindow>({
        getId: (config) => config.measurementId,
        testOverrideFlag: '__TEST_TRACKER_FLAG__',
        scriptId: 'test-tracker-script',
        getScriptUrl: (id) => `https://example.test/sdk.js?id=${encodeURIComponent(id)}`,
        onActivate,
        onDeactivate,
        onPageView,
        ...overrides?.trackerOptions,
      });
    }

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        TestTrackerHost,
        { provide: PLATFORM_ID, useValue: overrides?.platformId ?? 'browser' },
        { provide: DOCUMENT, useValue: mockDoc },
        { provide: Router, useValue: mockRouter.router },
        { provide: ConsentService, useValue: { status: consentStatus } },
        { provide: FirebaseService, useValue: { config: firebaseConfig } },
      ],
    });

    const host = TestBed.inject(TestTrackerHost);
    TestBed.tick();
    return host.tracker;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is a safe no-op on the server platform', () => {
    const tracker = setupTracker({ platformId: 'server' });

    expect(tracker.isBrowser).toBe(false);
    expect(tracker.isAllowed()).toBe(false);
    expect(tracker.isActive()).toBe(false);

    consentStatus.set('accepted');
    TestBed.tick();
    vi.runAllTimers();

    expect(onActivate).not.toHaveBeenCalled();
    expect(mockDoc.getElementById('test-tracker-script')).toBeNull();
  });

  it('validates and trims the configured tracker ID', () => {
    const emptyTracker = setupTracker({ config: { measurementId: '   ' } });
    expect(emptyTracker.isAllowed()).toBe(false);
    consentStatus.set('accepted');
    TestBed.tick();
    expect(onActivate).not.toHaveBeenCalled();

    TestBed.resetTestingModule();

    const paddedTracker = setupTracker({ config: { measurementId: '  G-TRIMMED  ' } });
    expect(paddedTracker.isAllowed()).toBe(true);
    consentStatus.set('accepted');
    TestBed.tick();

    expect(onActivate).toHaveBeenCalledWith({
      id: 'G-TRIMMED',
      win: mockWin,
      isFirstActivation: true,
    });
    const script = mockDoc.getElementById('test-tracker-script') as HTMLScriptElement | null;
    expect(script?.src).toBe('https://example.test/sdk.js?id=G-TRIMMED');
    expect(script?.async).toBe(true);
  });

  it('gates activation by production hostnames, emulator flag, and per-tracker test override flag', () => {
    const apexTracker = setupTracker({ hostname: 'meuterraco.com.br' });
    expect(apexTracker.isAllowed()).toBe(true);
    TestBed.resetTestingModule();

    const wwwTracker = setupTracker({ hostname: 'www.meuterraco.com.br' });
    expect(wwwTracker.isAllowed()).toBe(true);
    TestBed.resetTestingModule();

    const nonProdTracker = setupTracker({ hostname: 'staging.meuterraco.com.br' });
    expect(nonProdTracker.isAllowed()).toBe(false);
    mockWin.__OTHER_TRACKER_FLAG__ = true;
    expect(nonProdTracker.isAllowed()).toBe(false);
    mockWin.__TEST_TRACKER_FLAG__ = true;
    expect(nonProdTracker.isAllowed()).toBe(true);
    TestBed.resetTestingModule();

    const emulatorTracker = setupTracker({
      hostname: 'meuterraco.com.br',
      config: { useEmulators: true },
    });
    expect(emulatorTracker.isAllowed()).toBe(false);
    mockWin.__TEST_TRACKER_FLAG__ = true;
    expect(emulatorTracker.isAllowed()).toBe(true);
  });

  it('handles accept, revoke, and re-accept consent transitions idempotently', () => {
    const tracker = setupTracker({ navigated: true, initialUrl: '/lancamentos' });

    expect(tracker.isActive()).toBe(false);
    expect(onActivate).not.toHaveBeenCalled();

    // First accept
    consentStatus.set('accepted');
    TestBed.tick();

    expect(tracker.isActive()).toBe(true);
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenLastCalledWith({
      id: 'G-TEST1234',
      win: mockWin,
      isFirstActivation: true,
    });
    expect(mockDoc.head.querySelectorAll('#test-tracker-script')).toHaveLength(1);

    vi.runAllTimers();
    expect(onPageView).toHaveBeenCalledTimes(1);
    expect(onPageView).toHaveBeenLastCalledWith('/lancamentos', mockWin);

    // Revoke
    consentStatus.set('declined');
    TestBed.tick();

    expect(tracker.isActive()).toBe(false);
    expect(onDeactivate).toHaveBeenCalledTimes(1);
    expect(onDeactivate).toHaveBeenCalledWith(mockWin);

    // Navigation while revoked does not fire pageviews
    mockRouter.events$.next(new NavigationEnd(1, '/bairros', '/bairros'));
    vi.runAllTimers();
    expect(onPageView).toHaveBeenCalledTimes(1);

    // Re-accept: isFirstActivation is false and script is not duplicated
    consentStatus.set('accepted');
    TestBed.tick();

    expect(tracker.isActive()).toBe(true);
    expect(onActivate).toHaveBeenCalledTimes(2);
    expect(onActivate).toHaveBeenLastCalledWith({
      id: 'G-TEST1234',
      win: mockWin,
      isFirstActivation: false,
    });
    expect(mockDoc.head.querySelectorAll('#test-tracker-script')).toHaveLength(1);
  });

  it('does not inject a duplicate script if the script element already exists in the DOM', () => {
    setupTracker();

    const existing = mockDoc.createElement('script');
    existing.id = 'test-tracker-script';
    existing.src = 'https://example.test/preexisting.js';
    mockDoc.head.appendChild(existing);

    consentStatus.set('accepted');
    TestBed.tick();

    const scripts = mockDoc.head.querySelectorAll('#test-tracker-script');
    expect(scripts).toHaveLength(1);
    expect((scripts[0] as HTMLScriptElement).src).toBe('https://example.test/preexisting.js');
  });

  it('aborts activation when onActivate returns false', () => {
    const tracker = setupTracker({
      navigated: true,
      trackerOptions: {
        onActivate: () => false,
      },
    });

    consentStatus.set('accepted');
    TestBed.tick();
    vi.runAllTimers();

    expect(tracker.isActive()).toBe(false);
    expect(mockDoc.getElementById('test-tracker-script')).toBeNull();
    expect(onPageView).not.toHaveBeenCalled();
  });

  it('coalesces rapid NavigationEnd events and cancels pending pageviews on revoke or destroy', () => {
    setupTracker({ navigated: false });

    consentStatus.set('accepted');
    TestBed.tick();

    mockRouter.events$.next(new NavigationEnd(1, '/primeira', '/primeira'));
    mockRouter.events$.next(new NavigationEnd(2, '/segunda', '/segunda-final'));
    vi.runAllTimers();

    expect(onPageView).toHaveBeenCalledTimes(1);
    expect(onPageView).toHaveBeenCalledWith('/segunda-final', mockWin);

    // Cancel pending pageview when consent is revoked before macrotask runs
    mockRouter.events$.next(new NavigationEnd(3, '/terceira', '/terceira'));
    consentStatus.set('declined');
    TestBed.tick();
    vi.runAllTimers();
    expect(onPageView).toHaveBeenCalledTimes(1);

    // Cancel pending pageview when injection context is destroyed
    consentStatus.set('accepted');
    TestBed.tick();
    mockRouter.events$.next(new NavigationEnd(4, '/quarta', '/quarta'));
    TestBed.resetTestingModule();
    vi.runAllTimers();
    expect(onPageView).toHaveBeenCalledTimes(1);
  });

  it('requires onDeactivate in ConsentGatedTrackerOptions at compile time', () => {
    // @ts-expect-error onDeactivate is required so every tracker implements consent revocation
    const invalidOptions: ConsentGatedTrackerOptions<MockTrackerWindow> = {
      getId: (config) => config.measurementId,
      testOverrideFlag: '__TEST_TRACKER_FLAG__',
      scriptId: 'test-tracker-script',
      getScriptUrl: (id) => `https://example.test/sdk.js?id=${encodeURIComponent(id)}`,
      onActivate: () => undefined,
      onPageView: () => undefined,
    };

    expect(invalidOptions.scriptId).toBe('test-tracker-script');
  });
});
