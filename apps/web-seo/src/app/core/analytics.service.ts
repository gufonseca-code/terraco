import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  effect,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ConsentService } from './consent.service';
import { FirebaseService } from './firebase.service';

const GTAG_SCRIPT_ID = 'terraco-gtag-js';
const PRODUCTION_HOSTNAMES = new Set([
  'meuterraco.com.br',
  'www.meuterraco.com.br',
]);

type GtagFn = (...args: unknown[]) => void;

interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: GtagFn;
  __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly consentService = inject(ConsentService);
  private readonly firebaseService = inject(FirebaseService);

  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private isActive = false;
  private isConfigured = false;
  private isScriptInjected = false;
  private pendingPageViewTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.destroyRef.onDestroy(() => {
      this.clearPendingPageView();
    });

    effect(() => {
      const status = this.consentService.status();
      if (status === 'accepted') {
        if (!this.isActive) {
          this.activateAnalytics();
        }
      } else if (this.isActive) {
        this.revokeAnalytics();
      }
    });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((event) => {
        if (this.isActive) {
          this.schedulePageView(event.urlAfterRedirects);
        }
      });
  }

  private getMeasurementId(): string | null {
    const raw = this.firebaseService.config.measurementId?.trim();
    return raw ? raw : null;
  }

  private isMeasurementAllowed(): boolean {
    if (!this.isBrowser) {
      return false;
    }

    if (!this.getMeasurementId()) {
      return false;
    }

    const win = this.document.defaultView as AnalyticsWindow | null;
    if (!win) {
      return false;
    }

    if (win.__TERRACO_ENABLE_ANALYTICS_FOR_TEST__ === true) {
      return true;
    }

    if (this.firebaseService.config.useEmulators) {
      return false;
    }

    return PRODUCTION_HOSTNAMES.has(win.location.hostname);
  }

  private activateAnalytics(): void {
    const measurementId = this.getMeasurementId();
    if (!measurementId || !this.isMeasurementAllowed()) {
      return;
    }

    const gtag = this.ensureGtagStub();
    if (!gtag) {
      return;
    }

    this.isActive = true;

    gtag('consent', 'update', {
      analytics_storage: 'granted',
    });

    if (!this.isConfigured) {
      gtag('js', new Date());
      gtag('config', measurementId, {
        send_page_view: false,
      });
      this.isConfigured = true;
    }

    this.injectGtagScript(measurementId);

    if (this.router.navigated) {
      this.schedulePageView(this.router.url);
    }
  }

  private revokeAnalytics(): void {
    this.isActive = false;
    this.clearPendingPageView();

    const win = this.document.defaultView as AnalyticsWindow | null;
    if (win?.gtag) {
      win.gtag('consent', 'update', {
        analytics_storage: 'denied',
      });
    }
  }

  private ensureGtagStub(): GtagFn | null {
    const win = this.document.defaultView as AnalyticsWindow | null;
    if (!win) {
      return null;
    }

    if (!Array.isArray(win.dataLayer)) {
      win.dataLayer = [];
    }

    if (typeof win.gtag !== 'function') {
      const dataLayer = win.dataLayer;
      win.gtag = function gtag(): void {
        // eslint-disable-next-line prefer-rest-params
        dataLayer.push(arguments);
      };

      // Consent Mode v2: all storage categories denied by default before gtag.js loads.
      win.gtag('consent', 'default', {
        ad_storage: 'denied',
        analytics_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      });
    }

    return win.gtag;
  }

  private injectGtagScript(measurementId: string): void {
    if (
      this.isScriptInjected ||
      this.document.getElementById(GTAG_SCRIPT_ID)
    ) {
      this.isScriptInjected = true;
      return;
    }

    const script = this.document.createElement('script');
    script.id = GTAG_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.onerror = () => {
      // Silently ignore script load failures (e.g. ad blockers or offline mode).
    };

    this.document.head.appendChild(script);
    this.isScriptInjected = true;
  }

  private schedulePageView(url: string): void {
    this.clearPendingPageView();

    // Defer one macrotask so routed page components finish updating document.title via SeoService.
    this.pendingPageViewTimer = setTimeout(() => {
      this.pendingPageViewTimer = null;

      if (!this.isActive || !this.isMeasurementAllowed()) {
        return;
      }

      const win = this.document.defaultView as AnalyticsWindow | null;
      if (!win?.gtag) {
        return;
      }

      win.gtag('event', 'page_view', {
        page_path: url,
        page_title: this.document.title,
      });
    }, 0);
  }

  private clearPendingPageView(): void {
    if (this.pendingPageViewTimer !== null) {
      clearTimeout(this.pendingPageViewTimer);
      this.pendingPageViewTimer = null;
    }
  }
}
