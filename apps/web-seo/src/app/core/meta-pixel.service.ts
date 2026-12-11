import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ConsentService } from './consent.service';
import { FirebaseService } from './firebase.service';
import { WHATSAPP_NUMBER } from './lancamentos.data';

const META_PIXEL_SCRIPT_ID = 'terraco-meta-pixel-js';
const META_PIXEL_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js';
const PRODUCTION_HOSTNAMES = new Set(['meuterraco.com.br', 'www.meuterraco.com.br']);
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
  private readonly consentService = inject(ConsentService);
  private readonly firebaseService = inject(FirebaseService);

  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private isActive = false;
  private isInitialized = false;
  private isScriptInjected = false;
  private pendingPageViewTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    const onDocumentClick = (event: MouseEvent): void => {
      this.handleDocumentClick(event);
    };
    this.document.addEventListener('click', onDocumentClick, { capture: true });

    this.destroyRef.onDestroy(() => {
      this.clearPendingPageView();
      this.document.removeEventListener('click', onDocumentClick, { capture: true });
    });

    effect(() => {
      const status = this.consentService.status();
      if (status === 'accepted') {
        if (!this.isActive) {
          this.activatePixel();
        }
      } else if (this.isActive) {
        this.deactivatePixel();
      }
    });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.isActive) {
          this.schedulePageView();
        }
      });
  }

  private getPixelId(): string | null {
    const raw = this.firebaseService.config.metaPixelId?.trim();
    return raw ? raw : null;
  }

  private isPixelAllowed(): boolean {
    if (!this.isBrowser) {
      return false;
    }

    if (!this.getPixelId()) {
      return false;
    }

    const win = this.document.defaultView as MetaPixelWindow | null;
    if (!win) {
      return false;
    }

    if (win.__TERRACO_ENABLE_META_PIXEL_FOR_TEST__ === true) {
      return true;
    }

    if (this.firebaseService.config.useEmulators) {
      return false;
    }

    return PRODUCTION_HOSTNAMES.has(win.location.hostname);
  }

  private activatePixel(): void {
    const pixelId = this.getPixelId();
    if (!pixelId || !this.isPixelAllowed()) {
      return;
    }

    const fbq = this.ensureFbqStub();
    if (!fbq) {
      return;
    }

    this.isActive = true;

    if (!this.isInitialized) {
      fbq('init', pixelId);
      this.isInitialized = true;
    }

    this.injectPixelScript();

    if (this.router.navigated) {
      this.schedulePageView();
    }
  }

  private deactivatePixel(): void {
    this.isActive = false;
    this.clearPendingPageView();
  }

  private ensureFbqStub(): FbqFn | null {
    const win = this.document.defaultView as MetaPixelWindow | null;
    if (!win) {
      return null;
    }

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

  private injectPixelScript(): void {
    if (this.isScriptInjected || this.document.getElementById(META_PIXEL_SCRIPT_ID)) {
      this.isScriptInjected = true;
      return;
    }

    const script = this.document.createElement('script');
    script.id = META_PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = META_PIXEL_SCRIPT_URL;
    script.onerror = () => {
      // Silently ignore script load failures (e.g. ad blockers or offline mode).
    };

    this.document.head.appendChild(script);
    this.isScriptInjected = true;
  }

  private schedulePageView(): void {
    this.clearPendingPageView();

    this.pendingPageViewTimer = setTimeout(() => {
      this.pendingPageViewTimer = null;

      if (!this.isActive || !this.isPixelAllowed()) {
        return;
      }

      const win = this.document.defaultView as MetaPixelWindow | null;
      if (!win?.fbq) {
        return;
      }

      win.fbq('track', 'PageView');
    }, 0);
  }

  private clearPendingPageView(): void {
    if (this.pendingPageViewTimer !== null) {
      clearTimeout(this.pendingPageViewTimer);
      this.pendingPageViewTimer = null;
    }
  }

  private handleDocumentClick(event: MouseEvent): void {
    if (!this.isActive || !this.isPixelAllowed()) {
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
