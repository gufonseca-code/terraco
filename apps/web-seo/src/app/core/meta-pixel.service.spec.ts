import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { CONSENT_STORAGE_KEY, ConsentService } from './consent.service';
import { FirebaseService } from './firebase.service';
import { MetaPixelService } from './meta-pixel.service';

interface TestMetaPixelWindow extends Window {
  fbq?: {
    (...args: unknown[]): void;
    queue: unknown[][];
  };
  _fbq?: unknown;
  __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
}

describe('MetaPixelService', () => {
  let consentService: ConsentService;
  let routerEvents$: Subject<NavigationEnd>;
  let mockRouter: {
    events: Subject<NavigationEnd>;
    navigated: boolean;
    url: string;
  };

  const getWindow = (): TestMetaPixelWindow => window as TestMetaPixelWindow;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.getElementById('terraco-meta-pixel-js')?.remove();

    const win = getWindow();
    delete win.fbq;
    delete win._fbq;
    win.__TERRACO_ENABLE_META_PIXEL_FOR_TEST__ = true;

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
          provide: FirebaseService,
          useValue: {
            config: {
              metaPixelId: '1201844808850647',
              useEmulators: false,
            },
          },
        },
      ],
    });

    consentService = TestBed.inject(ConsentService);
    TestBed.inject(MetaPixelService);
    TestBed.tick();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.getElementById('terraco-meta-pixel-js')?.remove();
    const win = getWindow();
    delete win.fbq;
    delete win._fbq;
    delete win.__TERRACO_ENABLE_META_PIXEL_FOR_TEST__;
  });

  it('grants consent, initializes pixel, injects script once, and tracks PageView on accept', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    const queue = getWindow().fbq?.queue ?? [];
    expect(queue).toEqual([
      ['consent', 'grant'],
      ['init', '1201844808850647'],
      ['track', 'PageView'],
    ]);
    expect(document.querySelectorAll('#terraco-meta-pixel-js')).toHaveLength(1);
  });

  it('revokes consent on decline and stops further PageView and WhatsAppClick events', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    consentService.decline();
    TestBed.tick();

    const queueAfterRevoke = getWindow().fbq?.queue ?? [];
    expect(queueAfterRevoke).toContainEqual(['consent', 'revoke']);

    // Navigation and WhatsApp clicks after revocation must not emit events.
    routerEvents$.next(new NavigationEnd(2, '/privacidade', '/privacidade'));
    vi.runAllTimers();

    const link = document.createElement('a');
    link.href = 'https://wa.me/5531995519487';
    document.body.appendChild(link);
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    link.remove();

    const finalQueue = getWindow().fbq?.queue ?? [];
    expect(finalQueue.filter((entry) => entry[0] === 'track')).toHaveLength(1);
    expect(finalQueue.filter((entry) => entry[0] === 'trackCustom')).toHaveLength(0);
  });

  it('re-grants consent and resumes PageView tracking on re-accept without duplicating script or init', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    consentService.decline();
    TestBed.tick();

    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    const queue = getWindow().fbq?.queue ?? [];
    expect(queue).toEqual([
      ['consent', 'grant'],
      ['init', '1201844808850647'],
      ['track', 'PageView'],
      ['consent', 'revoke'],
      ['consent', 'grant'],
      ['track', 'PageView'],
    ]);
    expect(document.querySelectorAll('#terraco-meta-pixel-js')).toHaveLength(1);
  });

  it('tracks WhatsAppClick with content_name and page_path when clicking a wa.me link', () => {
    consentService.accept();
    TestBed.tick();
    vi.runAllTimers();

    const link = document.createElement('a');
    link.href = 'https://wa.me/5531995519487?text=Oi';
    document.body.appendChild(link);
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    link.remove();

    const queue = getWindow().fbq?.queue ?? [];
    expect(queue).toContainEqual([
      'trackCustom',
      'WhatsAppClick',
      { content_name: 'prime-view', page_path: '/lancamentos/prime-view' },
    ]);
  });
});
