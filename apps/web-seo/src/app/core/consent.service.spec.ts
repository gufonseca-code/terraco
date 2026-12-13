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

  it('persists dismissal in sessionStorage without writing to localStorage', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.dismiss();

    expect(service.bannerOpen()).toBe(false);
    expect(service.status()).toBe('declined');
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBe('1');
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('clears sessionStorage dismissal when consent is explicitly accepted or declined', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.dismiss();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBe('1');

    service.accept();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"accepted"');

    service.dismiss();
    service.decline();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"declined"');
  });
});
