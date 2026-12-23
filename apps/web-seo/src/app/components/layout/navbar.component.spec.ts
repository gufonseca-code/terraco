import { DOCUMENT } from '@angular/common';
import { Component, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { vi } from 'vitest';
import { NavbarComponent } from './navbar.component';

@Component({
  selector: 'app-test-page',
  imports: [NavbarComponent],
  template: `
    <app-navbar />
    <main id="main-content" tabindex="-1"><h1>Conteúdo principal</h1></main>
  `,
})
class TestPageComponent {}

@Component({
  selector: 'app-test-fallback-page',
  imports: [NavbarComponent],
  template: `
    <app-navbar />
    <main><h1>Conteúdo fallback</h1></main>
  `,
})
class TestFallbackPageComponent {}

@Component({
  selector: 'app-test-host',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
class TestHostComponent {}

describe('NavbarComponent skip link', () => {
  let originalMatchMedia: typeof window.matchMedia | undefined;
  let reducedMotionMatches = false;

  beforeEach(() => {
    reducedMotionMatches = false;
    originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotionMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('binds a route-aware href with #main-content and preserves query parameters across routes', async () => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: '', component: TestPageComponent },
          { path: 'lancamentos', component: TestPageComponent },
          { path: 'lancamentos/:slug', component: TestPageComponent },
          { path: 'bairros', component: TestPageComponent },
          { path: 'bairros/:slug', component: TestPageComponent },
          { path: 'privacidade', component: TestPageComponent },
          { path: 'termos', component: TestPageComponent },
          { path: '**', component: TestPageComponent },
        ]),
      ],
    });

    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(TestHostComponent);

    const cases: readonly { url: string; expectedHref: string }[] = [
      { url: '/', expectedHref: '/#main-content' },
      { url: '/lancamentos', expectedHref: '/lancamentos#main-content' },
      {
        url: '/lancamentos?bairro=estoril',
        expectedHref: '/lancamentos?bairro=estoril#main-content',
      },
      { url: '/lancamentos/prime-view', expectedHref: '/lancamentos/prime-view#main-content' },
      { url: '/bairros', expectedHref: '/bairros#main-content' },
      { url: '/bairros/estoril', expectedHref: '/bairros/estoril#main-content' },
      { url: '/privacidade', expectedHref: '/privacidade#main-content' },
      { url: '/termos', expectedHref: '/termos#main-content' },
      { url: '/pagina-inexistente', expectedHref: '/pagina-inexistente#main-content' },
    ];

    for (const { url, expectedHref } of cases) {
      await router.navigateByUrl(url);
      await fixture.whenStable();

      const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement;
      expect(skipLink).not.toBeNull();
      expect(skipLink.getAttribute('href')).toBe(expectedHref);
    }
  });

  it('transfers focus to #main-content, scrolls into view, and supports repeated activation', async () => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'bairros', component: TestPageComponent }]),
      ],
    });

    const router = TestBed.inject(Router);
    const doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(TestHostComponent);
    await router.navigateByUrl('/bairros');
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement;
    const main = fixture.nativeElement.querySelector('main#main-content') as HTMLElement;
    const scrollSpy = vi.fn();
    main.scrollIntoView = scrollSpy;
    const focusSpy = vi.spyOn(main, 'focus');

    const firstEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    skipLink.dispatchEvent(firstEvent);
    await fixture.whenStable();

    expect(firstEvent.defaultPrevented).toBe(true);
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(main);
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });

    // Move focus back to skip link while #main-content is already active and click again
    skipLink.focus();
    expect(doc.activeElement).toBe(skipLink);

    const secondEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    skipLink.dispatchEvent(secondEvent);
    await fixture.whenStable();

    expect(secondEvent.defaultPrevented).toBe(true);
    expect(doc.activeElement).toBe(main);
    expect(scrollSpy).toHaveBeenCalledTimes(2);
  });

  it('falls back to <main> and uses instant scroll when prefers-reduced-motion is active', async () => {
    reducedMotionMatches = true;

    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'fallback', component: TestFallbackPageComponent }]),
      ],
    });

    const router = TestBed.inject(Router);
    const doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(TestHostComponent);
    await router.navigateByUrl('/fallback');
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement;
    const main = fixture.nativeElement.querySelector('main') as HTMLElement;
    const scrollSpy = vi.fn();
    main.scrollIntoView = scrollSpy;

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    skipLink.dispatchEvent(clickEvent);

    expect(clickEvent.defaultPrevented).toBe(true);
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(doc.activeElement).toBe(main);
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
  });

  it('renders route-aware href on server without invoking browser focus APIs', async () => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        provideRouter([{ path: 'privacidade', component: TestPageComponent }]),
      ],
    });

    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(TestHostComponent);
    await router.navigateByUrl('/privacidade');
    await fixture.whenStable();

    const skipLink = fixture.nativeElement.querySelector('a.skip-link') as HTMLAnchorElement;
    const main = fixture.nativeElement.querySelector('main#main-content') as HTMLElement;
    const focusSpy = vi.spyOn(main, 'focus');

    expect(skipLink.getAttribute('href')).toBe('/privacidade#main-content');
    skipLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('applies sticky-header z-40 stacking class on the <app-navbar> host', async () => {
    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });

    const fixture = TestBed.createComponent(NavbarComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.classList.contains('sticky')).toBe(true);
    expect(host.classList.contains('top-0')).toBe(true);
    expect(host.classList.contains('z-40')).toBe(true);
    expect(host.classList.contains('z-30')).toBe(false);
  });
});
