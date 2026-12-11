import { isPlatformBrowser } from '@angular/common';
import { prefersReducedMotion } from './motion.utils';
import {
  DOCUMENT,
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
  signal,
} from '@angular/core';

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
  /** Optional wrapper element whose computed padding should be added to the measured height. */
  readonly marginElement?: HTMLElement | null;
  /** CSS padding property to read from `marginElement` (defaults to `paddingBottom`; use `paddingTop` when `paddingBottom` includes `env(safe-area-inset-bottom)`). */
  readonly marginProperty?: 'paddingBottom' | 'paddingTop';
  /** When true, also reads computed CSS `top` of `stickyContainer` (or `element`) for sticky bars below the navbar. */
  readonly includeStickyTop?: boolean;
  /** Sticky ancestor container whose computed CSS `top` determines where the bar sticks. */
  readonly stickyContainer?: HTMLElement | null;
}

export interface ObserveViewportInsetOptions extends ObserveInsetOptions {
  /**
   * Optional leave-animation duration (ms) to delay clearing the inset when the element unmounts.
   * When set (> 0) and `prefers-reduced-motion` is not active, waits for `animationend` on the
   * leaving element or the timeout before stopping observation.
   */
  readonly leaveDurationMs?: number;
}

export const TOP_INSET_CSS_VAR = '--terraco-top-inset';
export const BOTTOM_INSET_CSS_VAR = '--terraco-bottom-inset';
export const CONSENT_BANNER_INSET_CSS_VAR = '--terraco-consent-banner-inset';
export const NAVBAR_HEIGHT_CSS_VAR = '--terraco-navbar-height';
export const CONSENT_BANNER_INSET_ID = 'consent-banner';
export const NAVBAR_INSET_ID = 'navbar';

interface ObservedTarget {
  readonly id: string;
  readonly edge: ViewportInsetEdge;
  readonly element: HTMLElement;
  readonly options: ObserveInsetOptions;
  readonly needsWindowResize: boolean;
  wasConnected: boolean;
}

interface MeasuredInset {
  readonly id: string;
  readonly edge: ViewportInsetEdge;
  readonly heightPx: number;
  readonly stickyOffsetPx?: number;
  readonly element: HTMLElement;
}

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
  private readonly observedTargets = new Map<string, ObservedTarget>();
  private readonly elementToIds = new Map<HTMLElement, Set<string>>();
  private readonly pendingMeasurements = new Map<string, number | undefined>();
  private resizeObserver: ResizeObserver | null = null;
  private measurementRafId: number | null = null;
  private windowResizeListenerAttached = false;
  private focusRafId: number | null = null;
  private lastSyncedTop: number | null = null;
  private lastSyncedBottom: number | null = null;
  private lastSyncedConsent: number | null = null;
  private lastSyncedNavbar: number | null = null;

  private readonly handleWindowResize = (): void => {
    for (const target of this.observedTargets.values()) {
      if (target.needsWindowResize) {
        this.queueMeasurement(target.id);
      }
    }
  };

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
    this.destroyRef.onDestroy(() => {
      this.teardownObservationResources();
    });
  }

  /** Registers or updates an overlay's occupied height on the given viewport edge. */
  register(
    id: string,
    edge: ViewportInsetEdge,
    heightPx: number,
    options?: RegisterInsetOptions,
  ): void {
    const current = this.entries();
    const next = new Map(current);
    const changed = this.applyEntryChange(next, id, edge, heightPx, options);
    if (!changed) {
      return;
    }

    this.entries.set(next);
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
   * Observes an overlay element with a shared ResizeObserver (with SSR-safe fallback) and
   * batches DOM measurements before CSS custom property writes inside requestAnimationFrame.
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

    const previousTarget = this.observedTargets.get(id);
    if (previousTarget) {
      this.detachObservedTarget(previousTarget);
    }

    const target: ObservedTarget = {
      id,
      edge,
      element,
      options,
      needsWindowResize: Boolean(options.includeStickyTop || options.marginElement),
      wasConnected: element.isConnected,
    };

    this.observedTargets.set(id, target);

    let elementIds = this.elementToIds.get(element);
    const isNewElement = !elementIds;
    if (!elementIds) {
      elementIds = new Set<string>();
      this.elementToIds.set(element, elementIds);
    }
    elementIds.add(id);

    const observer = this.ensureResizeObserver();
    if (observer && isNewElement) {
      observer.observe(element);
    }

    this.syncWindowResizeListener();
    this.queueMeasurement(id);

    let cleanedUp = false;
    return () => {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      if (this.observedTargets.get(id) === target) {
        this.detachObservedTarget(target);
      }
      this.unregister(id);
    };
  }

  private applyEntryChange(
    map: Map<string, ViewportInsetEntry>,
    id: string,
    edge: ViewportInsetEdge,
    heightPx: number,
    options?: RegisterInsetOptions,
  ): boolean {
    const normalizedHeight = normalizePx(heightPx);
    const normalizedStickyOffset =
      options?.stickyOffsetPx !== undefined ? normalizePx(options.stickyOffsetPx) : undefined;
    const element = options?.element ?? null;

    const existing = map.get(id);
    if (normalizedHeight <= 0) {
      if (!existing) {
        return false;
      }
      map.delete(id);
      return true;
    }

    if (
      existing &&
      existing.edge === edge &&
      existing.heightPx === normalizedHeight &&
      existing.stickyOffsetPx === normalizedStickyOffset &&
      existing.element === element
    ) {
      return false;
    }

    map.set(id, {
      id,
      edge,
      heightPx: normalizedHeight,
      stickyOffsetPx: normalizedStickyOffset,
      element,
    });
    return true;
  }

  private ensureResizeObserver(): ResizeObserver | null {
    if (this.resizeObserver || typeof ResizeObserver === 'undefined') {
      return this.resizeObserver;
    }

    this.resizeObserver = new ResizeObserver((observerEntries) => {
      for (const entry of observerEntries) {
        const targetIds = this.elementToIds.get(entry.target as HTMLElement);
        if (!targetIds) {
          continue;
        }
        const blockSize = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        for (const targetId of targetIds) {
          this.queueMeasurement(targetId, blockSize);
        }
      }
    });

    return this.resizeObserver;
  }

  private detachObservedTarget(target: ObservedTarget): void {
    this.observedTargets.delete(target.id);
    this.pendingMeasurements.delete(target.id);

    const elementIds = this.elementToIds.get(target.element);
    if (elementIds) {
      elementIds.delete(target.id);
      if (elementIds.size === 0) {
        this.elementToIds.delete(target.element);
        this.resizeObserver?.unobserve(target.element);
      }
    }

    if (this.observedTargets.size === 0 && this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.pendingMeasurements.size === 0) {
      this.cancelScheduledMeasurementFlush();
    }

    this.syncWindowResizeListener();
  }

  private syncWindowResizeListener(): void {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    let needsListener = false;
    for (const target of this.observedTargets.values()) {
      if (target.needsWindowResize) {
        needsListener = true;
        break;
      }
    }

    if (needsListener && !this.windowResizeListenerAttached) {
      win.addEventListener('resize', this.handleWindowResize, { passive: true });
      this.windowResizeListenerAttached = true;
    } else if (!needsListener && this.windowResizeListenerAttached) {
      win.removeEventListener('resize', this.handleWindowResize);
      this.windowResizeListenerAttached = false;
    }
  }

  private queueMeasurement(id: string, observedBlockSize?: number): void {
    if (!this.observedTargets.has(id)) {
      return;
    }

    if (observedBlockSize !== undefined) {
      this.pendingMeasurements.set(id, observedBlockSize);
    } else if (!this.pendingMeasurements.has(id)) {
      this.pendingMeasurements.set(id, undefined);
    }

    this.scheduleMeasurementFlush();
  }

  private scheduleMeasurementFlush(): void {
    if (this.pendingMeasurements.size === 0 || this.measurementRafId !== null) {
      return;
    }

    const win = this.document.defaultView;
    if (win && typeof win.requestAnimationFrame === 'function') {
      this.measurementRafId = win.requestAnimationFrame(() => {
        this.measurementRafId = null;
        this.flushMeasurements();
      });
      return;
    }

    this.flushMeasurements();
  }

  private cancelScheduledMeasurementFlush(): void {
    if (this.measurementRafId === null) {
      return;
    }

    const win = this.document.defaultView;
    if (win && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(this.measurementRafId);
    }
    this.measurementRafId = null;
  }

  private flushMeasurements(): void {
    if (this.pendingMeasurements.size === 0) {
      return;
    }

    const batch = Array.from(this.pendingMeasurements.entries());
    this.pendingMeasurements.clear();

    const win = this.document.defaultView;
    const measurements: MeasuredInset[] = [];

    // Phase 1: Batch all DOM geometry and computed style reads before mutating :root CSS variables.
    for (const [id, observedBlockSize] of batch) {
      const target = this.observedTargets.get(id);
      if (!target) {
        continue;
      }

      if (target.wasConnected && !target.element.isConnected) {
        continue;
      }
      if (!target.wasConnected && target.element.isConnected) {
        target.wasConnected = true;
      }

      const rawHeight =
        observedBlockSize && observedBlockSize > 0
          ? observedBlockSize
          : target.element.offsetHeight || target.element.getBoundingClientRect().height;
      const baseHeight = rawHeight > 0 ? rawHeight : (target.options.fallbackHeightPx ?? 0);

      let marginPx = target.options.extraMarginPx ?? 0;
      if (target.options.marginElement && win) {
        const marginProperty = target.options.marginProperty ?? 'paddingBottom';
        const computedMargin = Number.parseFloat(
          win.getComputedStyle(target.options.marginElement)[marginProperty],
        );
        if (Number.isFinite(computedMargin) && computedMargin > 0) {
          marginPx += computedMargin;
        }
      }

      let stickyOffsetPx: number | undefined;
      if (target.options.includeStickyTop && win) {
        const stickyTarget = target.options.stickyContainer ?? target.element;
        const computedTop = Number.parseFloat(win.getComputedStyle(stickyTarget).top);
        if (Number.isFinite(computedTop) && computedTop > 0) {
          stickyOffsetPx = computedTop;
        }
      }

      measurements.push({
        id: target.id,
        edge: target.edge,
        heightPx: baseHeight + marginPx,
        stickyOffsetPx,
        element: target.element,
      });
    }

    if (measurements.length === 0) {
      return;
    }

    // Phase 2: Commit signal updates once and flush :root CSS custom properties once.
    const previousNavbar = this.lastSyncedNavbar;
    const next = new Map(this.entries());
    let changed = false;

    for (const measurement of measurements) {
      if (
        this.applyEntryChange(next, measurement.id, measurement.edge, measurement.heightPx, {
          stickyOffsetPx: measurement.stickyOffsetPx,
          element: measurement.element,
        })
      ) {
        changed = true;
      }
    }

    if (!changed) {
      return;
    }

    this.entries.set(next);
    this.syncCssVariables();

    // If --terraco-navbar-height changed, re-measure sticky top bars on the next frame
    // instead of forcing a same-frame synchronous reflow.
    if (this.lastSyncedNavbar !== previousNavbar) {
      for (const target of this.observedTargets.values()) {
        if (target.options.includeStickyTop) {
          this.pendingMeasurements.set(target.id, undefined);
        }
      }
      if (this.pendingMeasurements.size > 0) {
        this.scheduleMeasurementFlush();
      }
    }
  }

  private teardownObservationResources(): void {
    this.cancelScheduledMeasurementFlush();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    const win = this.document.defaultView;
    if (this.windowResizeListenerAttached && win) {
      win.removeEventListener('resize', this.handleWindowResize);
      this.windowResizeListenerAttached = false;
    }

    this.observedTargets.clear();
    this.elementToIds.clear();
    this.pendingMeasurements.clear();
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
    for (const observed of this.observedTargets.values()) {
      if (observed.element.contains(target)) {
        return true;
      }
    }
    return false;
  }

  private ensureFocusedElementUnobscured(target: HTMLElement, win: Window): void {
    if (!target.isConnected) {
      return;
    }

    if (this.isInsideRegisteredOverlay(target) || target.closest('dialog[open]')) {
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

/**
 * Injection-context helper that reactively observes a conditional overlay element via
 * `ViewportInsetsService.observeElement`, tracking element identity across renders and
 * cleaning up on hide, element swap, or component destroy.
 */
export function observeViewportInset(
  id: string,
  edge: ViewportInsetEdge,
  getElement: () => HTMLElement | null,
  options: ObserveViewportInsetOptions | (() => ObserveViewportInsetOptions) = {},
): void {
  const viewportInsets = inject(ViewportInsetsService);
  const platformId = inject(PLATFORM_ID);
  const destroyRef = inject(DestroyRef);
  const document = inject(DOCUMENT);

  let stopObserving: (() => void) | null = null;
  let observedElement: HTMLElement | null = null;
  let cancelPendingTeardown: (() => void) | null = null;

  const cancelScheduledTeardown = (): void => {
    cancelPendingTeardown?.();
    cancelPendingTeardown = null;
  };

  const clearObservation = (): void => {
    cancelScheduledTeardown();
    stopObserving?.();
    stopObserving = null;
    observedElement = null;
  };

  const resolveOptions = (): ObserveViewportInsetOptions =>
    typeof options === 'function' ? options() : options;

  const scheduleTeardown = (leaveDurationMs: number): void => {
    if (!stopObserving) {
      return;
    }

    const win = document.defaultView;
    if (!isPlatformBrowser(platformId) || !win || prefersReducedMotion(win)) {
      clearObservation();
      return;
    }

    if (cancelPendingTeardown) {
      return;
    }

    const leavingElement = observedElement;
    const finish = (): void => {
      clearObservation();
    };

    const handleAnimationEnd = (event: Event): void => {
      if (event.target === leavingElement) {
        finish();
      }
    };

    leavingElement?.addEventListener('animationend', handleAnimationEnd);
    const timerId = win.setTimeout(finish, leaveDurationMs);

    cancelPendingTeardown = () => {
      leavingElement?.removeEventListener('animationend', handleAnimationEnd);
      win.clearTimeout(timerId);
    };
  };

  afterRenderEffect(() => {
    const element = getElement();

    if (element && isPlatformBrowser(platformId)) {
      cancelScheduledTeardown();

      if (observedElement !== element) {
        stopObserving?.();
        observedElement = element;
        stopObserving = viewportInsets.observeElement(id, edge, element, resolveOptions());
      }
    } else {
      const leaveDurationMs = resolveOptions().leaveDurationMs ?? 0;
      if (leaveDurationMs > 0) {
        scheduleTeardown(leaveDurationMs);
      } else {
        clearObservation();
      }
    }
  });

  destroyRef.onDestroy(() => {
    clearObservation();
  });
}
