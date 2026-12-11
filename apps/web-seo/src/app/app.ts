import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  PLATFORM_ID,
  PendingTasks,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterOutlet,
} from '@angular/router';
import { FavoritesTrayComponent } from './components/launches/favorites-tray.component';
import { ConsentBannerComponent } from './components/layout/consent-banner.component';
import { SnackbarComponent } from './components/shared/snackbar.component';
import { ConsentService } from './core/consent.service';
import { FavoritesLoaderService } from './core/favorites-loader.service';
import { COMPARISON_QUERY_PARAM, parseComparisonParam } from './core/favorites.utils';
import { FocusNavigationService } from './core/focus-navigation.service';
import { LiveAnnouncerService } from './core/live-announcer.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FavoritesTrayComponent, ConsentBannerComponent, SnackbarComponent],
  template: `
    @if (isNavigating()) {
      <div
        role="progressbar"
        aria-label="Carregando página"
        animate.enter="terraco-chip-enter"
        animate.leave="terraco-chip-leave"
        class="terraco-skeleton pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-accent"
      ></div>
    }
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      class="sr-only"
      data-testid="route-announcer"
    >
      {{ routeAnnouncement() }}
    </div>
    <router-outlet />
    @defer (when hasFavorites()) {
      <app-favorites-tray />
    }
    @defer (when consentBannerOpen()) {
      <app-consent-banner />
    }
    <app-snackbar />
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="live-announcer-status"
      class="sr-only"
    >
      {{ liveAnnouncer.message() }}
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly consentService = inject(ConsentService);
  private readonly favoritesLoader = inject(FavoritesLoaderService);
  private readonly focusNavigation = inject(FocusNavigationService);
  protected readonly liveAnnouncer = inject(LiveAnnouncerService);

  private destroyed = false;

  readonly isNavigating = signal(false);
  readonly consentBannerOpen = this.consentService.bannerOpen.asReadonly();
  readonly hasFavorites = computed(() => this.favoritesLoader.resolvedCount() > 0);
  readonly routeAnnouncement = this.focusNavigation.routeAnnouncement;

  private lastProcessedComparisonParam: string | null = null;
  private comparisonHydrationRunId = 0;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    let hasCompletedInitialNavigation = this.router.navigated;
    let showTimer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (showTimer !== null) {
        clearTimeout(showTimer);
        showTimer = null;
      }
    };

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      clearTimer();
    });

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        clearTimer();
        if (!hasCompletedInitialNavigation) {
          return;
        }
        // Delay 120ms so instant prerendered/cached navigations never flash.
        showTimer = setTimeout(() => {
          this.isNavigating.set(true);
        }, 120);
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        hasCompletedInitialNavigation = true;
        clearTimer();
        this.isNavigating.set(false);
        if (event instanceof NavigationEnd) {
          this.handleComparisonQueryParam(event.urlAfterRedirects);
        }
      }
    });
  }

  private handleComparisonQueryParam(url: string): void {
    const urlTree = this.router.parseUrl(url);
    const primarySegments = urlTree.root.children['primary']?.segments ?? [];
    if (primarySegments[0]?.path === 'comparar') {
      this.lastProcessedComparisonParam = null;
      return;
    }

    const rawParam = urlTree.queryParamMap.get(COMPARISON_QUERY_PARAM);
    if (!rawParam) {
      this.lastProcessedComparisonParam = null;
      return;
    }

    if (rawParam === this.lastProcessedComparisonParam) {
      return;
    }

    const candidateSlugs = parseComparisonParam(rawParam);
    if (candidateSlugs.length === 0) {
      return;
    }

    this.lastProcessedComparisonParam = rawParam;
    const runId = ++this.comparisonHydrationRunId;

    void this.pendingTasks.run(() => this.hydrateComparisonSlugs(candidateSlugs, runId));
  }

  private async hydrateComparisonSlugs(slugs: readonly string[], runId: number): Promise<void> {
    const [favoritesService, { LancamentosService }] = await Promise.all([
      this.favoritesLoader.load(),
      import('./core/lancamentos.service'),
    ]);
    if (this.destroyed || !favoritesService || this.comparisonHydrationRunId !== runId) {
      return;
    }

    const lancamentosService = this.injector.get(LancamentosService);
    const knownSummarySlugs = new Set(
      lancamentosService.lancamentos().map((launch) => launch.slug),
    );
    const missingSlugs = slugs.filter(
      (slug) => !lancamentosService.getBySlug(slug) && !knownSummarySlugs.has(slug),
    );

    const loadedSlugs = new Set<string>();
    if (missingSlugs.length > 0) {
      try {
        const loaded = await lancamentosService.loadBySlugs(missingSlugs);
        for (const item of loaded) {
          loadedSlugs.add(item.slug);
        }
      } catch {
        // Ignore transient lookup errors and fall back to already-known slugs.
      }
    }

    if (this.comparisonHydrationRunId !== runId) {
      return;
    }

    const refreshedSummarySlugs = new Set(
      lancamentosService.lancamentos().map((launch) => launch.slug),
    );
    const validSlugs = slugs.filter(
      (slug) =>
        loadedSlugs.has(slug) ||
        Boolean(lancamentosService.getBySlug(slug)) ||
        refreshedSummarySlugs.has(slug),
    );

    if (validSlugs.length === 0) {
      return;
    }

    favoritesService.addMany(validSlugs);
    favoritesService.pendingComparisonOpen.set(true);
  }
}
