import { Injectable, inject } from '@angular/core';
import { ANALYTICS_CONFIG } from './site.config';
import { createConsentGatedTrackingLifecycle } from './tracking-lifecycle';

const GTAG_SCRIPT_ID = 'terraco-gtag-js';

type GtagFn = (...args: unknown[]) => void;

interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: GtagFn;
  __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly analyticsConfig = inject(ANALYTICS_CONFIG);

  constructor() {
    createConsentGatedTrackingLifecycle<AnalyticsWindow>({
      getTrackingId: () => this.analyticsConfig.measurementId,
      testFlag: '__TERRACO_ENABLE_ANALYTICS_FOR_TEST__',
      scriptId: GTAG_SCRIPT_ID,
      getScriptUrl: (measurementId) =>
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`,
      onActivate: ({ trackingId, windowRef, isFirstActivation }) => {
        const gtag = this.ensureGtagStub(windowRef);
        gtag('consent', 'update', {
          analytics_storage: 'granted',
        });

        if (isFirstActivation) {
          gtag('js', new Date());
          gtag('config', trackingId, {
            send_page_view: false,
          });
        }
      },
      onRevoke: (windowRef) => {
        windowRef.gtag?.('consent', 'update', {
          analytics_storage: 'denied',
        });
      },
      onPageView: ({ url, windowRef, documentRef }) => {
        windowRef.gtag?.('event', 'page_view', {
          page_path: url,
          page_title: documentRef.title,
        });
      },
    });
  }

  private ensureGtagStub(win: AnalyticsWindow): GtagFn {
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
}
