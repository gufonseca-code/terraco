import { DOCUMENT } from '@angular/common';
import {
  PLATFORM_ID,
  provideZonelessChangeDetection,
  signal,
  type WritableSignal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { ConsentService, type ConsentStatus } from './consent.service';
import { FirebaseService } from './firebase.service';
import type { FirebaseEnvironmentConfig } from './site.config';

interface TestAnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
  __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
}

function toArrayEntries(dataLayer: unknown[] | undefined): unknown[][] {
  return (dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
}

describe('AnalyticsService', () => {
  let consentStatus: WritableSignal<ConsentStatus>;
  let events$: Subject<unknown>;
  let mockDoc: Document;
  let mockWin: TestAnalyticsWindow;
  let mockRouter: {
    events: ReturnType<Subject<unknown>['asObservable']>;
    navigated: boolean;
    url: string;
  };

  function setup(options?: {
    hostname?: string;
    config?: Partial<FirebaseEnvironmentConfig>;
    navigated?: boolean;
    url?: string;
    enableAnalyticsTestFlag?: boolean;
    enableMetaPixelTestFlag?: boolean;
  }): AnalyticsService {
    consentStatus = signal<ConsentStatus>('pending');
    events$ = new Subject<unknown>();
    mockRouter = {
      events: events$.asObservable(),
      navigated: options?.navigated ?? true,
      url: options?.url ?? '/',
    };

    mockDoc = document.implementation.createHTMLDocument('Terraço — Início');
    mockWin = {
      location: { hostname: options?.hostname ?? 'localhost', pathname: '/' },
      __TERRACO_ENABLE_ANALYTICS_FOR_TEST__: options?.enableAnalyticsTestFlag,
      __TERRACO_ENABLE_META_PIXEL_FOR_TEST__: options?.enableMetaPixelTestFlag,
    } as unknown as TestAnalyticsWindow;

    Object.defineProperty(mockDoc, 'defaultView', {
      configurable: true,
      value: mockWin,
    });

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: DOCUMENT, useValue: mockDoc },
        { provide: Router, useValue: mockRouter },
        { provide: ConsentService, useValue: { status: consentStatus } },
        {
          provide: FirebaseService,
          useValue: {
            config: {
              measurementId: 'G-TERRACO123',
              useEmulators: false,
              ...options?.config,
            },
          },
        },
      ],
    });

    const service = TestBed.inject(AnalyticsService);
    TestBed.tick();
    return service;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not create dataLayer, gtag, or inject gtag.js before consent is accepted', () => {
    setup({ enableAnalyticsTestFlag: true });

    expect(mockWin.dataLayer).toBeUndefined();
    expect(mockWin.gtag).toBeUndefined();
    expect(mockDoc.getElementById('terraco-gtag-js')).toBeNull();
  });

  it('ignores the Meta Pixel test override flag and requires its own test flag off production', () => {
    setup({
      hostname: 'localhost',
      enableAnalyticsTestFlag: false,
      enableMetaPixelTestFlag: true,
    });

    consentStatus.set('accepted');
    TestBed.tick();
    vi.runAllTimers();

    expect(mockWin.dataLayer).toBeUndefined();
    expect(mockDoc.getElementById('terraco-gtag-js')).toBeNull();
  });

  it('pushes native Arguments objects, configures Consent Mode v2, injects gtag.js, and dispatches page_view', () => {
    setup({
      enableAnalyticsTestFlag: true,
      navigated: true,
      url: '/lancamentos/prime-view',
    });
    mockDoc.title = 'Prime View | Terraço';

    consentStatus.set('accepted');
    TestBed.tick();

    expect(mockWin.dataLayer).toBeDefined();
    expect(mockWin.dataLayer!.length).toBeGreaterThan(0);
    // Verify gtag stub pushes native Arguments objects required by gtag.js
    expect(Object.prototype.toString.call(mockWin.dataLayer![0])).toBe('[object Arguments]');

    const script = mockDoc.getElementById('terraco-gtag-js') as HTMLScriptElement | null;
    expect(script).not.toBeNull();
    expect(script?.async).toBe(true);
    expect(script?.src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TERRACO123');

    vi.runAllTimers();

    const entries = toArrayEntries(mockWin.dataLayer);
    expect(entries[0]).toEqual([
      'consent',
      'default',
      {
        ad_storage: 'denied',
        analytics_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(entries[1]).toEqual([
      'consent',
      'update',
      {
        analytics_storage: 'granted',
      },
    ]);
    expect(entries[2]?.[0]).toBe('js');
    expect(entries[2]?.[1]).toBeInstanceOf(Date);
    expect(entries[3]).toEqual(['config', 'G-TERRACO123', { send_page_view: false }]);
    expect(entries[4]).toEqual([
      'event',
      'page_view',
      {
        page_path: '/lancamentos/prime-view',
        page_title: 'Prime View | Terraço',
      },
    ]);
  });

  it('denies analytics_storage on revoke, cancels pending pageviews, and does not re-config on re-accept', () => {
    setup({ enableAnalyticsTestFlag: true, navigated: true, url: '/' });

    consentStatus.set('accepted');
    TestBed.tick();

    // Revoke before the initial macrotask page_view fires
    consentStatus.set('declined');
    TestBed.tick();
    vi.runAllTimers();

    let entries = toArrayEntries(mockWin.dataLayer);
    expect(entries.filter((entry) => entry[0] === 'event' && entry[1] === 'page_view')).toEqual([]);
    expect(entries.at(-1)).toEqual([
      'consent',
      'update',
      {
        analytics_storage: 'denied',
      },
    ]);

    // Re-accept: sends consent granted again, skips duplicate js/config, sends page_view on navigation
    consentStatus.set('accepted');
    TestBed.tick();
    mockDoc.title = 'Bairros | Terraço';
    events$.next(new NavigationEnd(1, '/bairros', '/bairros'));
    vi.runAllTimers();

    entries = toArrayEntries(mockWin.dataLayer);
    expect(entries.filter((entry) => entry[0] === 'config')).toHaveLength(1);
    expect(mockDoc.head.querySelectorAll('#terraco-gtag-js')).toHaveLength(1);
    expect(entries.at(-1)).toEqual([
      'event',
      'page_view',
      {
        page_path: '/bairros',
        page_title: 'Bairros | Terraço',
      },
    ]);
  });
});
