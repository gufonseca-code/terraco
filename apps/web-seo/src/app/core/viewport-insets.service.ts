import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { prefersReducedMotion } from './motion.utils';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export type ViewportInsetEdge = 'top' | 'bottom';

export interface ViewportInsetEntry {
  readonly id: string;
  readonly edge: ViewportInsetEdge;
  readonly heightPx: number;
  readonly stickyOffsetPx?: number;
  readonly element?: HTMLElement | null;
}

export interface RegisterInsetOptions {
  readonly stickyOffsetPx?: number;
  readonly element?: HTMLElement | null;
}

export interface ObserveInsetOptions {
  /** Fallback height (px) used when ResizeObserver is unavailable or element has 0 height. */
  readonly fallbackHeightPx?: number;
  /** Additional constant margin (px) between the overlay and its viewport edge (e.g. bottom-4 = 16). */
  readonly extraMarginPx?: number;
  /** Optional wrapper element whose computed bottom padding should be added to the measured height. */
  readonly marginElement?: HTMLElement | null;
  /** When true, also reads computed CSS `top` of `stickyContainer` (or `element`) for sticky bars below the navbar. */
  readonly includeStickyTop?: boolean;
  /** Sticky ancestor container whose computed CSS `top` determines where the bar sticks. */
  readonly stickyContainer?: HTMLElement | null;
}

export const TOP_INSET_CSS_VAR = '--terraco-top-inset';
export const BOTTOM_INSET_CSS_VAR = '--terraco-bottom-inset';
export const CONSENT_BANNER_INSET_CSS_VAR = '--terraco-consent-banner-inset';
export const NAVBAR_HEIGHT_CSS_VAR = '--terraco-navbar-height';
export const CONSENT_BANNER_INSET_ID = 'consent-banner';
export const NAVBAR_INSET_ID = 'navbar';

const FOCUS_CLEARANCE_BUFFER_PX = 16;

function normalizePx(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.ceil(value);
}

@Injectable({ providedIn: 'root' })
export class ViewportInsetsService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly entries = signal<ReadonlyMap<string, ViewportInsetEntry>>(new Map());
  private focusRafId: number | null = null;
  private lastSyncedTop: number | null = null;
  private lastSyncedBottom: number | null = null;
  private lastSyncedConsent: number | null = null;
  private lastSyncedNavbar: number | null = null;

  /** Effective top viewport clearance (px) across all registered top overlays. */
  readonly topInset = computed(() => {
    let sum = 0;
    let maxStickyExtent = 0;

    for (const entry of this.entries().values()) {
      if (entry.edge !== 'top') {
        continue;
      }
      sum += entry.heightPx;
      const stickyExtent = (entry.stickyOffsetPx ?? 0) + entry.heightPx;
      if (stickyExtent > maxStickyExtent) {
        maxStickyExtent = stickyExtent;
      }
    }

    return Math.max(sum, maxStickyExtent);
  });

  /** Effective bottom viewport clearance (px) across all registered bottom overlays. */
  readonly bottomInset = computed(() => {
    let sum = 0;
    for (const entry of this.entries().values()) {
      if (entry.edge === 'bottom') {
        sum += entry.heightPx;
      }
    }
    return sum;
  });

  /** Live height (px) of the consent banner overlay, used to stack the favorites tray above it. */
  readonly consentBannerInset = computed(
    () => this.entries().get(CONSENT_BANNER_INSET_ID)?.heightPx ?? 0,
  );

  /** Live height (px) of the top navbar, used to dock secondary sticky bars flush beneath it. */
  readonly navbarHeight = computed(() => this.entries().get(NAVBAR_INSET_ID)?.heightPx ?? 0);

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.syncCssVariables();
    this.setupFocusSafeguard();
  }

  /** Registers or updates an overlay's occupied height on the given viewport edge. */
  register(
    id: string,
    edge: ViewportInsetEdge,
    heightPx: number,
    options?: RegisterInsetOptions,
  ): void {
    const normalizedHeight = normalizePx(heightPx);
    const normalizedStickyOffset =
      options?.stickyOffsetPx !== undefined ? normalizePx(options.stickyOffsetPx) : undefined;
    const element = options?.element ?? null;

    const existing = this.entries().get(id);
    if (normalizedHeight <= 0) {
      if (!existing) {
        return;
      }
    } else if (
      existing &&
      existing.edge === edge &&
      existing.heightPx === normalizedHeight &&
      existing.stickyOffsetPx === normalizedStickyOffset &&
      existing.element === element
    ) {
      return;
    }

    this.entries.update((current) => {
      const next = new Map(current);
      if (normalizedHeight <= 0) {
        next.delete(id);
      } else {
        next.set(id, {
          id,
          edge,
          heightPx: normalizedHeight,
          stickyOffsetPx: normalizedStickyOffset,
          element,
        });
      }
      return next;
    });

    this.syncCssVariables();
  }

  /** Immediately removes an overlay from the registry and updates CSS variables. */
  unregister(id: string): void {
    if (!this.entries().has(id)) {
      return;
    }

    this.entries.update((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });

    this.syncCssVariables();
  }

  /** Returns the currently registered height (px) for a specific overlay ID. */
  getInset(id: string): number {
    return this.entries().get(id)?.heightPx ?? 0;
  }

  /**
   * Observes an overlay element with ResizeObserver (with SSR-safe fallback) and
   * keeps its height registered until the returned cleanup function is called.
   */
  observeElement(
    id: string,
    edge: ViewportInsetEdge,
    element: HTMLElement,
    options: ObserveInsetOptions = {},
  ): () => void {
    if (!this.isBrowser) {
      return () => undefined;
    }

    const win = this.document.defaultView;
    const measureAndRegister = (observedBlockSize?: number): void => {
      const rawHeight =
        observedBlockSize && observedBlockSize > 0
          ? observedBlockSize
          : element.offsetHeight || element.getBoundingClientRect().height;
      const baseHeight = rawHeight > 0 ? rawHeight : (options.fallbackHeightPx ?? 0);

      let marginPx = options.extraMarginPx ?? 0;
      if (options.marginElement && win) {
        const computedMargin = Number.parseFloat(
          win.getComputedStyle(options.marginElement).paddingBottom,
        );
        if (Number.isFinite(computedMargin) && computedMargin > 0) {
          marginPx += computedMargin;
        }
      }

      let stickyOffsetPx: number | undefined;
      if (options.includeStickyTop && win) {
        const stickyTarget = options.stickyContainer ?? element;
        const computedTop = Number.parseFloat(win.getComputedStyle(stickyTarget).top);
        if (Number.isFinite(computedTop) && computedTop > 0) {
          stickyOffsetPx = computedTop;
        }
      }

      this.register(id, edge, baseHeight + marginPx, {
        stickyOffsetPx,
        element,
      });
    };

    measureAndRegister();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((observerEntries) => {
        const entry = observerEntries[0];
        const blockSize = entry?.borderBoxSize?.[0]?.blockSize ?? entry?.contentRect.height;
        measureAndRegister(blockSize);
      });
      observer.observe(element);
    }

    const handleResize = (): void => {
      measureAndRegister();
    };

    const needsWindowResize = Boolean(options.includeStickyTop || options.marginElement);
    if (needsWindowResize && win) {
      win.addEventListener('resize', handleResize, { passive: true });
    }

    let cleanedUp = false;
    return () => {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      observer?.disconnect();
      if (needsWindowResize && win) {
        win.removeEventListener('resize', handleResize);
      }
      this.unregister(id);
    };
  }

  private syncCssVariables(): void {
    if (!this.isBrowser) {
      return;
    }

    const rootStyle = this.document.documentElement?.style;
    if (!rootStyle) {
      return;
    }

    const top = this.topInset();
    const bottom = this.bottomInset();
    const consent = this.consentBannerInset();
    const navbar = this.navbarHeight();

    if (top !== this.lastSyncedTop) {
      this.lastSyncedTop = top;
      if (top > 0) {
        rootStyle.setProperty(TOP_INSET_CSS_VAR, `${top}px`);
      } else {
        rootStyle.removeProperty(TOP_INSET_CSS_VAR);
      }
    }

    if (navbar !== this.lastSyncedNavbar) {
      this.lastSyncedNavbar = navbar;
      if (navbar > 0) {
        rootStyle.setProperty(NAVBAR_HEIGHT_CSS_VAR, `${navbar}px`);
      } else {
        rootStyle.removeProperty(NAVBAR_HEIGHT_CSS_VAR);
      }
    }

    if (bottom !== this.lastSyncedBottom) {
      this.lastSyncedBottom = bottom;
      rootStyle.setProperty(BOTTOM_INSET_CSS_VAR, `${bottom}px`);
    }

    if (consent !== this.lastSyncedConsent) {
      this.lastSyncedConsent = consent;
      rootStyle.setProperty(CONSENT_BANNER_INSET_CSS_VAR, `${consent}px`);
    }
  }

  private setupFocusSafeguard(): void {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    const onFocusIn = (event: FocusEvent): void => {
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target === this.document.body ||
        target === this.document.documentElement
      ) {
        return;
      }

      if (this.isInsideRegisteredOverlay(target) || target.closest('dialog[open]')) {
        return;
      }

      if (this.focusRafId !== null) {
        win.cancelAnimationFrame(this.focusRafId);
      }

      this.focusRafId = win.requestAnimationFrame(() => {
        this.focusRafId = null;
        this.ensureFocusedElementUnobscured(target, win);
      });
    };

    this.document.addEventListener('focusin', onFocusIn, { passive: true });
    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('focusin', onFocusIn);
      if (this.focusRafId !== null) {
        win.cancelAnimationFrame(this.focusRafId);
        this.focusRafId = null;
      }
    });
  }

  private isInsideRegisteredOverlay(target: HTMLElement): boolean {
    for (const entry of this.entries().values()) {
      if (entry.element && entry.element.contains(target)) {
        return true;
      }
    }
    return false;
  }

  private ensureFocusedElementUnobscured(target: HTMLElement, win: Window): void {
    if (!target.isConnected) {
      return;
    }

    const rect = target.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return;
    }

    const viewportHeight = win.innerHeight;
    if (viewportHeight <= 0) {
      return;
    }

    // Measure actual live obstruction from registered overlays (handles sticky bars not yet stuck).
    let activeTopEdge = 0;
    let activeBottomEdge = viewportHeight;

    for (const entry of this.entries().values()) {
      const el = entry.element;
      if (el && el.isConnected) {
        const overlayRect = el.getBoundingClientRect();
        if (overlayRect.width === 0 || overlayRect.height === 0) {
          continue;
        }

        if (entry.edge === 'top') {
          // Only treat a sticky bar as obstructing if it is currently near its stuck top position
          // (not sitting further down in normal document flow below the focused hero element).
          const expectedMaxTop = (entry.stickyOffsetPx ?? 0) + 4;
          if (overlayRect.top <= expectedMaxTop && overlayRect.bottom > activeTopEdge) {
            activeTopEdge = overlayRect.bottom;
          }
        } else if (entry.edge === 'bottom') {
          if (overlayRect.top < activeBottomEdge) {
            activeBottomEdge = overlayRect.top;
          }
        }
      } else if (entry.edge === 'top') {
        activeTopEdge = Math.max(activeTopEdge, (entry.stickyOffsetPx ?? 0) + entry.heightPx);
      } else if (entry.edge === 'bottom') {
        activeBottomEdge = Math.min(activeBottomEdge, viewportHeight - this.bottomInset());
      }
    }

    const safeTop = activeTopEdge + FOCUS_CLEARANCE_BUFFER_PX;
    const safeBottom = activeBottomEdge - FOCUS_CLEARANCE_BUFFER_PX;
    const isTopObscured = activeTopEdge > 0 && rect.top < activeTopEdge;
    const isBottomObscured = activeBottomEdge < viewportHeight && rect.bottom > activeBottomEdge;

    if (!isTopObscured && !isBottomObscured) {
      return;
    }

    let deltaY = 0;
    if (isTopObscured) {
      deltaY = rect.top - safeTop;
    } else if (isBottomObscured) {
      deltaY = rect.bottom - safeBottom;
      // Avoid pushing the top of a tall element behind the top overlays.
      if (rect.top - deltaY < safeTop) {
        deltaY = Math.max(0, rect.top - safeTop);
      }
    }

    if (Math.abs(deltaY) < 1) {
      return;
    }

    const reducedMotion = prefersReducedMotion(win);
    const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
    win.scrollBy({
      top: deltaY,
      behavior,
    });
  }
}
