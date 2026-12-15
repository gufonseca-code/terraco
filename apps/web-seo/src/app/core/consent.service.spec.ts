import { Component, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import {
  CONSENT_DISMISSED_SESSION_KEY,
  CONSENT_STORAGE_KEY,
  ConsentService,
} from './consent.service';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

describe('ConsentService', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.sessionStorage.removeItem(CONSENT_DISMISSED_SESSION_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('persists declined to localStorage and clears legacy sessionStorage when dismissing a pending banner', () => {
    window.sessionStorage.setItem(CONSENT_DISMISSED_SESSION_KEY, '1');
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
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    const persisted = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'null') as {
      choice: string;
      timestamp: string;
    } | null;
    expect(persisted?.choice).toBe('declined');
    expect(typeof persisted?.timestamp).toBe('string');
  });

  it('updates in-memory status to declined and closes banner even when localStorage.setItem throws', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const service = TestBed.inject(ConsentService);
    service.openBanner();

    expect(() => service.dismiss()).not.toThrow();
    expect(service.status()).toBe('declined');
    expect(service.bannerOpen()).toBe(false);
  });

  it('clears legacy sessionStorage dismissal when consent is explicitly accepted', () => {
    window.sessionStorage.setItem(CONSENT_DISMISSED_SESSION_KEY, '1');
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    service.accept();
    expect(window.sessionStorage.getItem(CONSENT_DISMISSED_SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toContain('"accepted"');
  });

  it('clears legacy sessionStorage dismissal when consent is explicitly declined', () => {
    window.sessionStorage.setItem(CONSENT_DISMISSED_SESSION_KEY, '1');
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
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

  it('closes the banner via closeBanner without mutating status, storage, or preserving trigger focus', () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    const service = TestBed.inject(ConsentService);
    const trigger = document.createElement('button');
    service.openBanner(trigger);

    service.closeBanner();

    expect(service.bannerOpen()).toBe(false);
    expect(service.status()).toBe('pending');
    expect(service.consumeTriggerElement()).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('suppresses auto-open on /privacidade with query or fragment and reopens on non-privacy routes while pending', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'privacidade', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
        ]),
      ],
    });

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/privacidade?utm_source=x#secao');

    const service = TestBed.inject(ConsentService);
    TestBed.tick();

    expect(service.status()).toBe('pending');
    expect(service.bannerOpen()).toBe(false);

    await router.navigateByUrl('/lancamentos');
    expect(service.status()).toBe('pending');
    expect(service.bannerOpen()).toBe(true);
    expect(service.bannerOpenSource()).toBe('auto');

    await router.navigateByUrl('/privacidade');
    expect(service.status()).toBe('pending');
    expect(service.bannerOpen()).toBe(false);
  });

  it('does not reopen the banner on non-privacy routes after first-visit dismissal', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'privacidade', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
        ]),
      ],
    });

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');

    const service = TestBed.inject(ConsentService);
    TestBed.tick();
    expect(service.bannerOpen()).toBe(true);

    service.dismiss();
    expect(service.status()).toBe('declined');
    expect(service.bannerOpen()).toBe(false);

    await router.navigateByUrl('/privacidade');
    await router.navigateByUrl('/lancamentos');
    expect(service.status()).toBe('declined');
    expect(service.bannerOpen()).toBe(false);
  });
});
