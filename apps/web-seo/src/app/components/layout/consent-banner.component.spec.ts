import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { CONSENT_STORAGE_KEY, ConsentService } from '../../core/consent.service';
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
  let router: Router;
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(async () => {
    MockResizeObserver.instances = [];
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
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
    fixture = TestBed.createComponent(ConsentBannerComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    document
      .querySelectorAll('#main-content, .skip-link, #trigger-btn')
      .forEach((el) => el.remove());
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
    expect(closeButton?.className).toContain('terraco-m3-icon-btn');
    expect(closeButton?.className).toContain('h-11');
    expect(closeButton?.className).toContain('w-11');
    expect(declineButton?.className).toContain('terraco-m3-tonal-btn');
    expect(declineButton?.className).toContain('min-h-[44px]');
    expect(declineButton?.className).toContain('border-control-border');
    expect(declineButton?.className).toContain('hover:border-control-border-hover');
    expect(declineButton?.className).not.toContain('border-border-strong');
    expect(acceptButton?.className).toContain('terraco-btn');
    expect(acceptButton?.className).toContain('min-h-[44px]');
    expect(acceptButton?.className).toContain('bg-ink');
    expect(acceptButton?.className).toContain('text-ink-inverse');
    expect(acceptButton?.className).not.toContain('bg-action');
    expect(host.querySelector('.bg-action')).toBeNull();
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

  it('does not apply outline-none to the focusable banner container', async () => {
    consentService.openBanner();
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('section[role="region"]');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('tabindex')).toBe('-1');
    expect(section?.className).not.toContain('outline-none');
  });

  it('observes container via ResizeObserver on open without getBoundingClientRect, publishes both root CSS variables, and deduplicates writes', async () => {
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');
    const getRectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');

    consentService.openBanner();
    await fixture.whenStable();

    expect(MockResizeObserver.instances).toHaveLength(1);
    const observer = MockResizeObserver.instances[0];
    expect(observer.observe).toHaveBeenCalledTimes(1);
    expect(getRectSpy).not.toHaveBeenCalled();
    expect(setPropertySpy).not.toHaveBeenCalled();

    observer.trigger([{ borderBoxSize: [{ blockSize: 132.2, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(2);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '133px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '133px',
    );
    expect(getRectSpy).not.toHaveBeenCalled();

    // Duplicate resize with the same rounded height should not write again
    observer.trigger([{ borderBoxSize: [{ blockSize: 132.8, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(2);

    // Changed height should write once per custom property
    observer.trigger([{ borderBoxSize: [{ blockSize: 148, inlineSize: 390 }] }]);
    expect(setPropertySpy).toHaveBeenCalledTimes(4);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '148px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '148px',
    );
  });

  it('disconnects observer and clears both root CSS variables when the banner closes', async () => {
    const removePropertySpy = vi.spyOn(document.documentElement.style, 'removeProperty');

    consentService.openBanner();
    await fixture.whenStable();

    const observer = MockResizeObserver.instances[0];
    observer.trigger([{ borderBoxSize: [{ blockSize: 120, inlineSize: 390 }] }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '120px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '120px',
    );

    consentService.closeBanner();
    await fixture.whenStable();

    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(removePropertySpy).toHaveBeenCalledWith('--terraco-bottom-banner-height');
    expect(removePropertySpy).toHaveBeenCalledWith('--terraco-consent-banner-height');
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );
  });

  it('falls back to contentRect.height when borderBoxSize is unavailable and getBoundingClientRect when ResizeObserver is unavailable', async () => {
    consentService.openBanner();
    await fixture.whenStable();

    const observer = MockResizeObserver.instances[0];
    observer.trigger([{ contentRect: { height: 114.3 } as DOMRectReadOnly }]);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '115px',
    );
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

    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '128px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '128px',
    );
  });

  it('restores focus to #main-content when dismissing an auto-opened banner via Aceitar, Recusar, close button, or Escape', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    document.body.appendChild(main);

    const actions: { label: string; trigger: () => void }[] = [
      {
        label: 'Aceitar',
        trigger: () => {
          const btn = Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
          ).find((button) => button.textContent?.includes('Aceitar'));
          btn?.focus();
          btn?.click();
        },
      },
      {
        label: 'Recusar',
        trigger: () => {
          const btn = Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
          ).find((button) => button.textContent?.includes('Recusar'));
          btn?.focus();
          btn?.click();
        },
      },
      {
        label: 'close button',
        trigger: () => {
          const btn = (fixture.nativeElement as HTMLElement).querySelector(
            'button[aria-label^="Fechar"]',
          ) as HTMLButtonElement | null;
          btn?.focus();
          btn?.click();
        },
      },
      {
        label: 'Escape',
        trigger: () => {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        },
      },
    ];

    for (const action of actions) {
      consentService.openBanner();
      await fixture.whenStable();

      action.trigger();
      await fixture.whenStable();

      expect(consentService.bannerOpen()).toBe(false);
      expect(document.activeElement).toBe(main);
      main.blur();
    }
  });

  it('falls back to .skip-link when #main-content is absent on dismiss', async () => {
    const skipLink = document.createElement('a');
    skipLink.className = 'skip-link';
    skipLink.href = '#main-content';
    document.body.appendChild(skipLink);

    consentService.openBanner();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(skipLink);
  });

  it('restores focus to the connected trigger button when reopened by user action', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    const triggerBtn = document.createElement('button');
    triggerBtn.id = 'trigger-btn';
    triggerBtn.textContent = 'Cookies';
    document.body.append(main, triggerBtn);

    consentService.openBanner(triggerBtn);
    await fixture.whenStable();

    const section = (fixture.nativeElement as HTMLElement).querySelector('section[role="region"]');
    expect(document.activeElement).toBe(section);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(triggerBtn);
  });

  it('does not override focus when clicking Política de Privacidade', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    const mainFocusSpy = vi.spyOn(main, 'focus');
    document.body.appendChild(main);

    consentService.openBanner();
    await fixture.whenStable();

    const privacyLink = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="/privacidade"]',
    ) as HTMLAnchorElement | null;
    privacyLink?.click();
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(mainFocusSpy).not.toHaveBeenCalled();
  });

  it('ignores document Escape while a modal dialog is open and does not persist consent', async () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);

    try {
      consentService.openBanner();
      await fixture.whenStable();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(consentService.bannerOpen()).toBe(true);
      expect(consentService.status()).toBe('pending');
      expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
    } finally {
      dialog.remove();
    }
  });

  it('ignores defaultPrevented Escape events and dismisses only once when Escape bubbles from the banner section', async () => {
    const dismissSpy = vi.spyOn(consentService, 'dismiss');

    consentService.openBanner();
    await fixture.whenStable();

    const preventedEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    preventedEvent.preventDefault();
    document.dispatchEvent(preventedEvent);
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(true);
    expect(dismissSpy).not.toHaveBeenCalled();

    const section = (fixture.nativeElement as HTMLElement).querySelector(
      'section[role="region"]',
    ) as HTMLElement | null;
    expect(section).not.toBeNull();

    section?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(consentService.bannerOpen()).toBe(false);
    expect(dismissSpy).toHaveBeenCalledTimes(1);
  });
});
