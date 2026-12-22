import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { CONSENT_STORAGE_KEY, ConsentService } from '../../core/consent.service';
import {
  FavoritesService,
  STORAGE_KEY as FAVORITES_STORAGE_KEY,
} from '../../core/favorites.service';
import { ConsentBannerComponent } from './consent-banner.component';

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];

  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: ResizeObserverCallback) {
    MockResizeObserver.instances.push(this);
  }

  trigger(entries: Partial<ResizeObserverEntry>[]): void {
    this.callback(entries as ResizeObserverEntry[], this as unknown as ResizeObserver);
  }
}

@Component({ standalone: true, template: '' })
class DummyPrivacyRouteComponent {}

describe('ConsentBannerComponent', () => {
  let fixture: ComponentFixture<ConsentBannerComponent>;
  let consentService: ConsentService;
  let favoritesService: FavoritesService;
  let router: Router;
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(async () => {
    MockResizeObserver.instances = [];
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.localStorage.removeItem(FAVORITES_STORAGE_KEY);
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'privacidade', component: DummyPrivacyRouteComponent }]),
      ],
    });
    router = TestBed.inject(Router);
    consentService = TestBed.inject(ConsentService);
    favoritesService = TestBed.inject(FavoritesService);
    fixture = TestBed.createComponent(ConsentBannerComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.localStorage.removeItem(FAVORITES_STORAGE_KEY);
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    vi.restoreAllMocks();
  });

  it('renders first-visit copy and 44px touch targets when status is pending', async () => {
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector('#consent-banner-title');
    const description = host.querySelector('#consent-banner-description');
    const closeButton = host.querySelector('button[aria-label="Fechar aviso de cookies"]');
    const buttons = Array.from(host.querySelectorAll('button'));
    const declineButton = buttons.find((button) => button.textContent?.trim() === 'Recusar');
    const acceptButton = buttons.find((button) => button.textContent?.trim() === 'Aceitar');

    expect(heading?.textContent?.trim()).toBe('Seus dados, sua escolha');
    expect(description?.textContent).toContain('Nada é carregado antes da sua escolha.');
    expect(closeButton?.className).toContain('h-11');
    expect(closeButton?.className).toContain('w-11');
    expect(declineButton?.className).toContain('min-h-[44px]');
    expect(acceptButton?.className).toContain('min-h-[44px]');
    expect(declineButton?.className).toContain('border-control-border');
    expect(declineButton?.className).toContain('hover:border-control-border-hover');
    expect(declineButton?.className).not.toContain('border-border-strong');
    expect(acceptButton?.className).toContain('border-brand');
    expect(acceptButton?.className).toContain('hover:border-brand-hover');
    expect(acceptButton?.className).toContain('bg-success-bg');
    expect(acceptButton?.className).not.toContain('border-brand/30');
    expect(declineButton?.getAttribute('aria-pressed')).toBeNull();
    expect(acceptButton?.getAttribute('aria-pressed')).toBeNull();
  });

  it('renders reopened accepted state copy, active badge, and aria-pressed on Aceitar', async () => {
    consentService.accept();
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector('#consent-banner-title');
    const description = host.querySelector('#consent-banner-description');
    const closeButton = host.querySelector('button[aria-label="Fechar preferências de cookies"]');
    const buttons = Array.from(host.querySelectorAll('button'));
    const declineButton = buttons.find((button) => button.textContent?.includes('Recusar'));
    const acceptButton = buttons.find((button) => button.textContent?.includes('Aceitar'));

    expect(heading?.textContent?.trim()).toBe('Preferências de cookies');
    expect(host.textContent).toContain('Cookies de medição ativos');
    expect(description?.textContent).not.toContain('Nada é carregado antes da sua escolha.');
    expect(description?.textContent).toContain('efeito imediato');
    expect(closeButton?.className).toContain('h-11');
    expect(closeButton?.className).toContain('w-11');
    expect(acceptButton?.getAttribute('aria-pressed')).toBe('true');
    expect(declineButton?.getAttribute('aria-pressed')).toBe('false');
  });

  it('renders reopened declined state copy, essential badge, and aria-pressed on Recusar', async () => {
    consentService.decline();
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector('#consent-banner-title');
    const description = host.querySelector('#consent-banner-description');
    const buttons = Array.from(host.querySelectorAll('button'));
    const declineButton = buttons.find((button) => button.textContent?.includes('Recusar'));
    const acceptButton = buttons.find((button) => button.textContent?.includes('Aceitar'));

    expect(heading?.textContent?.trim()).toBe('Preferências de cookies');
    expect(host.textContent).toContain('Apenas cookies essenciais');
    expect(description?.textContent).not.toContain('Nada é carregado antes da sua escolha.');
    expect(description?.textContent).toContain('efeito imediato');
    expect(declineButton?.getAttribute('aria-pressed')).toBe('true');
    expect(acceptButton?.getAttribute('aria-pressed')).toBe('false');
  });

  it('preserves accepted status when closing a reopened banner with the close button or Escape', async () => {
    consentService.accept();
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const closeButton = host.querySelector(
      'button[aria-label="Fechar preferências de cookies"]',
    ) as HTMLButtonElement | null;
    closeButton?.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(consentService.status()).toBe('accepted');

    consentService.openBanner();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(consentService.status()).toBe('accepted');
  });

  it('closes the banner without changing status when clicking Política de Privacidade', async () => {
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const privacyLink = host.querySelector('a[href="/privacidade"]') as HTMLAnchorElement | null;
    expect(privacyLink).not.toBeNull();

    privacyLink?.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(consentService.status()).toBe('pending');
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('still opens the banner on /privacidade when triggered explicitly via openBanner()', async () => {
    await router.navigateByUrl('/privacidade');
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);

    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(consentService.bannerOpen()).toBe(true);
    expect(host.querySelector('#consent-banner-title')?.textContent?.trim()).toBe(
      'Seus dados, sua escolha',
    );
  });

  it('skips layout reads and root CSS variable writes on cold visits without saved launches', async () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');
    const removePropertySpy = vi.spyOn(document.documentElement.style, 'removeProperty');
    const getRectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');

    consentService.openBanner();
    await fixture.whenStable();

    expect(MockResizeObserver.instances).toHaveLength(0);
    expect(getRectSpy).not.toHaveBeenCalled();
    expect(setPropertySpy).not.toHaveBeenCalled();
    expect(removePropertySpy).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );
  });

  it('observes container via ResizeObserver without getBoundingClientRect when saving a launch while open, and deduplicates writes', async () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');
    const getRectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');

    consentService.openBanner();
    await fixture.whenStable();
    expect(MockResizeObserver.instances).toHaveLength(0);

    favoritesService.toggle('lancamento-teste');
    await fixture.whenStable();

    expect(MockResizeObserver.instances).toHaveLength(1);
    const observer = MockResizeObserver.instances[0];
    expect(observer.observe).toHaveBeenCalledTimes(1);
    expect(getRectSpy).not.toHaveBeenCalled();
    expect(setPropertySpy).not.toHaveBeenCalled();

    observer.trigger([{ borderBoxSize: [{ blockSize: 132.2, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(1);
    expect(setPropertySpy).toHaveBeenLastCalledWith('--terraco-consent-banner-height', '133px');
    expect(getRectSpy).not.toHaveBeenCalled();

    // Duplicate resize with the same rounded height should not write again
    observer.trigger([{ borderBoxSize: [{ blockSize: 132.8, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(1);

    // Changed height should write once
    observer.trigger([{ borderBoxSize: [{ blockSize: 148, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(2);
    expect(setPropertySpy).toHaveBeenLastCalledWith('--terraco-consent-banner-height', '148px');
  });

  it('keeps height variable active during undo-clear window and removes it once undo clears', async () => {
    const removePropertySpy = vi.spyOn(document.documentElement.style, 'removeProperty');

    favoritesService.toggle('lancamento-1');
    consentService.openBanner();
    await fixture.whenStable();

    expect(MockResizeObserver.instances).toHaveLength(1);
    const observer = MockResizeObserver.instances[0];
    observer.trigger([{ borderBoxSize: [{ blockSize: 120, inlineSize: 390 }] }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '120px',
    );

    favoritesService.clearAll();
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([]);
    expect(favoritesService.canUndoClear()).toBe(true);
    expect(removePropertySpy).not.toHaveBeenCalled();
    expect(observer.disconnect).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '120px',
    );

    favoritesService.clearUndoSnapshot();
    await fixture.whenStable();

    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(removePropertySpy).toHaveBeenCalledTimes(1);
    expect(removePropertySpy).toHaveBeenCalledWith('--terraco-consent-banner-height');
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );

    // Closing the banner after already clearing should not call removeProperty again
    consentService.closeBanner();
    await fixture.whenStable();
    expect(removePropertySpy).toHaveBeenCalledTimes(1);
  });

  it('falls back to contentRect.height when borderBoxSize is unavailable and getBoundingClientRect when ResizeObserver is unavailable', async () => {
    favoritesService.toggle('lancamento-fallback');
    consentService.openBanner();
    await fixture.whenStable();

    const observer = MockResizeObserver.instances[0];
    observer.trigger([{ contentRect: { height: 114.3 } as DOMRectReadOnly }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '115px',
    );

    // Now test ResizeObserver unavailable fallback
    consentService.closeBanner();
    await fixture.whenStable();

    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 127.1,
    } as DOMRect);

    consentService.openBanner();
    await fixture.whenStable();

    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '128px',
    );
  });
});
