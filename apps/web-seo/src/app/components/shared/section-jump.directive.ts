import { Directive, ElementRef, inject, input } from '@angular/core';
import { FocusNavigationService } from '../../core/focus-navigation.service';

/**
 * Reusable anchor directive delegating in-page section jumps to
 * `FocusNavigationService.jumpToTarget` so keyboard focus follows visual scrolling.
 */
@Directive({
  selector: '[appSectionJump]',
  host: {
    '(click)': 'onClick($event)',
  },
})
export class SectionJumpDirective {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly focusNavigation = inject(FocusNavigationService);

  /** Target section ID (with or without leading `#`). Falls back to host `href` hash when omitted. */
  readonly targetId = input<string | null | undefined>(undefined, {
    alias: 'appSectionJump',
  });

  /** Optional route to navigate to when the target ID does not exist in the current DOM. */
  readonly fallbackRoute = input<string | readonly unknown[] | null | undefined>(undefined, {
    alias: 'appSectionJumpFallback',
  });

  /** Optional sticky header / pill bar offset in pixels (or a lazy resolver). */
  readonly offset = input<number | (() => number) | null | undefined>(undefined, {
    alias: 'appSectionJumpOffset',
  });

  protected onClick(event: MouseEvent): void {
    if (event.defaultPrevented) {
      return;
    }

    const resolvedId = this.resolveTargetId();
    if (!resolvedId) {
      return;
    }

    event.preventDefault();
    this.focusNavigation.jumpToTarget(resolvedId, {
      fallbackRoute: this.fallbackRoute(),
      offset: this.offset(),
    });
  }

  private resolveTargetId(): string {
    const explicit = this.targetId()?.trim();
    if (explicit) {
      return explicit.startsWith('#') ? explicit.slice(1).trim() : explicit;
    }

    const href = this.elementRef.nativeElement.getAttribute('href')?.trim();
    if (href && href.startsWith('#')) {
      return href.slice(1).trim();
    }

    return '';
  }
}
