import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { NavigationErrorService } from '../../core/navigation-error.service';
import { NavigationErrorBannerComponent } from './navigation-error-banner.component';

describe('NavigationErrorBannerComponent', () => {
  let fixture: ComponentFixture<NavigationErrorBannerComponent>;
  let navErrorService: NavigationErrorService;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NavigationErrorBannerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    navErrorService = TestBed.inject(NavigationErrorService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavigationErrorBannerComponent);
    await fixture.whenStable();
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
});
