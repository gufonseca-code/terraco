import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CONSENT_STORAGE_KEY, ConsentService } from './consent.service';

describe('ConsentService', () => {
  let service: ConsentService;

  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(ConsentService);
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  });

  it('dismisses a pending first-visit banner as declined for the session without persisting', () => {
    service.openBanner();
    expect(service.status()).toBe('pending');
    expect(service.bannerOpen()).toBe(true);

    service.dismiss();

    expect(service.status()).toBe('declined');
    expect(service.bannerOpen()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('preserves accepted status and persisted storage when dismissing a reopened banner', () => {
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
  });

  it('preserves declined status and persisted storage when dismissing a reopened banner', () => {
    service.decline();
    const persistedBefore = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(service.status()).toBe('declined');

    service.openBanner();
    service.dismiss();

    expect(service.status()).toBe('declined');
    expect(service.hasAccepted()).toBe(false);
    expect(service.bannerOpen()).toBe(false);
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe(persistedBefore);
  });

  it('persists the single binary terraco-consent storage format on accept and decline', () => {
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
