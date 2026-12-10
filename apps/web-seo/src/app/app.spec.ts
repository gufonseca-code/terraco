import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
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
        provideRouter([
          { path: 'comparar', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
        ]),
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

  it('does not mount FavoritesTrayComponent via @defer on /comparar with saved favorites and mounts it when navigating to /lancamentos', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'comparar', component: DummyRouteComponent },
          { path: 'lancamentos', component: DummyRouteComponent },
        ]),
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
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    });

    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);
    const favoritesService = TestBed.inject(FavoritesService);

    await router.navigateByUrl('/comparar?comparar=prime-view,horizon');
    favoritesService.addMany(['prime-view', 'horizon']);
    await fixture.whenStable();

    expect(fixture.componentInstance.isCompararRoute()).toBe(true);
    expect(fixture.componentInstance.hasFavorites()).toBe(true);
    expect(fixture.componentInstance.shouldMountFavoritesTray()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-favorites-tray')).toBeNull();

    // Navigating away from /comparar to /lancamentos mounts the tray
    await router.navigateByUrl('/lancamentos');
    await fixture.whenStable();

    expect(fixture.componentInstance.isCompararRoute()).toBe(false);
    expect(fixture.componentInstance.shouldMountFavoritesTray()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-favorites-tray')).not.toBeNull();
  });
});
