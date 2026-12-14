import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

export interface AnchorScrollOptions {
  /** Optional root container to scope the element lookup before falling back to document. */
  readonly root?: ParentNode | null;
  /** Optional fixed/sticky header offset in pixels; when provided, uses window.scrollTo. */
  readonly offsetPx?: number;
  /** Explicit scroll behavior override; defaults to reduced-motion-aware smooth/auto. */
  readonly behavior?: ScrollBehavior;
  /** Whether to move keyboard focus to the target element (defaults to true). */
  readonly focus?: boolean;
}

/**
 * Shared SSR-safe helper for intra-page anchor scrolling and accessible focus management.
 * Respects `prefers-reduced-motion`, ensures non-focusable landmark targets receive
 * `tabindex="-1"` when needed, and moves focus without fighting smooth scrolling.
 */
@Injectable({ providedIn: 'root' })
export class AnchorNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  prefersReducedMotion(): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    return Boolean(
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    );
  }

  resolveTarget(targetId: string, root?: ParentNode | null): HTMLElement | null {
    if (!isPlatformBrowser(this.platformId) || !targetId) {
      return null;
    }

    if (root) {
      const scoped = root.querySelector<HTMLElement>(`#${targetId}`);
      if (scoped) {
        return scoped;
      }
    }

    return this.document.getElementById(targetId);
  }

  focusTarget(target: HTMLElement): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }

    if (typeof target.focus === 'function') {
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    }
  }

  scrollToAnchor(targetId: string, options: AnchorScrollOptions = {}): HTMLElement | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    const target = this.resolveTarget(targetId, options.root);
    if (!target) {
      return null;
    }

    const behavior: ScrollBehavior =
      options.behavior ?? (this.prefersReducedMotion() ? 'auto' : 'smooth');

    if (typeof options.offsetPx === 'number') {
      const win = this.document.defaultView;
      if (win) {
        const top = target.getBoundingClientRect().top + win.scrollY - options.offsetPx;
        win.scrollTo({
          top: Math.max(0, top),
          behavior,
        });
      }
    } else if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        behavior,
        block: 'start',
      });
    }

    if (options.focus !== false) {
      this.focusTarget(target);
    }

    return target;
  }
}
