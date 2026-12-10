import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConsentService } from '../../core/consent.service';
import { ConsentBannerComponent } from './consent-banner.component';

describe('ConsentBannerComponent focus lifecycle', () => {
  let fixture: ComponentFixture<ConsentBannerComponent>;
  let consentService: ConsentService;
  let hostEl: HTMLElement;
  let mainEl: HTMLElement;
  let footerCookiesBtn: HTMLButtonElement;

  beforeEach(async () => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ConsentBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    consentService = TestBed.inject(ConsentService);

    mainEl = document.createElement('main');
    mainEl.setAttribute('tabindex', '-1');
    footerCookiesBtn = document.createElement('button');
    footerCookiesBtn.textContent = 'Cookies';
    document.body.append(mainEl, footerCookiesBtn);

    fixture = TestBed.createComponent(ConsentBannerComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
    mainEl.remove();
    footerCookiesBtn.remove();
    window.localStorage.clear();
  });

  it('restores focus to main landmark when dismissed after initial auto-open', async () => {
    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]');
    expect(banner).not.toBeNull();
    expect(document.activeElement).toBe(banner);

    const dismissButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar aviso de cookies"]',
    )!;
    dismissButton.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(mainEl);
  });

  it('restores focus to opener button (footer Cookies) on Accept, Decline, and Escape', async () => {
    // First dismiss initial banner
    consentService.dismiss();
    await fixture.whenStable();

    // Open from footer Cookies button and Accept
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const banner = hostEl.querySelector<HTMLElement>('section[role="region"]')!;
    expect(document.activeElement).toBe(banner);

    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;
    acceptBtn.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(footerCookiesBtn);

    // Reopen from footer Cookies button and Decline
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    const declineBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Recusar',
    )!;
    declineBtn.click();
    await fixture.whenStable();

    expect(document.activeElement).toBe(footerCookiesBtn);

    // Reopen from footer Cookies button and press Escape
    footerCookiesBtn.focus();
    consentService.openBanner();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(document.activeElement).toBe(footerCookiesBtn);
  });

  it('styles Aceitar in dark graphite and applies safe-area-inset-bottom clearance', () => {
    const wrapper = hostEl.querySelector<HTMLElement>('.fixed.inset-x-0.bottom-0');
    expect(wrapper?.className).toContain('env(safe-area-inset-bottom');

    const acceptBtn = Array.from(hostEl.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'Aceitar',
    )!;
    expect(acceptBtn.classList.contains('bg-ink')).toBe(true);
    expect(acceptBtn.classList.contains('text-ink-inverse')).toBe(true);
    expect(acceptBtn.classList.contains('bg-action')).toBe(false);
  });
});
