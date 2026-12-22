import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { CONSENT_STORAGE_KEY, ConsentService } from './consent.service';
import { ANALYTICS_CONFIG } from './site.config';

interface TestAnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
}

describe('AnalyticsService', () => {
  let consentService: ConsentService;
  let routerEvents$: Subject<NavigationEnd>;
  let mockRouter: {
    events: Subject<NavigationEnd>;
    navigated: boolean;
    url: string;
  };
  let originalTitle: string;

  const getWindow = (): TestAnalyticsWindow => window as TestAnalyticsWindow;

  const getDataLayerEntries = (): unknown[][] => {
    const dl = getWindow().dataLayer;
    if (!Array.isArray(dl)) {
      return [];
    }
    return dl.map((entry) =>
      Array.isArray(entry) ? entry : Array.from(entry as ArrayLike<unknown>),
    );
  };

  beforeEach(() => {
    vi.useFakeTimers();
    originalTitle = document.title;
    document.title = 'Terraço | Lançamentos em BH';
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.getElementById('terraco-gtag-js')?.remove();

    const win = getWindow();
    delete win.dataLayer;
    delete win.gtag;
    win.__TERRACO_ENABLE_ANALYTICS_FOR_TEST__ = true;

    routerEvents$ = new Subject<NavigationEnd>();
    mockRouter = {
      events: routerEvents$,
      navigated: true,
      url: '/lancamentos/prime-view',
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: Router, useValue: mockRouter },
        {
          provide: ANALYTICS_CONFIG,
          useValue: {
            measurementId: 'G-TM99M0DRMF',
            metaPixelId: '1201844808850647',
          },
        },
      ],
    });

    consentService = TestBed.inject(ConsentService);
    TestBed.inject(AnalyticsService);
    TestBed.tick();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.title = originalTitle;
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.getElementById('terraco-gtag-js')?.remove();
    const win = getWindow();
    delete win.dataLayer;
    delete win.gtag;
    delete win.__TERRACO_ENABLE_ANALYTICS_FOR_TEST__;
  });

  it('does not create dataLayer or inject gtag script before consent or after decline', () => {
    expect(getWindow().dataLayer).toBeUndefined();
    expect(getWindow().gtag).toBeUndefined();
    expect(document.getElementById('terraco-gtag-js')).toBeNull();

    consentService.decline();
    TestBed.tick();
    routerEvents$.next(new NavigationEnd(1, '/lancamentos', '/lancamentos'));
    vi.runAllTimers();

    expect(getWindow().dataLayer).toBeUndefined();
    expect(getWindow().gtag).toBeUndefined();
    expect(document.getElementById('terraco-gtag-js')).toBeNull();
  });

  it('initializes Consent Mode v2 defaults, grants analytics, injects gtag once, and captures updated document.title on deferred page_view', () => {
    consentService.accept();
    TestBed.tick();

    // Simulate SeoService updating document.title before the deferred macrotask runs.
    document.title = 'Prime View | Terraço';
    vi.runAllTimers();

    const entries = getDataLayerEntries();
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
    expect(entries[1]).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    expect(entries[2][0]).toBe('js');
    expect(entries[2][1]).toBeInstanceOf(Date);
    expect(entries[3]).toEqual(['config', 'G-TM99M0DRMF', { send_page_view: false }]);
    expect(entries[4]).toEqual([
      'event',
      'page_view',
      {
        page_path: '/lancamentos/prime-view',
        page_title: 'Prime View | Terraço',
      },
    ]);

    const scripts = document.querySelectorAll<HTMLScriptElement>('#terraco-gtag-js');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].async).toBe(true);
    expect(scripts[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=G-TM99M0DRMF');
  });

  it('revokes analytics on decline, cancels pending page_view, and ignores subsequent navigations', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    routerEvents$.next(new NavigationEnd(2, '/privacidade', '/privacidade'));
    consentService.decline();
    TestBed.tick();
    vi.runAllTimers();

    routerEvents$.next(new NavigationEnd(3, '/sobre', '/sobre'));
    vi.runAllTimers();

    const entries = getDataLayerEntries();
    expect(entries).toContainEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    const pageViews = entries.filter((entry) => entry[0] === 'event' && entry[1] === 'page_view');
    expect(pageViews).toHaveLength(1);
  });

  it('re-grants analytics and resumes page_view tracking on re-accept without duplicating js, config, or script tag', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    consentService.decline();
    TestBed.tick();

    document.title = 'Re-accepted Title | Terraço';
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    const entries = getDataLayerEntries();
    expect(entries.filter((entry) => entry[0] === 'js')).toHaveLength(1);
    expect(entries.filter((entry) => entry[0] === 'config')).toHaveLength(1);
    expect(
      entries.filter(
        (entry) =>
          entry[0] === 'consent' &&
          entry[1] === 'update' &&
          (entry[2] as { analytics_storage?: string }).analytics_storage === 'granted',
      ),
    ).toHaveLength(2);
    expect(entries.filter((entry) => entry[0] === 'event' && entry[1] === 'page_view')).toEqual([
      [
        'event',
        'page_view',
        {
          page_path: '/lancamentos/prime-view',
          page_title: 'Terraço | Lançamentos em BH',
        },
      ],
      [
        'event',
        'page_view',
        {
          page_path: '/lancamentos/prime-view',
          page_title: 'Re-accepted Title | Terraço',
        },
      ],
    ]);
    expect(document.querySelectorAll('#terraco-gtag-js')).toHaveLength(1);
  });

  it('does not activate on localhost when test opt-in flag is absent', () => {
    delete getWindow().__TERRACO_ENABLE_ANALYTICS_FOR_TEST__;

    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    expect(getWindow().dataLayer).toBeUndefined();
    expect(document.getElementById('terraco-gtag-js')).toBeNull();
  });
});
