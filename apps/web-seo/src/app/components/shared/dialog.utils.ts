/**
 * Feature-detects native `<dialog closedby="...">` support so callers only run
 * the pointerdown/pointerup light-dismiss fallback when native support is absent.
 */
export function supportsDialogClosedBy(): boolean {
  return typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
}

/**
 * Returns true when an element currently has a non-zero CSS transition duration
 * and the browser supports discrete transitions (`transition-behavior: allow-discrete`).
 * Used to keep dialog inner content mounted during CSS exit transitions while
 * unmounting synchronously under `prefers-reduced-motion: reduce` or jsdom.
 */
export function hasActiveCssTransition(element: HTMLElement | null | undefined): boolean {
  if (!element || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return false;
  }
  if (typeof CSS === 'undefined' || !CSS.supports('transition-behavior', 'allow-discrete')) {
    return false;
  }
  const durations = window.getComputedStyle(element).transitionDuration.split(',');
  return durations.some((value) => Number.parseFloat(value) > 0);
}

/**
 * Returns true when a pointer event occurred outside the element's bounding box.
 * Used as a fallback for `<dialog closedby="any">` where padding/gap clicks
 * still target the `<dialog>` element itself.
 */
export function isPointerOutsideElement(event: PointerEvent, element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export interface RestoreFocusOptions {
  readonly preventScroll?: boolean;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isFocusableTarget(element: HTMLElement | null | undefined): element is HTMLElement {
  if (!element || typeof document === 'undefined') {
    return false;
  }
  if (!element.isConnected || element === document.body || element === document.documentElement) {
    return false;
  }
  if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') {
    return false;
  }
  if (element.closest('[inert], [hidden]')) {
    return false;
  }
  return true;
}

/**
 * Returns true when the element is an editable form control or contenteditable target
 * where single-key shortcuts should not be hijacked.
 */
export function isEditableElement(element: Element | null | undefined): boolean {
  if (!element) {
    return false;
  }
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    return true;
  }
  if (element instanceof HTMLElement) {
    if (element.isContentEditable) return true;
    const contentEditable = element.getAttribute('contenteditable');
    if (contentEditable === '' || contentEditable === 'true') return true;
  }
  return false;
}

/**
 * Captures the currently focused HTMLElement in browser environments.
 */
export function captureActiveElement(): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const active = document.activeElement;
  return active instanceof HTMLElement ? active : null;
}

/**
 * Resolves a safe page-level focus fallback (`<main>` or the skip link) so focus
 * never drops to `document.body` when an overlay or trigger unmounts.
 */
export function getPageFocusFallback(): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const main = document.querySelector<HTMLElement>('main');
  if (main) {
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
    }
    return main;
  }
  return document.querySelector<HTMLElement>('.skip-link, a[href^="#"]');
}

/**
 * Restores focus to a connected target element, falling back to an optional
 * fallback element/getter or a safe page landmark (`<main>` or `.skip-link`).
 */
export function restoreFocus(
  target: HTMLElement | null | undefined,
  fallback?: HTMLElement | null | (() => HTMLElement | null),
  options?: RestoreFocusOptions,
): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  const resolvedFallback = typeof fallback === 'function' ? fallback() : fallback;
  const candidate = isFocusableTarget(target)
    ? target
    : isFocusableTarget(resolvedFallback)
      ? resolvedFallback
      : getPageFocusFallback();

  if (!candidate) {
    return false;
  }

  candidate.focus({ preventScroll: options?.preventScroll ?? false });
  return true;
}

/**
 * Returns visible, tabbable elements inside `container` in DOM order.
 */
export function getFocusableElements(container: HTMLElement | null | undefined): HTMLElement[] {
  if (!container || typeof document === 'undefined') {
    return [];
  }

  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((element) => {
    if (!isFocusableTarget(element)) {
      return false;
    }
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }
    return true;
  });
}

/**
 * Cycles Tab and Shift+Tab focus within `container` without trapping Escape or
 * other keys (WCAG 2.2 SC 2.1.2 / Technique G21).
 */
export function trapFocusOnTab(
  event: KeyboardEvent,
  container: HTMLElement | null | undefined,
): boolean {
  if (event.key !== 'Tab' || !container || typeof document === 'undefined') {
    return false;
  }

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    event.preventDefault();
    container.focus();
    return true;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) {
    event.preventDefault();
    container.focus();
    return true;
  }
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  if (event.shiftKey) {
    if (!active || active === first || !container.contains(active)) {
      event.preventDefault();
      last.focus();
      return true;
    }
  } else if (!active || active === last || !container.contains(active)) {
    event.preventDefault();
    first.focus();
    return true;
  }

  return false;
}

/**
 * Moves focus to the adjacent remaining element after an item at `removedIndex`
 * is removed from a list, or delegates to `restoreFocus` with `fallback`.
 */
export function focusAdjacentOrFallback(
  elements: readonly HTMLElement[],
  removedIndex: number,
  fallback?: HTMLElement | null | (() => HTMLElement | null),
  options?: RestoreFocusOptions,
): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  const connected = elements.filter((element) => isFocusableTarget(element));
  if (connected.length > 0) {
    const safeIndex = Math.min(Math.max(removedIndex, 0), connected.length - 1);
    const target = connected[safeIndex];
    if (target) {
      target.focus({ preventScroll: options?.preventScroll ?? false });
      return true;
    }
  }

  return restoreFocus(null, fallback, options);
}
