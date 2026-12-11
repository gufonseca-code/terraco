import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import {
  Event,
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  provideRouter,
} from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app';
import { CONSENT_STORAGE_KEY, ConsentService } from './core/consent.service';
import { FavoritesService, STORAGE_KEY } from './core/favorites.service';
import { LANCAMENTOS } from './core/lancamentos.data';
import { LancamentosService } from './core/lancamentos.service';
import { LiveAnnouncerService } from './core/live-announcer.service';
import { ToastService } from './core/toast.service';

@Component({ template: '' })
class DummyRouteComponent {}

describe('AppComponent', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'lancamentos', component: DummyRouteComponent }]),
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    });
  });

  afterEach(() => {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    vi.useRealTimers();
    vi.restoreAllMocks();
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

  it('renders the root snackbar when ToastService emits a notification', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const toastService = TestBed.inject(ToastService);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="snackbar"]')).toBeNull();

    toastService.success('Link copiado');
    await fixture.whenStable();

    const snackbar = fixture.nativeElement.querySelector(
      '[data-testid="snackbar"]',
    ) as HTMLElement | null;
    expect(snackbar).not.toBeNull();
    expect(snackbar?.textContent?.trim()).toBe('Link copiado');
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

  it('hydrates valid ?comparar= slugs into favorites, filters unknown slugs, and merges with existing saves', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'lancamentos', component: DummyRouteComponent }]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadBySlug: vi.fn((slug: string) =>
              Promise.resolve(LANCAMENTOS.find((item) => item.slug === slug)),
            ),
            loadBySlugs: vi.fn((slugs: readonly string[]) =>
              Promise.resolve(LANCAMENTOS.filter((item) => slugs.includes(item.slug))),
            ),
          },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });

    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);
    const favoritesService = TestBed.inject(FavoritesService);

    favoritesService.toggle('upside-square');
    await router.navigateByUrl('/lancamentos?comparar=prime-view,unknown-slug,horizon');
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual(['upside-square', 'prime-view', 'horizon']);
    expect(favoritesService.pendingComparisonOpen()).toBe(true);
    expect(fixture.componentInstance.hasFavorites()).toBe(true);
  });

  it('does not auto-mutate favorites or open the tray modal when navigating directly to /comparar?comparar=', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'comparar', component: DummyRouteComponent }]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadBySlug: vi.fn((slug: string) =>
              Promise.resolve(LANCAMENTOS.find((item) => item.slug === slug)),
            ),
            loadBySlugs: vi.fn((slugs: readonly string[]) =>
              Promise.resolve(LANCAMENTOS.filter((item) => slugs.includes(item.slug))),
            ),
          },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    });

    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);
    const favoritesService = TestBed.inject(FavoritesService);

    await router.navigateByUrl('/comparar?comparar=prime-view,horizon');
    await fixture.whenStable();

    expect(favoritesService.favorites()).toEqual([]);
    expect(favoritesService.pendingComparisonOpen()).toBe(false);
  });

  it('keeps hasFavorites false when localStorage contains only removed slugs', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(['removed-slug']));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: 'lancamentos', component: DummyRouteComponent }]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS),
            getBySlug: (slug: string) => LANCAMENTOS.find((item) => item.slug === slug),
            loadBySlug: vi.fn((slug: string) =>
              Promise.resolve(LANCAMENTOS.find((item) => item.slug === slug)),
            ),
            loadBySlugs: vi.fn((slugs: readonly string[]) =>
              Promise.resolve(LANCAMENTOS.filter((item) => slugs.includes(item.slug))),
            ),
            loadLancamentos: vi.fn(() => Promise.resolve(LANCAMENTOS)),
          },
        },
      ],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    });

    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();

    expect(fixture.componentInstance.hasFavorites()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-favorites-tray')).toBeNull();
  });

  describe('navigation progress bar', () => {
    const setupRouterEvents = (initialNavigated = false) => {
      const events$ = new Subject<Event>();
      const router = TestBed.inject(Router);
      Object.defineProperty(router, 'events', {
        value: events$.asObservable(),
        configurable: true,
      });
      Object.defineProperty(router, 'navigated', {
        value: initialNavigated,
        configurable: true,
      });
      const fixture = TestBed.createComponent(AppComponent);
      fixture.detectChanges();
      return { fixture, events$ };
    };

    it('never sets isNavigating or renders [role="progressbar"] during initial navigation even after 120ms', () => {
      vi.useFakeTimers();
      const { fixture, events$ } = setupRouterEvents(false);

      events$.next(new NavigationStart(1, '/'));
      vi.advanceTimersByTime(500);
      fixture.detectChanges();

      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();

      events$.next(new NavigationEnd(1, '/', '/'));
      fixture.detectChanges();

      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();
    });

    it('renders [role="progressbar"] on slow subsequent navigations and clears it on terminal events', () => {
      vi.useFakeTimers();
      const { fixture, events$ } = setupRouterEvents(false);

      // Complete initial navigation first.
      events$.next(new NavigationStart(1, '/'));
      events$.next(new NavigationEnd(1, '/', '/'));

      // Slow navigation ending in NavigationEnd.
      events$.next(new NavigationStart(2, '/lancamentos'));
      vi.advanceTimersByTime(119);
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();

      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(true);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();

      events$.next(new NavigationEnd(2, '/lancamentos', '/lancamentos'));
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();

      // Slow navigation ending in NavigationCancel.
      events$.next(new NavigationStart(3, '/bairros'));
      vi.advanceTimersByTime(120);
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(true);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();

      events$.next(new NavigationCancel(3, '/bairros', 'cancelled'));
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();

      // Slow navigation ending in NavigationError.
      events$.next(new NavigationStart(4, '/erro'));
      vi.advanceTimersByTime(120);
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(true);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();

      events$.next(new NavigationError(4, '/erro', new Error('boom')));
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();
    });

    it('keeps [role="progressbar"] hidden for subsequent navigations completing under 120ms', () => {
      vi.useFakeTimers();
      const { fixture, events$ } = setupRouterEvents(false);

      events$.next(new NavigationStart(1, '/'));
      events$.next(new NavigationEnd(1, '/', '/'));

      events$.next(new NavigationStart(2, '/lancamentos'));
      vi.advanceTimersByTime(80);
      events$.next(new NavigationEnd(2, '/lancamentos', '/lancamentos'));
      vi.advanceTimersByTime(200);
      fixture.detectChanges();

      expect(fixture.componentInstance.isNavigating()).toBe(false);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();
    });

    it('enables the progress bar after an initial NavigationCancel or NavigationError', () => {
      vi.useFakeTimers();
      const { fixture, events$ } = setupRouterEvents(false);

      events$.next(new NavigationStart(1, '/'));
      vi.advanceTimersByTime(200);
      expect(fixture.componentInstance.isNavigating()).toBe(false);
      events$.next(new NavigationCancel(1, '/', 'redirect'));

      events$.next(new NavigationStart(2, '/lancamentos'));
      vi.advanceTimersByTime(120);
      fixture.detectChanges();

      expect(fixture.componentInstance.isNavigating()).toBe(true);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();

      events$.next(new NavigationError(2, '/lancamentos', new Error('network')));
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
    });

    it('enables the progress bar immediately when router.navigated is already true on mount', () => {
      vi.useFakeTimers();
      const { fixture, events$ } = setupRouterEvents(true);

      events$.next(new NavigationStart(2, '/lancamentos'));
      vi.advanceTimersByTime(120);
      fixture.detectChanges();

      expect(fixture.componentInstance.isNavigating()).toBe(true);
      expect(fixture.nativeElement.querySelector('[role="progressbar"]')).not.toBeNull();

      events$.next(new NavigationEnd(2, '/lancamentos', '/lancamentos'));
      fixture.detectChanges();
      expect(fixture.componentInstance.isNavigating()).toBe(false);
    });
  });
});
