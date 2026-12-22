import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Directive,
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';

export type ViewTransitionKind =
  'launch-image' | 'launch-title' | 'bairro-title' | 'botanical-arch' | 'search-bar';

const STATIC_NAMES: Partial<Record<ViewTransitionKind, string>> = {
  'botanical-arch': 'terraco-botanical-arch',
  'search-bar': 'terraco-search-bar',
};

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const DETAIL_SLUG_PATTERN = /^\/(?:lancamentos|bairros)\/([^/?#]+)/;

function extractDetailSlug(url: string): string | null {
  const match = DETAIL_SLUG_PATTERN.exec(url);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

type DocumentWithActiveViewTransition = Document & {
  activeViewTransition?: ViewTransition | null;
};

@Injectable({ providedIn: 'root' })
export class ViewTransitionStateService {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeSlug = signal<string | null>(null);
  readonly isDesktopViewport = signal(false);

  private activeTransition: ViewTransition | null = null;
  private navigationSeq = 0;

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const desktopMediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
      if (desktopMediaQuery) {
        this.isDesktopViewport.set(Boolean(desktopMediaQuery.matches));
        if (typeof desktopMediaQuery.addEventListener === 'function') {
          const onMediaChange = (event: MediaQueryListEvent): void => {
            this.isDesktopViewport.set(event.matches);
          };
          desktopMediaQuery.addEventListener('change', onMediaChange);
          this.destroyRef.onDestroy(() => {
            if (typeof desktopMediaQuery.removeEventListener === 'function') {
              desktopMediaQuery.removeEventListener('change', onMediaChange);
            }
          });
        }
      }
    }

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.navigationSeq += 1;
        const targetSlug = extractDetailSlug(event.url);
        const currentSlug = extractDetailSlug(this.router.url);
        this.activeSlug.set(targetSlug ?? currentSlug);
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.clearWhenTransitionSettles();
      }
    });
  }

  activate(slug: string | null | undefined): void {
    const trimmed = slug?.trim();
    if (trimmed) {
      this.navigationSeq += 1;
      this.activeSlug.set(trimmed);
    }
  }

  trackTransition(transition: ViewTransition | null | undefined): void {
    if (!transition) {
      return;
    }
    this.activeTransition = transition;
    void transition.finished
      .catch(() => undefined)
      .finally(() => {
        if (this.activeTransition === transition) {
          this.activeTransition = null;
        }
      });
  }

  private clearWhenTransitionSettles(): void {
    const seq = this.navigationSeq;
    const transition =
      this.activeTransition ??
      (this.document as DocumentWithActiveViewTransition).activeViewTransition ??
      null;

    if (transition?.finished) {
      void transition.finished
        .catch(() => undefined)
        .finally(() => {
          if (this.navigationSeq === seq) {
            this.activeSlug.set(null);
          }
        });
      return;
    }

    this.activeSlug.set(null);
  }
}

/**
 * Reusable directive assigning unique `view-transition-name` tokens across
 * routes so Angular `withViewTransitions()` smoothly repositions shared
 * elements without snapshotting off-screen list items.
 */
@Directive({
  selector: '[appViewTransition]',
  host: {
    '[style.view-transition-name]': 'transitionName()',
    '(pointerdown)': 'onActivate()',
    '(keydown.enter)': 'onActivate()',
  },
})
export class ViewTransitionDirective {
  private readonly state = inject(ViewTransitionStateService);

  readonly kind = input.required<ViewTransitionKind>({
    alias: 'appViewTransition',
  });
  readonly slug = input<string | null | undefined>(undefined, {
    alias: 'vtSlug',
  });
  readonly always = input<boolean>(false, {
    alias: 'vtActive',
  });
  readonly enabled = input<boolean>(true, {
    alias: 'vtEnabled',
  });

  protected readonly transitionName = computed(() => {
    if (!this.enabled()) {
      return null;
    }
    const kind = this.kind();
    const staticName = STATIC_NAMES[kind];
    if (staticName) {
      return staticName;
    }
    const itemSlug = this.slug()?.trim();
    if (!itemSlug) {
      return null;
    }
    if (this.always() || this.state.activeSlug() === itemSlug) {
      return `${kind}-${itemSlug}`;
    }
    return null;
  });

  protected onActivate(): void {
    if (!this.enabled()) {
      return;
    }
    if (!STATIC_NAMES[this.kind()]) {
      this.state.activate(this.slug());
    }
  }
}
