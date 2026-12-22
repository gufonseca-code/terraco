import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ConsentService } from './consent.service';

export const PRODUCTION_HOSTNAMES = new Set(['meuterraco.com.br', 'www.meuterraco.com.br']);

export interface TrackingEligibilityOptions {
  readonly isBrowser: boolean;
  readonly trackingId: string | null | undefined;
  readonly windowRef: Window | null;
  readonly testFlag: string;
}

export interface TrackingActivationContext<TWindow extends Window = Window> {
  readonly trackingId: string;
  readonly windowRef: TWindow;
  readonly isFirstActivation: boolean;
}

export interface TrackingPageViewContext<TWindow extends Window = Window> {
  readonly url: string;
  readonly windowRef: TWindow;
  readonly documentRef: Document;
}

export interface ConsentGatedTrackingLifecycleOptions<TWindow extends Window = Window> {
  readonly getTrackingId: () => string | null | undefined;
  readonly testFlag: string;
  readonly scriptId: string;
  readonly getScriptUrl: (trackingId: string) => string;
  readonly onActivate: (context: TrackingActivationContext<TWindow>) => void;
  readonly onRevoke: (windowRef: TWindow) => void;
  readonly onPageView: (context: TrackingPageViewContext<TWindow>) => void;
}

export interface TrackingLifecycleHandle {
  isActive(): boolean;
  isAllowed(): boolean;
}

export function normalizeTrackingId(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

export function isTrackingAllowed(options: TrackingEligibilityOptions): boolean {
  if (!options.isBrowser) {
    return false;
  }

  if (!normalizeTrackingId(options.trackingId)) {
    return false;
  }

  const win = options.windowRef as (Window & Record<string, unknown>) | null;
  if (!win) {
    return false;
  }

  if (win[options.testFlag] === true) {
    return true;
  }

  return PRODUCTION_HOSTNAMES.has(win.location.hostname);
}

/**
 * Composable consent-gated tracking lifecycle for browser-only analytics/pixel services.
 * Must be called inside an Angular injection context (e.g. a root service constructor).
 */
export function createConsentGatedTrackingLifecycle<TWindow extends Window = Window>(
  options: ConsentGatedTrackingLifecycleOptions<TWindow>,
): TrackingLifecycleHandle {
  const platformId = inject(PLATFORM_ID);
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  const router = inject(Router);
  const consentService = inject(ConsentService);

  const isBrowser = isPlatformBrowser(platformId);
  if (!isBrowser) {
    return {
      isActive: () => false,
      isAllowed: () => false,
    };
  }

  let active = false;
  let hasInitialized = false;
  let isScriptInjected = false;
  let pendingPageViewTimer: ReturnType<typeof setTimeout> | null = null;

  const getWindow = (): TWindow | null => document.defaultView as TWindow | null;

  const isAllowed = (): boolean =>
    isTrackingAllowed({
      isBrowser,
      trackingId: options.getTrackingId(),
      windowRef: getWindow(),
      testFlag: options.testFlag,
    });

  const clearPendingPageView = (): void => {
    if (pendingPageViewTimer !== null) {
      clearTimeout(pendingPageViewTimer);
      pendingPageViewTimer = null;
    }
  };

  const injectScript = (trackingId: string): void => {
    if (isScriptInjected || document.getElementById(options.scriptId)) {
      isScriptInjected = true;
      return;
    }

    const script = document.createElement('script');
    script.id = options.scriptId;
    script.async = true;
    script.src = options.getScriptUrl(trackingId);
    script.onerror = () => {
      // Silently ignore script load failures (e.g. ad blockers or offline mode).
    };

    document.head.appendChild(script);
    isScriptInjected = true;
  };

  const schedulePageView = (url: string): void => {
    clearPendingPageView();

    // Defer one macrotask so routed page components finish updating document.title via SeoService.
    pendingPageViewTimer = setTimeout(() => {
      pendingPageViewTimer = null;

      if (!active || !isAllowed()) {
        return;
      }

      const win = getWindow();
      if (!win) {
        return;
      }

      options.onPageView({
        url,
        windowRef: win,
        documentRef: document,
      });
    }, 0);
  };

  const activate = (): void => {
    const trackingId = normalizeTrackingId(options.getTrackingId());
    if (!trackingId || !isAllowed()) {
      return;
    }

    const win = getWindow();
    if (!win) {
      return;
    }

    active = true;
    const isFirstActivation = !hasInitialized;
    options.onActivate({
      trackingId,
      windowRef: win,
      isFirstActivation,
    });
    hasInitialized = true;

    injectScript(trackingId);

    if (router.navigated) {
      schedulePageView(router.url);
    }
  };

  const deactivate = (): void => {
    active = false;
    clearPendingPageView();

    const win = getWindow();
    if (win) {
      options.onRevoke(win);
    }
  };

  destroyRef.onDestroy(() => {
    clearPendingPageView();
  });

  effect(() => {
    const status = consentService.status();
    if (status === 'accepted') {
      if (!active) {
        activate();
      }
    } else if (active) {
      deactivate();
    }
  });

  router.events
    .pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe((event) => {
      if (active) {
        schedulePageView(event.urlAfterRedirects);
      }
    });

  return {
    isActive: () => active,
    isAllowed,
  };
}
