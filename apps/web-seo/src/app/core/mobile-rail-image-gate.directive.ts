import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

export const MOBILE_RAIL_DESKTOP_BREAKPOINT_QUERY = '(min-width: 768px)';
const MOBILE_RAIL_PRELOAD_ROOT_MARGIN = '0px 160px 0px 160px';
const MOBILE_RAIL_INITIAL_INTERSECTION_THRESHOLD = 0.35;

/**
 * Defers off-screen card image activation (`idx > 0`) inside `.terraco-mobile-rail`
 * horizontal scroll containers until the card intersects horizontally (with a
 * preload margin once scrolling begins) or the viewport reaches `768px` (`md`).
 *
 * The first item (`idx === 0`) always renders immediately in SSR and browser views,
 * and all surrounding card HTML (links, headings, descriptions, skeleton geometry)
 * remains intact in SSR for SEO and zero CLS.
 */
@Directive({
  selector: '[appMobileRailGate]',
  exportAs: 'mobileRailGate',
})
export class MobileRailImageGateDirective {
  readonly railIndex = input<number>(0, { alias: 'appMobileRailGate' });

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly activated = signal<boolean>(false);

  readonly shouldLoad = computed<boolean>(() => this.railIndex() <= 0 || this.activated());

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    let initialObserver: IntersectionObserver | null = null;
    let preloadObserver: IntersectionObserver | null = null;
    let railElement: HTMLElement | null = null;
    let mediaQueryList: MediaQueryList | null = null;

    const cleanup = (): void => {
      initialObserver?.disconnect();
      initialObserver = null;
      preloadObserver?.disconnect();
      preloadObserver = null;
      if (railElement) {
        railElement.removeEventListener('scroll', onRailScroll);
        railElement = null;
      }
      if (mediaQueryList) {
        mediaQueryList.removeEventListener('change', onMediaChange);
        mediaQueryList = null;
      }
    };

    const activate = (): void => {
      if (this.activated()) {
        return;
      }
      this.activated.set(true);
      cleanup();
    };

    const onMediaChange = (event: MediaQueryListEvent): void => {
      if (event.matches) {
        activate();
      }
    };

    const startPreloadObserver = (node: HTMLElement, root: HTMLElement | null): void => {
      if (preloadObserver || this.activated()) {
        return;
      }
      initialObserver?.disconnect();
      initialObserver = null;

      preloadObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            activate();
          }
        },
        {
          root,
          rootMargin: MOBILE_RAIL_PRELOAD_ROOT_MARGIN,
          threshold: 0.01,
        },
      );
      preloadObserver.observe(node);
    };

    const onRailScroll = (): void => {
      if (!railElement || railElement.scrollLeft <= 0) {
        return;
      }
      const root = railElement;
      railElement.removeEventListener('scroll', onRailScroll);
      railElement = null;
      startPreloadObserver(this.el.nativeElement, root);
    };

    this.destroyRef.onDestroy(cleanup);

    afterNextRender(() => {
      if (this.shouldLoad()) {
        return;
      }

      if (typeof IntersectionObserver === 'undefined') {
        activate();
        return;
      }

      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        mediaQueryList = window.matchMedia(MOBILE_RAIL_DESKTOP_BREAKPOINT_QUERY);
        if (mediaQueryList.matches) {
          activate();
          return;
        }
        mediaQueryList.addEventListener('change', onMediaChange);
      } else if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        activate();
        return;
      }

      const node = this.el.nativeElement;
      const scrollContainer =
        node.closest<HTMLElement>('.terraco-mobile-rail, .terraco-no-scrollbar') ??
        node.parentElement;

      if (scrollContainer && scrollContainer.scrollLeft > 0) {
        startPreloadObserver(node, scrollContainer);
        return;
      }

      if (scrollContainer) {
        railElement = scrollContainer;
        railElement.addEventListener('scroll', onRailScroll, { passive: true });
      }

      initialObserver = new IntersectionObserver(
        (entries) => {
          if (
            entries.some(
              (entry) =>
                entry.isIntersecting &&
                entry.intersectionRatio >= MOBILE_RAIL_INITIAL_INTERSECTION_THRESHOLD,
            )
          ) {
            activate();
          }
        },
        {
          root: scrollContainer,
          threshold: MOBILE_RAIL_INITIAL_INTERSECTION_THRESHOLD,
        },
      );
      initialObserver.observe(node);
    });
  }
}
