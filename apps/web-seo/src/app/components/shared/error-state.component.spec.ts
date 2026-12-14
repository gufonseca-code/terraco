import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { SeoService } from '../../core/seo.service';
import { ErrorStateComponent } from './error-state.component';

describe('ErrorStateComponent', () => {
  let seoSpy: { updateNotFoundMeta: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    seoSpy = { updateNotFoundMeta: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ErrorStateComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: SeoService, useValue: seoSpy },
      ],
    });
  });

  it('renders inline without page chrome, uses role="alert" and aria-live="polite", and meets 44px touch targets', async () => {
    const fixture = TestBed.createComponent(ErrorStateComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('section');
    const retryButton = host.querySelector('button');
    const links = Array.from(host.querySelectorAll('a'));

    expect(host.querySelector('app-navbar')).toBeNull();
    expect(host.querySelector('app-footer')).toBeNull();
    expect(host.querySelector('main')).toBeNull();
    expect(section?.getAttribute('role')).toBe('alert');
    expect(section?.getAttribute('aria-live')).toBe('polite');
    expect(retryButton?.textContent?.trim()).toBe('Tentar novamente');
    expect(retryButton?.className).toContain('min-h-[44px]');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/lancamentos', '/bairros']);
    expect(links.every((a) => a.className.includes('min-h-[44px]'))).toBe(true);
    expect(seoSpy.updateNotFoundMeta).not.toHaveBeenCalled();
  });

  it('emits retry when clicking the retry button and supports custom copy and links', async () => {
    const fixture = TestBed.createComponent(ErrorStateComponent);
    fixture.componentRef.setInput('title', 'Não foi possível carregar os bairros');
    fixture.componentRef.setInput('secondaryLinks', [
      { label: 'Ver lançamentos', route: '/lancamentos' },
    ]);

    const retryHandler = vi.fn();
    fixture.componentInstance.retry.subscribe(retryHandler);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h2')?.textContent?.trim()).toBe(
      'Não foi possível carregar os bairros',
    );
    expect(host.querySelectorAll('a').length).toBe(1);

    const retryButton = host.querySelector('button');
    retryButton?.click();
    expect(retryHandler).toHaveBeenCalledTimes(1);
  });
});
