import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

const DEFAULT_HYDRATION_TIMEOUT_MS = 1000;
const DEFAULT_VIEW_TRANSITION_TIMEOUT_MS = 1000;
const DEFAULT_SCROLL_SETTLE_THRESHOLD_PX = 28;

const NATIVELY_FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
].join(', ');

export interface PendingViewTransition {
  readonly finished: Promise<void>;
}

export interface SectionJumpOptions {
  /** Fallback route navigated to when the target ID is not present in the DOM. */
  readonly fallbackRoute?: string | readonly unknown[] | null;
  /** Sticky header / pill bar offset in pixels (or a lazy resolver). */
  readonly offset?: number | (() => number) | null;
  /** Optional settle delay (ms) to re-align scroll after smooth scroll / layout shift. */
  readonly settleDelayMs?: number;
  /** Bounded timeout (ms) when waiting for a deferred `@defer` target to hydrate. */
  readonly hydrationTimeoutMs?: number;
}

function normalizeTargetId(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  const trimmed = raw.trim();
  return trimmed.startsWith('#') ? trimmed.slice(1).trim() : trimmed;
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Centralized focus management for in-page section jumps and SPA route transitions.
 *
 * Ensures WCAG 2.2 SC 2.4.3 (Focus Order), SC 2.4.7 (Focus Visible),
 * SC 2.4.11 (Focus Not Obscured Minimum), and SC 4.1.3 (Status Messages)
 * while staying SSR-safe and zoneless-compatible.
 */
@Injectable({ providedIn: 'root' })
export class FocusNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly _routeAnnouncement = signal('');
  readonly routeAnnouncement = this._routeAnnouncement.asReadonly();

  private hasCompletedInitialNavigation = false;
  private lastPathname: string | null = null;
  private lastFragment: string | null = null;
  private navigationSequence = 0;

  private activeViewTransition: PendingViewTransition | null = null;
  private pendingHydrationObserver: MutationObserver | null = null;
  private pendingHydrationTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingScrollSettleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAnnouncementTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (!this.isBrowser) {
      return;
    }

    this.destroyRef.onDestroy(() => {
      this.cancelPendingJump();
      this.clearAnnouncementTimer();
      this.navigationSequence++;
    });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.handleNavigationEnd(event);
      });
  }

  /**
   * Registers an active router view transition so SPA route focus waits for
   * the transition to finish (bounded by a timeout) before focusing the new view.
   */
  registerViewTransition(transition: PendingViewTransition): void {
    if (!this.isBrowser) {
      return;
    }
    this.activeViewTransition = transition;
    void transition.finished
      .catch(() => undefined)
      .finally(() => {
        if (this.activeViewTransition === transition) {
          this.activeViewTransition = null;
        }
      });
  }

  /**
   * Scrolls to an in-page section target and moves keyboard focus safely.
   * Handles sticky offsets, `prefers-reduced-motion`, fallback routes, and
   * deferred `@defer (on viewport)` placeholders marked with `aria-hidden="true"`.
   */
  jumpToTarget(targetId: string, options?: SectionJumpOptions): boolean {
    if (!this.isBrowser) {
      return false;
    }

    this.cancelPendingJump();

    const cleanId = normalizeTargetId(targetId);
    if (!cleanId) {
      return false;
    }

    const visibleTarget = this.findVisibleElementById(cleanId);
    const initialTarget = visibleTarget ?? this.document.getElementById(cleanId);

    if (!initialTarget) {
      if (options?.fallbackRoute) {
        const commands = Array.isArray(options.fallbackRoute)
          ? [...options.fallbackRoute]
          : [options.fallbackRoute];
        void this.router.navigate(commands);
      }
      return false;
    }

    const resolvedOffset = this.resolveOffset(options?.offset);
    const reducedMotion = this.prefersReducedMotion();

    this.scrollElementIntoPosition(initialTarget, resolvedOffset, !reducedMotion);

    if (options?.settleDelayMs && options.settleDelayMs > 0 && resolvedOffset !== null) {
      this.pendingScrollSettleTimer = setTimeout(() => {
        this.pendingScrollSettleTimer = null;
        const freshTarget =
          this.findVisibleElementById(cleanId) ?? this.document.getElementById(cleanId);
        if (!freshTarget) {
          return;
        }
        const currentTop = freshTarget.getBoundingClientRect().top;
        if (Math.abs(currentTop - resolvedOffset) > DEFAULT_SCROLL_SETTLE_THRESHOLD_PX) {
          this.scrollElementIntoPosition(freshTarget, resolvedOffset, false);
        }
      }, options.settleDelayMs);
    }

    if (visibleTarget) {
      this.focusElement(visibleTarget);
      return true;
    }

    // Target currently exists only as an `aria-hidden="true"` placeholder (e.g. `@defer`).
    // Never focus the placeholder; wait for the hydrated visible element with bounded timeout.
    const timeoutMs = options?.hydrationTimeoutMs ?? DEFAULT_HYDRATION_TIMEOUT_MS;
    this.waitForHydratedTarget(cleanId, timeoutMs, (hydratedEl) => {
      if (resolvedOffset !== null) {
        const currentTop = hydratedEl.getBoundingClientRect().top;
        if (Math.abs(currentTop - resolvedOffset) > DEFAULT_SCROLL_SETTLE_THRESHOLD_PX) {
          this.scrollElementIntoPosition(hydratedEl, resolvedOffset, false);
        }
      }
      this.focusElement(hydratedEl);
    });

    return true;
  }

  /**
   * Moves programmatic focus to `element` using `focus({ preventScroll: true })`,
   * adding `tabindex="-1"` only when the element is not natively focusable and
   * does not already have a `tabindex` attribute. Never focuses `aria-hidden="true"` elements.
   */
  focusElement(element: HTMLElement | null): boolean {
    if (!this.isBrowser || !element || this.isAriaHidden(element)) {
      return false;
    }

    if (!this.isNativelyFocusable(element) && !element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }

    try {
      element.focus({ preventScroll: true });
    } catch {
      element.focus();
    }

    return true;
  }

  private handleNavigationEnd(event: NavigationEnd): void {
    const { pathname, fragment } = this.parseUrlPathAndFragment(event.urlAfterRedirects);

    if (!this.hasCompletedInitialNavigation) {
      this.hasCompletedInitialNavigation = true;
      this.lastPathname = pathname;
      this.lastFragment = fragment;
      return;
    }

    const prevPathname = this.lastPathname;
    const prevFragment = this.lastFragment;
    this.lastPathname = pathname;
    this.lastFragment = fragment;

    // Skip query-parameter-only updates on the same path (e.g. `/lancamentos` filters).
    if (pathname === prevPathname) {
      if (fragment && fragment !== prevFragment) {
        const seq = ++this.navigationSequence;
        void this.waitForViewReady().then(() => {
          if (seq !== this.navigationSequence) {
            return;
          }
          this.focusRouteFragmentOrFallback(fragment, false);
        });
      }
      return;
    }

    const seq = ++this.navigationSequence;
    void this.waitForViewReady().then(() => {
      if (seq !== this.navigationSequence) {
        return;
      }

      if (fragment) {
        this.focusRouteFragmentOrFallback(fragment, true);
      } else {
        this.focusRouteHeadingOrMain();
      }

      this.announceCurrentTitle();
    });
  }

  private parseUrlPathAndFragment(url: string): { pathname: string; fragment: string | null } {
    try {
      const tree = this.router.parseUrl(url);
      const primary = tree.root.children['primary'];
      const segments = primary ? primary.segments.map((segment) => segment.path) : [];
      return {
        pathname: '/' + segments.join('/'),
        fragment: tree.fragment ?? null,
      };
    } catch {
      const [beforeHash, hash] = url.split('#');
      const [pathPart] = (beforeHash ?? '').split('?');
      return {
        pathname: pathPart || '/',
        fragment: hash || null,
      };
    }
  }

  private async waitForViewReady(): Promise<void> {
    const pendingTransition = this.activeViewTransition;
    if (pendingTransition) {
      await Promise.race([
        pendingTransition.finished.catch(() => undefined),
        new Promise<void>((resolve) => {
          setTimeout(resolve, DEFAULT_VIEW_TRANSITION_TIMEOUT_MS);
        }),
      ]);
    }

    await this.nextRenderTick();
  }

  private nextRenderTick(): Promise<void> {
    const win = this.document.defaultView;
    return new Promise<void>((resolve) => {
      if (win && typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(() => {
          setTimeout(resolve, 0);
        });
      } else {
        setTimeout(resolve, 0);
      }
    });
  }

  private focusRouteFragmentOrFallback(fragment: string, fallbackToPageHeading: boolean): void {
    const cleanId = normalizeTargetId(fragment);
    if (!cleanId) {
      if (fallbackToPageHeading) {
        this.focusRouteHeadingOrMain();
      }
      return;
    }

    const visibleTarget = this.findVisibleElementById(cleanId);
    if (visibleTarget) {
      this.focusElement(visibleTarget);
      return;
    }

    const placeholder = this.document.getElementById(cleanId);
    if (placeholder && this.isAriaHidden(placeholder)) {
      this.cancelPendingJump();
      this.waitForHydratedTarget(
        cleanId,
        DEFAULT_HYDRATION_TIMEOUT_MS,
        (hydratedEl) => {
          this.focusElement(hydratedEl);
        },
        () => {
          if (fallbackToPageHeading) {
            this.focusRouteHeadingOrMain();
          }
        },
      );
      return;
    }

    if (fallbackToPageHeading) {
      this.focusRouteHeadingOrMain();
    }
  }

  private focusRouteHeadingOrMain(): boolean {
    const heading = this.findVisiblePageHeading();
    if (heading) {
      return this.focusElement(heading);
    }

    const main = this.document.querySelector<HTMLElement>('main');
    if (main && !this.isAriaHidden(main)) {
      return this.focusElement(main);
    }

    return false;
  }

  private findVisiblePageHeading(): HTMLElement | null {
    const mainHeadings = Array.from(this.document.querySelectorAll<HTMLElement>('main h1'));
    const visibleMainHeading = mainHeadings.find((el) => this.isElementVisibleForFocus(el));
    if (visibleMainHeading) {
      return visibleMainHeading;
    }

    const allHeadings = Array.from(this.document.querySelectorAll<HTMLElement>('h1'));
    return allHeadings.find((el) => this.isElementVisibleForFocus(el)) ?? null;
  }

  private announceCurrentTitle(): void {
    const resolvedTitle = this.document.title.trim();
    if (!resolvedTitle) {
      return;
    }

    this.clearAnnouncementTimer();
    // Clear first so screen readers announce reliably without duplicate speech.
    this._routeAnnouncement.set('');
    this.pendingAnnouncementTimer = setTimeout(() => {
      this.pendingAnnouncementTimer = null;
      this._routeAnnouncement.set(resolvedTitle);
    }, 0);
  }

  private findVisibleElementById(id: string): HTMLElement | null {
    const direct = this.document.getElementById(id);
    if (direct && !this.isAriaHidden(direct)) {
      return direct;
    }

    const escaped = escapeAttributeValue(id);
    const matches = Array.from(this.document.querySelectorAll<HTMLElement>(`[id="${escaped}"]`));
    return matches.find((el) => !this.isAriaHidden(el)) ?? null;
  }

  private waitForHydratedTarget(
    id: string,
    timeoutMs: number,
    onFound: (element: HTMLElement) => void,
    onTimeout?: () => void,
  ): void {
    const checkNow = (): boolean => {
      const hydrated = this.findVisibleElementById(id);
      if (!hydrated) {
        return false;
      }
      this.clearHydrationWatch();
      onFound(hydrated);
      return true;
    };

    if (checkNow()) {
      return;
    }

    const root = this.document.body;
    if (root && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        checkNow();
      });
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['id', 'aria-hidden'],
      });
      this.pendingHydrationObserver = observer;
    }

    this.pendingHydrationTimer = setTimeout(() => {
      const found = checkNow();
      if (!found) {
        this.clearHydrationWatch();
        onTimeout?.();
      }
    }, timeoutMs);
  }

  private scrollElementIntoPosition(
    element: HTMLElement,
    stickyOffset: number | null,
    smooth: boolean,
  ): void {
    const win = this.document.defaultView;
    const behavior: ScrollBehavior = smooth ? 'smooth' : 'auto';

    if (stickyOffset !== null && win && typeof win.scrollTo === 'function') {
      const top = element.getBoundingClientRect().top + win.scrollY - stickyOffset;
      win.scrollTo({
        top: Math.max(0, top),
        behavior,
      });
      return;
    }

    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({
        behavior,
        block: 'start',
      });
    }
  }

  private resolveOffset(offset: SectionJumpOptions['offset']): number | null {
    if (offset === null || offset === undefined) {
      return null;
    }
    const value = typeof offset === 'function' ? offset() : offset;
    return Number.isFinite(value) ? value : null;
  }

  private prefersReducedMotion(): boolean {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return false;
    }
    return Boolean(win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  private isAriaHidden(element: HTMLElement): boolean {
    if (element.getAttribute('aria-hidden') === 'true') {
      return true;
    }
    return element.closest('[aria-hidden="true"]') !== null;
  }

  private isElementVisibleForFocus(element: HTMLElement): boolean {
    if (this.isAriaHidden(element) || element.hidden || element.closest('[hidden]') !== null) {
      return false;
    }

    const win = this.document.defaultView;
    if (win && typeof win.getComputedStyle === 'function') {
      const style = win.getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }

    return true;
  }

  private isNativelyFocusable(element: HTMLElement): boolean {
    return element.matches(NATIVELY_FOCUSABLE_SELECTOR);
  }

  private cancelPendingJump(): void {
    this.clearHydrationWatch();
    if (this.pendingScrollSettleTimer !== null) {
      clearTimeout(this.pendingScrollSettleTimer);
      this.pendingScrollSettleTimer = null;
    }
  }

  private clearHydrationWatch(): void {
    if (this.pendingHydrationObserver !== null) {
      this.pendingHydrationObserver.disconnect();
      this.pendingHydrationObserver = null;
    }
    if (this.pendingHydrationTimer !== null) {
      clearTimeout(this.pendingHydrationTimer);
      this.pendingHydrationTimer = null;
    }
  }

  private clearAnnouncementTimer(): void {
    if (this.pendingAnnouncementTimer !== null) {
      clearTimeout(this.pendingAnnouncementTimer);
      this.pendingAnnouncementTimer = null;
    }
  }
}
