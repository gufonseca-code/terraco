import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { createConsentGatedTracker, type ConsentGatedTracker } from './consent-gated-tracker';
import { WHATSAPP_NUMBER } from './lancamentos.helpers';

const META_PIXEL_SCRIPT_ID = 'terraco-meta-pixel-js';
const META_PIXEL_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js';
const WHATSAPP_OFFICIAL_PATH = `/${WHATSAPP_NUMBER}`;
const WHATSAPP_OFFICIAL_PATH_WITH_SLASH = `/${WHATSAPP_NUMBER}/`;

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

function isTerracoWhatsAppUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'wa.me' &&
      (url.pathname === WHATSAPP_OFFICIAL_PATH ||
        url.pathname === WHATSAPP_OFFICIAL_PATH_WITH_SLASH)
    );
  } catch {
    return false;
  }
}

function normalizePagePath(url: string): string {
  const path = url.split(/[?#]/)[0];
  return path || '/';
}

function resolveContentName(pagePath: string): string {
  const match = /^\/lancamentos\/([^/?#]+)/.exec(pagePath);
  const slug = match?.[1];
  if (!slug) {
    return 'geral';
  }
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

@Injectable({ providedIn: 'root' })
export class MetaPixelService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly tracker: ConsentGatedTracker;

  constructor() {
    this.tracker = createConsentGatedTracker<MetaPixelWindow>({
      getId: (config) => config.metaPixelId,
      testOverrideFlag: '__TERRACO_ENABLE_META_PIXEL_FOR_TEST__',
      scriptId: META_PIXEL_SCRIPT_ID,
      getScriptUrl: () => META_PIXEL_SCRIPT_URL,
      onActivate: ({ id, win, isFirstActivation }) => {
        const fbq = this.ensureFbqStub(win);

        fbq('consent', 'grant');

        if (isFirstActivation) {
          fbq('init', id);
        }
      },
      onDeactivate: (win) => {
        if (win?.fbq) {
          win.fbq('consent', 'revoke');
        }
      },
      onPageView: (_url, win) => {
        if (!win.fbq) {
          return;
        }

        win.fbq('track', 'PageView');
      },
    });

    if (!this.tracker.isBrowser) {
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
    if (!this.tracker.isActive() || !this.tracker.isAllowed()) {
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
    if (!href || !isTerracoWhatsAppUrl(href)) {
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
