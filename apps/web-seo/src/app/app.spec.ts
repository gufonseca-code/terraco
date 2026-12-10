import { provideZonelessChangeDetection } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppComponent } from './app';
import { CONSENT_STORAGE_KEY, ConsentService } from './core/consent.service';
import { LiveAnnouncerService } from './core/live-announcer.service';

describe('AppComponent', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    });
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  });

  it('renders a persistent sr-only role="status" live region on initial load', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="live-announcer-status"]',
    ) as HTMLElement | null;

    expect(statusRegion).not.toBeNull();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.classList.contains('sr-only')).toBe(true);
    expect(statusRegion?.textContent?.trim()).toBe('');
  });

  it('reflects LiveAnnouncerService announcements in the persistent root status region', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    await fixture.whenStable();

    liveAnnouncer.announce('Prime View salvo nos favoritos. 1 lançamento salvo.');
    await fixture.whenStable();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="live-announcer-status"]',
    ) as HTMLElement | null;

    expect(statusRegion?.textContent?.trim()).toBe(
      'Prime View salvo nos favoritos. 1 lançamento salvo.',
    );
  });

  it('keeps ConsentBannerComponent unloaded when consent is already stored in localStorage', async () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: 'accepted', timestamp: '2026-12-09T00:00:00.000Z' }),
    );

    const fixture = TestBed.createComponent(AppComponent);
    const consentService = TestBed.inject(ConsentService);
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-consent-banner')).toBeNull();
  });

  it('loads and renders ConsentBannerComponent when bannerOpen() becomes true', async () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: 'accepted', timestamp: '2026-12-09T00:00:00.000Z' }),
    );

    const fixture = TestBed.createComponent(AppComponent);
    const consentService = TestBed.inject(ConsentService);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('app-consent-banner')).toBeNull();

    consentService.openBanner();
    await fixture.whenStable();

    const bannerHost = fixture.nativeElement.querySelector('app-consent-banner');
    const bannerTitle = fixture.nativeElement.querySelector(
      '#consent-banner-title',
    ) as HTMLElement | null;

    expect(bannerHost).not.toBeNull();
    expect(bannerTitle?.textContent?.trim()).toBe('Seus dados, sua escolha');
  });
});
