import { Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Computes the next focus index for vertical roving-focus keyboard navigation
 * (ArrowDown, ArrowUp, Home, End) across accordion or FAQ trigger buttons.
 */
export function resolveRovingFocusIndex(
  key: string,
  currentIndex: number,
  total: number,
): number | null {
  if (total <= 1 || currentIndex < 0 || currentIndex >= total) {
    return null;
  }

  if (key === 'ArrowDown') {
    return (currentIndex + 1) % total;
  }
  if (key === 'ArrowUp') {
    return (currentIndex - 1 + total) % total;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return total - 1;
  }

  return null;
}

/**
 * Provides WCAG-compliant roving keyboard focus (ArrowDown, ArrowUp, Home, End)
 * across FAQ/accordion trigger buttons within the host container.
 */
@Directive({
  selector: '[appFaqRovingFocus]',
  host: {
    '(keydown)': 'onKeydown($event)',
  },
})
export class FaqRovingFocusDirective {
  readonly triggerSelector = input<string>('button[aria-expanded]');

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  onKeydown(event: KeyboardEvent): void {
    const selector = this.triggerSelector();
    const target =
      event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(selector) : null;
    if (!target || !this.hostRef.nativeElement.contains(target)) {
      return;
    }

    const triggers = Array.from(this.hostRef.nativeElement.querySelectorAll<HTMLElement>(selector));
    const currentIndex = triggers.indexOf(target);
    const nextIndex = resolveRovingFocusIndex(event.key, currentIndex, triggers.length);

    if (nextIndex !== null) {
      event.preventDefault();
      triggers[nextIndex]?.focus();
    }
  }
}
