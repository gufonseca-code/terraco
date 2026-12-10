import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { createConsentGatedTracker } from './consent-gated-tracker';

const GTAG_SCRIPT_ID = 'terraco-gtag-js';

type GtagFn = (...args: unknown[]) => void;

interface AnalyticsWindow extends Window {
  dataLayer?: unknown[];
  gtag?: GtagFn;
  __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly document = inject(DOCUMENT);

  constructor() {
    createConsentGatedTracker<AnalyticsWindow>({
      getId: (config) => config.measurementId,
      testOverrideFlag: '__TERRACO_ENABLE_ANALYTICS_FOR_TEST__',
      scriptId: GTAG_SCRIPT_ID,
      getScriptUrl: (measurementId) =>
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`,
      onActivate: ({ id, win, isFirstActivation }) => {
        const gtag = this.ensureGtagStub(win);

        gtag('consent', 'update', {
          analytics_storage: 'granted',
        });

        if (isFirstActivation) {
          gtag('js', new Date());
          gtag('config', id, {
            send_page_view: false,
          });
        }
      },
      onDeactivate: (win) => {
        if (win?.gtag) {
          win.gtag('consent', 'update', {
            analytics_storage: 'denied',
          });
        }
      },
      onPageView: (url, win) => {
        if (!win.gtag) {
          return;
        }

        win.gtag('event', 'page_view', {
          page_path: url,
          page_title: this.document.title,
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
      // gtag.js inspects window.dataLayer entries and only treats native `Arguments`
      // objects (not plain Arrays from rest parameters) as gtag commands.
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
