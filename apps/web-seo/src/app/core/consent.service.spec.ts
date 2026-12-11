import { ApplicationRef, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, ConsentService } from './consent.service';

describe('ConsentService', () => {
  let service: ConsentService;
  let appRef: ApplicationRef;

  function setup(platformId: 'browser' | 'server' = 'browser'): void {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: platformId }],
    });
    service = TestBed.inject(ConsentService);
    appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
  }

  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  });

  it('persists declined status in localStorage when dismissing on a first visit so reload stays closed', () => {
    setup();

    expect(service.status()).toBe('pending');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(true);

    service.dismiss();

    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
    expect(service.bannerOpenedByUser()).toBe(false);

    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!)).toMatchObject({ choice: 'declined' });

    // Simulate reload with a fresh service instance
    TestBed.resetTestingModule();
    setup();

    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
  });

  it('keeps status accepted and preserves localStorage when reopening and dismissing after acceptance', () => {
    setup();

    service.accept();
    const storedAfterAccept = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(storedAfterAccept).not.toBeNull();
    expect(service.status()).toBe('accepted');
    expect(service.hasAccepted()).toBe(true);

    service.openBanner();
    expect(service.bannerOpen()).toBe(true);
    expect(service.bannerOpenedByUser()).toBe(true);

    service.dismiss();

    expect(service.status()).toBe('accepted');
    expect(service.hasAccepted()).toBe(true);
    expect(service.bannerOpen()).toBe(false);
    expect(service.bannerOpenedByUser()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe(storedAfterAccept);
  });

  it('keeps status declined and preserves localStorage when reopening and dismissing after refusal', () => {
    setup();

    service.decline();
    const storedAfterDecline = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(storedAfterDecline).not.toBeNull();
    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);

    service.openBanner();
    expect(service.bannerOpen()).toBe(true);
    expect(service.bannerOpenedByUser()).toBe(true);

    service.dismiss();

    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
    expect(service.bannerOpenedByUser()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe(storedAfterDecline);
  });

  it('preserves in-memory status on dismiss even when localStorage writes fail in private mode', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
    });

    setup();

    service.accept();
    expect(service.status()).toBe('accepted');
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();

    service.openBanner();
    service.dismiss();

    expect(service.status()).toBe('accepted');
    expect(service.hasAccepted()).toBe(true);
    expect(service.bannerOpen()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('syncs stored consent on initialization and across storage events', () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: 'accepted', timestamp: '2026-12-10T00:00:00.000Z' }),
    );

    setup();

    expect(service.status()).toBe('accepted');
    expect(service.bannerOpen()).toBe(false);

    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: 'declined', timestamp: '2026-12-10T00:01:00.000Z' }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: CONSENT_STORAGE_KEY }));

    expect(service.status()).toBe('declined');
    expect(service.bannerOpen()).toBe(false);
  });

  it('exposes localized Portuguese statusLabel for pending, accepted, and declined states', () => {
    setup();

    expect(service.statusLabel()).toBe('Não definido');

    service.accept();
    expect(service.statusLabel()).toBe('Aceito');

    service.decline();
    expect(service.statusLabel()).toBe('Recusado');
  });

  it('stays neutral and closed on the server platform', () => {
    setup('server');

    expect(service.status()).toBe('pending');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
  });
});
