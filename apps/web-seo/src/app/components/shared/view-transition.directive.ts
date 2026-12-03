import { isPlatformBrowser } from '@angular/common';
import {
  Directive,
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';

export type ViewTransitionKind =
  | 'launch-image'
  | 'launch-title'
  | 'bairro-title'
  | 'page-heading'
  | 'botanical-arch'
  | 'search-bar';

const STATIC_NAMES: Partial<Record<ViewTransitionKind, string>> = {
  'page-heading': 'terraco-page-heading',
  'botanical-arch': 'terraco-botanical-arch',
  'search-bar': 'terraco-search-bar',
};

const DETAIL_SLUG_PATTERN = /^\/(?:lancamentos|bairros)\/([^/?#]+)/;

function extractDetailSlug(url: string): string | null {
  const match = DETAIL_SLUG_PATTERN.exec(url);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

@Injectable({ providedIn: 'root' })
export class ViewTransitionStateService {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly activeSlug = signal<string | null>(null);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        const targetSlug = extractDetailSlug(event.url);
        const currentSlug = extractDetailSlug(this.router.url);
        this.activeSlug.set(targetSlug ?? currentSlug);
      }
    });
  }

  activate(slug: string | null | undefined): void {
    const trimmed = slug?.trim();
    if (trimmed) {
      this.activeSlug.set(trimmed);
    }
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

  protected readonly transitionName = computed(() => {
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
    if (!STATIC_NAMES[this.kind()]) {
      this.state.activate(this.slug());
    }
  }
}
