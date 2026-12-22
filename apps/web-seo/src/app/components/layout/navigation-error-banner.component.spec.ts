import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { NavigationErrorService } from '../../core/navigation-error.service';
import { NavigationErrorBannerComponent } from './navigation-error-banner.component';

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

describe('NavigationErrorBannerComponent', () => {
  let fixture: ComponentFixture<NavigationErrorBannerComponent>;
  let navErrorService: NavigationErrorService;
  let router: Router;
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(async () => {
    MockResizeObserver.instances = [];
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');

    TestBed.configureTestingModule({
      imports: [NavigationErrorBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    navErrorService = TestBed.inject(NavigationErrorService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavigationErrorBannerComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    document.documentElement.style.removeProperty('--terraco-bottom-banner-height');
    document.documentElement.style.removeProperty('--terraco-consent-banner-height');
    document.querySelectorAll('#main-content, .skip-link').forEach((el) => el.remove());
    vi.restoreAllMocks();
  });

  it('renders a dismissible alert banner with 44px buttons and retries via router for standard errors', async () => {
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    navErrorService.report('/bairros/estoril', new Error('Temporary failure'));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('section');
    expect(section?.getAttribute('role')).toBe('alert');
    expect(section?.getAttribute('aria-live')).toBe('polite');
    expect(host.textContent).toContain('Não foi possível abrir esta página');

    const buttons = Array.from(host.querySelectorAll('button'));
    const retryBtn = buttons.find((b) => b.textContent?.trim() === 'Tentar novamente');
    const dismissBtn = buttons.find((b) => b.textContent?.trim() === 'Fechar');
    const closeIconBtn = host.querySelector(
      'button[aria-label="Fechar aviso de erro de navegação"]',
    );

    expect(retryBtn?.className).toContain('min-h-[44px]');
    expect(dismissBtn?.className).toContain('min-h-[44px]');
    expect(closeIconBtn?.className).toContain('h-11');

    retryBtn?.click();
    await fixture.whenStable();

    expect(navErrorService.error()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/bairros/estoril');
  });

  it('reloads the page on retry when error is a chunk load failure', async () => {
    const reloadSpy = vi
      .spyOn(
        fixture.componentInstance as unknown as { reloadPage: (url: string) => void },
        'reloadPage',
      )
      .mockImplementation(() => undefined);

    navErrorService.report(
      '/lancamentos',
      new Error('Failed to fetch dynamically imported module'),
    );
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const retryBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Recarregar página',
    );
    expect(retryBtn).toBeDefined();

    retryBtn?.click();
    await fixture.whenStable();

    expect(navErrorService.error()).toBeNull();
    expect(reloadSpy).toHaveBeenCalledWith('/lancamentos');
  });

  it('dismisses the banner when clicking Fechar', async () => {
    navErrorService.report('/bairros', new Error('Offline'));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const dismissBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Fechar',
    );
    dismissBtn?.click();
    await fixture.whenStable();

    expect(navErrorService.error()).toBeNull();
    expect(host.querySelector('section')).toBeNull();
  });

  it('does not apply outline-none to the alert container and sets tabindex="-1"', async () => {
    navErrorService.report('/bairros', new Error('Offline'));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('section[role="alert"]');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('tabindex')).toBe('-1');
    expect(section?.className).not.toContain('outline-none');
  });

  it('publishes --terraco-bottom-banner-height while open and removes it on dismiss', async () => {
    navErrorService.report('/bairros', new Error('Offline'));
    await fixture.whenStable();

    expect(MockResizeObserver.instances).toHaveLength(1);
    const observer = MockResizeObserver.instances[0];
    observer.trigger([{ borderBoxSize: [{ blockSize: 164.4, inlineSize: 390 }] }]);

    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '165px',
    );
    expect(document.documentElement.style.getPropertyValue('--terraco-consent-banner-height')).toBe(
      '',
    );

    navErrorService.clear();
    await fixture.whenStable();

    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height')).toBe(
      '',
    );
  });

  it('restores focus to #main-content when dismissed via Fechar, close icon button, or Escape', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    document.body.appendChild(main);

    const actions: { label: string; trigger: () => void }[] = [
      {
        label: 'Fechar',
        trigger: () => {
          const btn = Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
          ).find((button) => button.textContent?.trim() === 'Fechar');
          btn?.focus();
          btn?.click();
        },
      },
      {
        label: 'close icon button',
        trigger: () => {
          const btn = (fixture.nativeElement as HTMLElement).querySelector(
            'button[aria-label="Fechar aviso de erro de navegação"]',
          ) as HTMLButtonElement | null;
          btn?.focus();
          btn?.click();
        },
      },
      {
        label: 'Escape',
        trigger: () => {
          const section = (fixture.nativeElement as HTMLElement).querySelector(
            'section[role="alert"]',
          ) as HTMLElement | null;
          section?.focus();
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        },
      },
    ];

    for (const action of actions) {
      navErrorService.report('/bairros', new Error('Offline'));
      await fixture.whenStable();

      action.trigger();
      await fixture.whenStable();

      expect(navErrorService.error()).toBeNull();
      expect(document.activeElement).toBe(main);
      main.blur();
    }
  });

  it('falls back to .skip-link when #main-content is absent on dismiss', async () => {
    const skipLink = document.createElement('a');
    skipLink.className = 'skip-link';
    skipLink.href = '#main-content';
    document.body.appendChild(skipLink);

    navErrorService.report('/bairros', new Error('Offline'));
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(skipLink);
  });

  it('does not hijack focus to #main-content on retry navigation', async () => {
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    const mainFocusSpy = vi.spyOn(main, 'focus');
    document.body.appendChild(main);

    navErrorService.report('/bairros/estoril', new Error('Temporary failure'));
    await fixture.whenStable();

    const retryBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.trim() === 'Tentar novamente');
    retryBtn?.click();
    await fixture.whenStable();

    expect(navErrorService.error()).toBeNull();
    expect(mainFocusSpy).not.toHaveBeenCalled();
  });
});
