import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { prefersReducedMotion } from './motion.utils';

/**
 * Reveals below-the-fold elements smoothly on scroll in the browser while
 * keeping SSR/prerendered HTML immediately visible for SEO and crawlers.
 */
@Directive({
  selector: '[appScrollReveal]',
  host: {
    '(focusin)': 'onFocusIn()',
  },
})
export class ScrollRevealDirective {
  readonly revealDelayMs = input<number>(0);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private observer: IntersectionObserver | null = null;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.destroyRef.onDestroy(() => {
      this.observer?.disconnect();
      this.observer = null;
    });

    afterNextRender(() => {
      const node = this.el.nativeElement;
      const reducedMotion = prefersReducedMotion();

      if (reducedMotion || typeof IntersectionObserver === 'undefined') {
        return;
      }

      if (
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('(animation-timeline: view()) and (animation-range: entry)')
      ) {
        const delay = this.revealDelayMs();
        if (Number.isFinite(delay) && delay > 0) {
          const offsetPct = Math.min(24, Math.max(1, Math.round(delay / 15)));
          const endPct = Math.min(60, 28 + offsetPct);
          node.style.setProperty('--terraco-reveal-start', `${offsetPct}%`);
          node.style.setProperty('--terraco-reveal-end', `${endPct}%`);
        }
        return;
      }

      if (node.getBoundingClientRect().top < window.innerHeight * 0.96) {
        return;
      }

      node.classList.add('terraco-scroll-pending');

      this.observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) {
            return;
          }

          const delay = this.revealDelayMs();
          if (delay > 0) {
            node.style.transitionDelay = `${delay}ms`;
          }

          node.classList.remove('terraco-scroll-pending');
          node.classList.add('terraco-scroll-visible');
          this.observer?.disconnect();
          this.observer = null;
        },
        {
          threshold: 0.08,
          rootMargin: '0px 0px -24px 0px',
        },
      );

      this.observer.observe(node);
    });
  }

  onFocusIn(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const node = this.el.nativeElement;
    node.classList.remove('terraco-scroll-pending');
    node.classList.add('terraco-scroll-visible');
    this.observer?.disconnect();
    this.observer = null;
  }
}
