import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ANALYTICS_CONFIG } from './site.config';
import { TrackingLifecycleHandle, createConsentGatedTrackingLifecycle } from './tracking-lifecycle';

const META_PIXEL_SCRIPT_ID = 'terraco-meta-pixel-js';
const META_PIXEL_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js';
const WHATSAPP_URL_PREFIX = 'https://wa.me/';

interface FbqFn {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: FbqFn;
  loaded: boolean;
  version: string;
}

interface MetaPixelWindow extends Window {
  fbq?: FbqFn;
  _fbq?: FbqFn;
  __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
}

function normalizePagePath(url: string): string {
  const path = url.split(/[?#]/)[0];
  return path || '/';
}

function resolveContentName(pagePath: string): string {
  const match = /^\/lancamentos\/([^/?#]+)/.exec(pagePath);
  if (!match) {
    return 'geral';
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

@Injectable({ providedIn: 'root' })
export class MetaPixelService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly analyticsConfig = inject(ANALYTICS_CONFIG);

  private readonly lifecycle: TrackingLifecycleHandle;

  constructor() {
    this.lifecycle = createConsentGatedTrackingLifecycle<MetaPixelWindow>({
      getTrackingId: () => this.analyticsConfig.metaPixelId,
      testFlag: '__TERRACO_ENABLE_META_PIXEL_FOR_TEST__',
      scriptId: META_PIXEL_SCRIPT_ID,
      getScriptUrl: () => META_PIXEL_SCRIPT_URL,
      onActivate: ({ trackingId, windowRef, isFirstActivation }) => {
        const fbq = this.ensureFbqStub(windowRef);
        fbq('consent', 'grant');

        if (isFirstActivation) {
          fbq('init', trackingId);
        }
      },
      onRevoke: (windowRef) => {
        windowRef.fbq?.('consent', 'revoke');
      },
      onPageView: ({ windowRef }) => {
        windowRef.fbq?.('track', 'PageView');
      },
    });

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const onDocumentClick = (event: MouseEvent): void => {
      this.handleDocumentClick(event);
    };
    this.document.addEventListener('click', onDocumentClick, { capture: true });

    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('click', onDocumentClick, { capture: true });
    });
  }

  private ensureFbqStub(win: MetaPixelWindow): FbqFn {
    if (typeof win.fbq === 'function') {
      return win.fbq;
    }

    const fbqStub: FbqFn = (...args: unknown[]) => {
      if (fbqStub.callMethod) {
        fbqStub.callMethod(...args);
      } else {
        fbqStub.queue.push(args);
      }
    };
    fbqStub.push = fbqStub;
    fbqStub.loaded = true;
    fbqStub.version = '2.0';
    fbqStub.queue = [];

    win.fbq = fbqStub;
    if (!win._fbq) {
      win._fbq = fbqStub;
    }

    return fbqStub;
  }

  private handleDocumentClick(event: MouseEvent): void {
    if (!this.lifecycle.isActive() || !this.lifecycle.isAllowed()) {
      return;
    }

    const rawTarget = event.target;
    const target =
      rawTarget instanceof Element ? rawTarget : (rawTarget as Node | null)?.parentElement;
    if (!target) {
      return;
    }

    const anchor = target.closest('a[href]');
    if (!anchor) {
      return;
    }

    const href = anchor.getAttribute('href');
    if (!href || !href.startsWith(WHATSAPP_URL_PREFIX)) {
      return;
    }

    const win = this.document.defaultView as MetaPixelWindow | null;
    if (!win?.fbq) {
      return;
    }

    const pagePath = normalizePagePath(this.router.url || win.location.pathname);
    win.fbq('trackCustom', 'WhatsAppClick', {
      content_name: resolveContentName(pagePath),
      page_path: pagePath,
    });
  }
}
