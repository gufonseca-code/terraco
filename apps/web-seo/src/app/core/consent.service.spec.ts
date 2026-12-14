import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  CONSENT_DISMISSED_SESSION_KEY,
  CONSENT_STORAGE_KEY,
  ConsentService,
} from './consent.service';

describe('ConsentService', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.sessionStorage.removeItem(CONSENT_DISMISSED_SESSION_KEY);
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.sessionStorage.removeItem(CONSENT_DISMISSED_SESSION_KEY);
  });

  it('keeps banner closed during SSR without accessing browser storage', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const service = TestBed.inject(ConsentService);
    expect(service.bannerOpen()).toBe(false);
    expect(service.status()).toBe('pending');
  });

  it('tracks user-initiated opens and consumes the triggering element once', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    const button = document.createElement('button');

    service.openBanner(button);
    expect(service.bannerOpen()).toBe(true);
    expect(service.bannerOpenSource()).toBe('user');
    expect(service.focusRequestId()).toBe(1);
    expect(service.consumeTriggerElement()).toBe(button);
    expect(service.consumeTriggerElement()).toBeNull();
  });

  it('dismisses a pending first-visit banner as declined for the session without persisting to localStorage', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.openBanner();
    expect(service.status()).toBe('pending');
    expect(service.bannerOpen()).toBe(true);

    service.dismiss();

    expect(service.bannerOpen()).toBe(false);
    expect(service.status()).toBe('declined');
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBe('1');
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('clears sessionStorage dismissal when consent is explicitly accepted', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.dismiss();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBe('1');

    service.accept();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"accepted"');
  });

  it('clears sessionStorage dismissal when consent is explicitly declined', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.dismiss();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBe('1');

    service.decline();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"declined"');
  });

  it('preserves accepted status and persisted storage when dismissing a reopened banner', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.accept();
    const persistedBefore = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(service.status()).toBe('accepted');
    expect(persistedBefore).not.toBeNull();

    service.openBanner();
    expect(service.bannerOpen()).toBe(true);

    service.dismiss();

    expect(service.status()).toBe('accepted');
    expect(service.hasAccepted()).toBe(true);
    expect(service.bannerOpen()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe(persistedBefore);
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
  });

  it('preserves declined status and persisted storage when dismissing a reopened banner', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.decline();
    const persistedBefore = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(service.status()).toBe('declined');

    service.openBanner();
    service.dismiss();

    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe(persistedBefore);
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
  });

  it('persists the single binary terraco-consent storage format on accept and decline', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.accept();
    const acceptedPayload = JSON.parse(
      window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'null',
    ) as { choice: string; timestamp: string } | null;
    expect(acceptedPayload?.choice).toBe('accepted');
    expect(typeof acceptedPayload?.timestamp).toBe('string');

    service.decline();
    const declinedPayload = JSON.parse(
      window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'null',
    ) as { choice: string; timestamp: string } | null;
    expect(declinedPayload?.choice).toBe('declined');
    expect(typeof declinedPayload?.timestamp).toBe('string');
  });
});
