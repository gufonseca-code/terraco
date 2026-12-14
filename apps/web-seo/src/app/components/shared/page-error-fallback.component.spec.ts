import { PLATFORM_ID, RESPONSE_INIT, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { SeoService } from '../../core/seo.service';
import { NotFoundPageComponent } from '../../pages/not-found.page';
import { PageErrorFallbackComponent } from './page-error-fallback.component';

describe('PageErrorFallbackComponent', () => {
  it('renders recovery content and next-journey without page chrome, HTTP 404 mutation, or not-found meta updates', async () => {
    const seoSpy = { updateNotFoundMeta: vi.fn() };
    const responseInit: ResponseInit = { status: 200, statusText: 'OK' };

    TestBed.configureTestingModule({
      imports: [PageErrorFallbackComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: SeoService, useValue: seoSpy },
      ],
    });

    const fixture = TestBed.createComponent(PageErrorFallbackComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-navbar')).toBeNull();
    expect(host.querySelector('main')).toBeNull();
    expect(host.querySelector('app-footer')).toBeNull();
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('404');
    expect(host.querySelector('h2')?.textContent?.trim()).toBe('Esta página não foi encontrada.');
    expect(host.querySelector('a[href="/lancamentos"]')).not.toBeNull();
    expect(host.querySelector('app-next-journey')).not.toBeNull();
    expect(responseInit.status).toBe(200);
    expect(seoSpy.updateNotFoundMeta).not.toHaveBeenCalled();
  });

  it('NotFoundPageComponent delegates inner body to PageErrorFallbackComponent while preserving shell, HTTP 404, and SEO meta', async () => {
    const seoSpy = { updateNotFoundMeta: vi.fn() };
    const responseInit: ResponseInit = {};

    TestBed.configureTestingModule({
      imports: [NotFoundPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: RESPONSE_INIT, useValue: responseInit },
        { provide: SeoService, useValue: seoSpy },
      ],
    });

    const fixture = TestBed.createComponent(NotFoundPageComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-navbar').length).toBe(1);
    expect(host.querySelectorAll('main').length).toBe(1);
    expect(host.querySelectorAll('app-footer').length).toBe(1);
    expect(host.querySelector('main app-page-error-fallback')).not.toBeNull();
    expect(responseInit.status).toBe(404);
    expect(responseInit.statusText).toBe('Not Found');
    expect(seoSpy.updateNotFoundMeta).toHaveBeenCalledTimes(1);
  });
});
