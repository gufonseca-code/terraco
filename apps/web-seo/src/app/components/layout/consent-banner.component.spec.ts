import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CONSENT_STORAGE_KEY, ConsentService } from '../../core/consent.service';
import { ConsentBannerComponent } from './consent-banner.component';

@Component({ standalone: true, template: '' })
class DummyPrivacyRouteComponent {}

describe('ConsentBannerComponent', () => {
  let fixture: ComponentFixture<ConsentBannerComponent>;
  let consentService: ConsentService;
  let router: Router;

  beforeEach(async () => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'privacidade', component: DummyPrivacyRouteComponent }]),
      ],
    });
    router = TestBed.inject(Router);
    consentService = TestBed.inject(ConsentService);
    fixture = TestBed.createComponent(ConsentBannerComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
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
});
