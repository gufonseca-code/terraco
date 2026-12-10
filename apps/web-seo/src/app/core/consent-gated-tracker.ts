import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, DestroyRef, PLATFORM_ID, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { PRODUCTION_HOSTNAME_SET } from '../../production-hostnames';
import { ConsentService } from './consent.service';
import { FirebaseService } from './firebase.service';
import type { FirebaseEnvironmentConfig } from './site.config';

export interface ConsentGatedTrackerActivationContext<TWindow extends Window = Window> {
  readonly id: string;
  readonly win: TWindow;
  readonly isFirstActivation: boolean;
}

export interface ConsentGatedTrackerOptions<TWindow extends Window = Window> {
  /** Reads the raw tracker identifier from Firebase environment config (trimmed automatically). */
  readonly getId: (config: FirebaseEnvironmentConfig) => string | undefined;
  /** Window boolean flag that bypasses emulator and production hostname checks in E2E/unit tests. */
  readonly testOverrideFlag: string;
  /** DOM element ID used to ensure the third-party script is injected at most once. */
  readonly scriptId: string;
  /** Builds the external script URL from the trimmed tracker identifier. */
  readonly getScriptUrl: (id: string) => string;
  /**
   * Called when consent is accepted and gating checks pass.
   * Return `false` to abort activation (skips script injection and pageview scheduling).
   */
  readonly onActivate: (context: ConsentGatedTrackerActivationContext<TWindow>) => boolean | void;
  /** Called when consent is revoked while the tracker is active. */
  readonly onDeactivate?: (win: TWindow | null) => void;
  /** Called inside a deferred macrotask (`setTimeout(..., 0)`) to emit a pageview. */
  readonly onPageView: (url: string, win: TWindow) => void;
}

export interface ConsentGatedTracker {
  readonly isBrowser: boolean;
  isActive(): boolean;
  isAllowed(): boolean;
}

/**
 * Composes the shared consent-gated browser tracking lifecycle inside an Angular
 * injection context (for example, a root service constructor).
 *
 * Centralizes browser checks, trimmed ID validation, per-service test override flags,
 * emulator/production-hostname gating, reactive consent transitions, router `NavigationEnd`
 * subscriptions, idempotent async script injection, and deferred macrotask pageview timers.
 */
export function createConsentGatedTracker<TWindow extends Window = Window>(
  options: ConsentGatedTrackerOptions<TWindow>,
): ConsentGatedTracker {
  const platformId = inject(PLATFORM_ID);
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  const router = inject(Router);
  const consentService = inject(ConsentService);
  const firebaseService = inject(FirebaseService);

  const isBrowser = isPlatformBrowser(platformId);

  let isActive = false;
  let hasActivatedOnce = false;
  let isScriptInjected = false;
  let pendingPageViewTimer: ReturnType<typeof setTimeout> | null = null;

  const getWindow = (): TWindow | null => document.defaultView as TWindow | null;

  const getTrimmedId = (): string | null => {
    const raw = options.getId(firebaseService.config)?.trim();
    return raw ? raw : null;
  };

  const isAllowed = (): boolean => {
    if (!isBrowser) {
      return false;
    }

    if (!getTrimmedId()) {
      return false;
    }

    const win = getWindow();
    if (!win) {
      return false;
    }

    if ((win as unknown as Record<string, unknown>)[options.testOverrideFlag] === true) {
      return true;
    }

    if (firebaseService.config.useEmulators) {
      return false;
    }

    return PRODUCTION_HOSTNAME_SET.has(win.location.hostname);
  };

  const clearPendingPageView = (): void => {
    if (pendingPageViewTimer !== null) {
      clearTimeout(pendingPageViewTimer);
      pendingPageViewTimer = null;
    }
  };

  const schedulePageView = (url: string): void => {
    clearPendingPageView();

    // Defer one macrotask so routed page components finish updating document.title via SeoService.
    pendingPageViewTimer = setTimeout(() => {
      pendingPageViewTimer = null;

      if (!isActive || !isAllowed()) {
        return;
      }

      const win = getWindow();
      if (!win) {
        return;
      }

      options.onPageView(url, win);
    }, 0);
  };

  const injectScript = (id: string): void => {
    if (isScriptInjected || document.getElementById(options.scriptId)) {
      isScriptInjected = true;
      return;
    }

    const script = document.createElement('script');
    script.id = options.scriptId;
    script.async = true;
    script.src = options.getScriptUrl(id);
    script.onerror = () => {
      // Silently ignore script load failures (e.g. ad blockers or offline mode).
    };

    document.head.appendChild(script);
    isScriptInjected = true;
  };

  const activate = (): void => {
    const id = getTrimmedId();
    if (!id || !isAllowed()) {
      return;
    }

    const win = getWindow();
    if (!win) {
      return;
    }

    const activated = options.onActivate({
      id,
      win,
      isFirstActivation: !hasActivatedOnce,
    });
    if (activated === false) {
      return;
    }

    isActive = true;
    hasActivatedOnce = true;

    injectScript(id);

    if (router.navigated) {
      schedulePageView(router.url);
    }
  };

  const deactivate = (): void => {
    isActive = false;
    clearPendingPageView();
    options.onDeactivate?.(getWindow());
  };

  if (isBrowser) {
    destroyRef.onDestroy(() => {
      clearPendingPageView();
    });

    effect(() => {
      const status = consentService.status();
      if (status === 'accepted') {
        if (!isActive) {
          activate();
        }
      } else if (isActive) {
        deactivate();
      }
    });

    router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        if (isActive) {
          schedulePageView(event.urlAfterRedirects);
        }
      });
  }

  return {
    isBrowser,
    isActive: () => isActive,
    isAllowed,
  };
}
