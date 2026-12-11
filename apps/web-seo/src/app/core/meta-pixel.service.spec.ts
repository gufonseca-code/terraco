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
import { ConsentService, type ConsentStatus } from './consent.service';
import { FirebaseService } from './firebase.service';
import { WHATSAPP_NUMBER } from './lancamentos.data';
import { MetaPixelService } from './meta-pixel.service';
import type { FirebaseEnvironmentConfig } from './site.config';

interface TestFbqFn {
  (...args: unknown[]): void;
  queue: unknown[][];
}

interface TestMetaPixelWindow extends Window {
  fbq?: TestFbqFn;
  _fbq?: TestFbqFn;
  __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
}

describe('MetaPixelService', () => {
  let consentStatus: WritableSignal<ConsentStatus>;
  let events$: Subject<unknown>;
  let mockDoc: Document;
  let mockWin: TestMetaPixelWindow;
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
    enableMetaPixelTestFlag?: boolean;
  }): MetaPixelService {
    consentStatus = signal<ConsentStatus>('pending');
    events$ = new Subject<unknown>();
    mockRouter = {
      events: events$.asObservable(),
      navigated: options?.navigated ?? true,
      url: options?.url ?? '/',
    };

    mockDoc = document.implementation.createHTMLDocument('Terraço');
    mockWin = {
      location: { hostname: options?.hostname ?? 'localhost', pathname: '/' },
      __TERRACO_ENABLE_META_PIXEL_FOR_TEST__: options?.enableMetaPixelTestFlag,
    } as unknown as TestMetaPixelWindow;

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
              metaPixelId: '988981240606357',
              useEmulators: false,
              ...options?.config,
            },
          },
        },
      ],
    });

    const service = TestBed.inject(MetaPixelService);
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

  it('does not create fbq or inject fbevents.js before consent is accepted', () => {
    setup({ enableMetaPixelTestFlag: true });

    expect(mockWin.fbq).toBeUndefined();
    expect(mockDoc.getElementById('terraco-meta-pixel-js')).toBeNull();
  });

  it('initializes once, injects fbevents.js once, pauses on decline, and resumes on re-accept', () => {
    setup({ enableMetaPixelTestFlag: true, navigated: true, url: '/' });

    consentStatus.set('accepted');
    TestBed.tick();

    const script = mockDoc.getElementById('terraco-meta-pixel-js') as HTMLScriptElement | null;
    expect(script).not.toBeNull();
    expect(script?.async).toBe(true);
    expect(script?.src).toBe('https://connect.facebook.net/en_US/fbevents.js');
    expect(mockWin._fbq).toBe(mockWin.fbq);

    vi.runAllTimers();
    expect(mockWin.fbq?.queue).toEqual([
      ['init', '988981240606357'],
      ['track', 'PageView'],
    ]);

    // Decline stops PageView tracking
    consentStatus.set('declined');
    TestBed.tick();

    events$.next(new NavigationEnd(1, '/privacidade', '/privacidade'));
    vi.runAllTimers();
    expect(mockWin.fbq?.queue.filter((entry) => entry[1] === 'PageView')).toHaveLength(1);

    // Re-accept keeps init/script idempotent and resumes PageView tracking
    consentStatus.set('accepted');
    TestBed.tick();
    events$.next(new NavigationEnd(2, '/lancamentos', '/lancamentos'));
    vi.runAllTimers();

    expect(mockDoc.head.querySelectorAll('#terraco-meta-pixel-js')).toHaveLength(1);
    expect(mockWin.fbq?.queue).toEqual([
      ['init', '988981240606357'],
      ['track', 'PageView'],
      ['track', 'PageView'],
    ]);
  });

  it('tracks capture-phase WhatsAppClick events only while active, stops on decline, and resumes on re-accept', () => {
    setup({
      enableMetaPixelTestFlag: true,
      navigated: false,
      url: '/lancamentos/prime-view?utm_source=meta',
    });

    const whatsappLink = mockDoc.createElement('a');
    whatsappLink.setAttribute('href', `https://wa.me/${WHATSAPP_NUMBER}?text=Oi`);
    const nestedSpan = mockDoc.createElement('span');
    nestedSpan.textContent = 'Falar no WhatsApp';
    whatsappLink.appendChild(nestedSpan);

    const regularLink = mockDoc.createElement('a');
    regularLink.setAttribute('href', '/lancamentos');

    mockDoc.body.appendChild(whatsappLink);
    mockDoc.body.appendChild(regularLink);

    // Click before consent: ignored
    nestedSpan.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(mockWin.fbq).toBeUndefined();

    // Accept consent and click nested span inside WhatsApp link on a launch route
    consentStatus.set('accepted');
    TestBed.tick();

    nestedSpan.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    regularLink.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // Click on a general route resolves content_name to 'geral'
    mockRouter.url = '/bairros/estoril';
    whatsappLink.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(mockWin.fbq?.queue).toEqual([
      ['init', '988981240606357'],
      [
        'trackCustom',
        'WhatsAppClick',
        {
          content_name: 'prime-view',
          page_path: '/lancamentos/prime-view',
        },
      ],
      [
        'trackCustom',
        'WhatsAppClick',
        {
          content_name: 'geral',
          page_path: '/bairros/estoril',
        },
      ],
    ]);

    // Decline consent: ignores subsequent WhatsApp clicks
    consentStatus.set('declined');
    TestBed.tick();
    whatsappLink.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(mockWin.fbq?.queue).toHaveLength(3);

    // Re-accept consent: resumes WhatsAppClick tracking without duplicate init
    consentStatus.set('accepted');
    TestBed.tick();
    mockRouter.url = '/lancamentos/vereda-jardim';
    whatsappLink.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(mockWin.fbq?.queue.filter((entry) => entry[0] === 'init')).toHaveLength(1);
    expect(mockWin.fbq?.queue.at(-1)).toEqual([
      'trackCustom',
      'WhatsAppClick',
      {
        content_name: 'vereda-jardim',
        page_path: '/lancamentos/vereda-jardim',
      },
    ]);
  });

  it('tracks WhatsAppClick only for official Terraço wa.me URLs and ignores share links, other numbers, and malformed hrefs', () => {
    setup({
      enableMetaPixelTestFlag: true,
      navigated: false,
      url: '/lancamentos/prime-view',
    });

    consentStatus.set('accepted');
    TestBed.tick();

    const clickHref = (href: string): void => {
      const anchor = mockDoc.createElement('a');
      anchor.setAttribute('href', href);
      mockDoc.body.appendChild(anchor);
      anchor.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };

    // Valid official Terraço links
    clickHref(`https://wa.me/${WHATSAPP_NUMBER}`);
    clickHref(`https://wa.me/${WHATSAPP_NUMBER}/`);
    clickHref(`https://wa.me/${WHATSAPP_NUMBER}/?text=Oi`);

    // Ignored links: peer-to-peer share, other numbers, extended digits, extra path, wrong scheme/host, malformed/relative
    const ignoredHrefs = [
      'https://wa.me/?text=Confira%20este%20im%C3%B3vel',
      'https://wa.me/5531999999999?text=Oi',
      `https://wa.me/${WHATSAPP_NUMBER}0?text=Oi`,
      `https://wa.me/${WHATSAPP_NUMBER}/extra`,
      `http://wa.me/${WHATSAPP_NUMBER}?text=Oi`,
      `https://sub.wa.me/${WHATSAPP_NUMBER}?text=Oi`,
      'https://[invalid-url',
      'not-a-valid-url',
      '/lancamentos',
    ];

    for (const href of ignoredHrefs) {
      expect(() => clickHref(href)).not.toThrow();
    }

    const whatsAppClicks = mockWin.fbq?.queue.filter(
      (entry) => entry[0] === 'trackCustom' && entry[1] === 'WhatsAppClick',
    );
    expect(whatsAppClicks).toEqual([
      [
        'trackCustom',
        'WhatsAppClick',
        { content_name: 'prime-view', page_path: '/lancamentos/prime-view' },
      ],
      [
        'trackCustom',
        'WhatsAppClick',
        { content_name: 'prime-view', page_path: '/lancamentos/prime-view' },
      ],
      [
        'trackCustom',
        'WhatsAppClick',
        { content_name: 'prime-view', page_path: '/lancamentos/prime-view' },
      ],
    ]);
  });
});
