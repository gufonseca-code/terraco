import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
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
import { COMPARISON_QUERY_PARAM, FavoritesService } from './core/favorites.service';
import { FocusNavigationService } from './core/focus-navigation.service';
import { LancamentosService } from './core/lancamentos.service';
import { LiveAnnouncerService } from './core/live-announcer.service';
import { isCompararRoute, isCompararUrlTree } from './core/route.utils';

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
    @defer (when shouldMountFavoritesTray()) {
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
  private readonly consentService = inject(ConsentService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly focusNavigation = inject(FocusNavigationService);
  private readonly lancamentosService = inject(LancamentosService);
  protected readonly liveAnnouncer = inject(LiveAnnouncerService);

  private readonly currentUrl = signal<string>(this.router.url);

  readonly isNavigating = signal(false);
  readonly consentBannerOpen = this.consentService.bannerOpen.asReadonly();
  readonly hasFavorites = computed(() => this.favoritesService.resolvedFavorites().length > 0);
  readonly isCompararRoute = computed(() => isCompararRoute(this.router, this.currentUrl()));
  readonly shouldMountFavoritesTray = computed(
    () => this.hasFavorites() && !this.isCompararRoute(),
  );
  readonly routeAnnouncement = this.focusNavigation.routeAnnouncement;

  private lastProcessedComparisonParam: string | null = null;
  private comparisonHydrationRunId = 0;

  constructor() {
    this.currentUrl.set(this.router.url);
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.currentUrl.set(event.urlAfterRedirects || event.url);
      }
    });

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    let showTimer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (showTimer !== null) {
        clearTimeout(showTimer);
        showTimer = null;
      }
    };

    this.destroyRef.onDestroy(clearTimer);

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        clearTimer();
        // Delay 120ms so instant prerendered/cached navigations never flash.
        showTimer = setTimeout(() => {
          this.isNavigating.set(true);
        }, 120);
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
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
    if (isCompararUrlTree(urlTree)) {
      this.lastProcessedComparisonParam = null;
      ++this.comparisonHydrationRunId;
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

    const candidateSlugs = this.favoritesService.parseComparisonParam(rawParam);
    if (candidateSlugs.length === 0) {
      return;
    }

    this.lastProcessedComparisonParam = rawParam;
    const runId = ++this.comparisonHydrationRunId;

    void this.hydrateComparisonSlugs(candidateSlugs, runId);
  }

  private async hydrateComparisonSlugs(slugs: readonly string[], runId: number): Promise<void> {
    const knownSummarySlugs = new Set(
      this.lancamentosService.lancamentos().map((launch) => launch.slug),
    );
    const missingSlugs = slugs.filter(
      (slug) => !this.lancamentosService.getBySlug(slug) && !knownSummarySlugs.has(slug),
    );

    const loadedSlugs = new Set<string>();
    if (missingSlugs.length > 0) {
      try {
        const loaded = await this.lancamentosService.loadBySlugs(missingSlugs);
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
      this.lancamentosService.lancamentos().map((launch) => launch.slug),
    );
    const validSlugs = slugs.filter(
      (slug) =>
        loadedSlugs.has(slug) ||
        Boolean(this.lancamentosService.getBySlug(slug)) ||
        refreshedSummarySlugs.has(slug),
    );

    if (validSlugs.length === 0) {
      return;
    }

    this.favoritesService.addMany(validSlugs);
    this.favoritesService.pendingComparisonOpen.set(true);
  }
}
