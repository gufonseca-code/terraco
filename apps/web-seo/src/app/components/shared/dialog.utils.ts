const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface DialogBackdropDismissHandlers {
  onPointerDown(event: PointerEvent): void;
  onPointerUp(event: PointerEvent): void;
}

/**
 * Returns true when any native `<dialog open>` element is currently active in the document.
 */
export function hasOpenModalDialog(doc: Document | null | undefined): boolean {
  return Boolean(doc?.querySelector('dialog[open]'));
}

/**
 * Feature-detects native `<dialog closedby="...">` support so callers only run
 * the pointerdown/pointerup light-dismiss fallback when native support is absent.
 */
export function supportsDialogClosedBy(): boolean {
  return typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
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

/**
 * Creates stateful `pointerdown`/`pointerup` handlers that replicate
 * `<dialog closedby="any">` light-dismiss behavior when native `closedBy`
 * support is absent, ignoring drags that start or end inside the dialog.
 */
export function createDialogBackdropDismissHandlers(
  getDialog: () => HTMLDialogElement | null | undefined,
  onDismiss: () => void,
): DialogBackdropDismissHandlers {
  let pressedOutsideDialog = false;

  return {
    onPointerDown(event: PointerEvent): void {
      if (supportsDialogClosedBy()) {
        return;
      }
      const dialog = getDialog();
      pressedOutsideDialog = !!dialog && isPointerOutsideElement(event, dialog);
    },
    onPointerUp(event: PointerEvent): void {
      if (supportsDialogClosedBy()) {
        return;
      }
      const dialog = getDialog();
      const shouldDismiss =
        pressedOutsideDialog && !!dialog && isPointerOutsideElement(event, dialog);
      pressedOutsideDialog = false;
      if (shouldDismiss) {
        onDismiss();
      }
    },
  };
}

/**
 * Returns true when an element is connected to the document and eligible to receive focus.
 */
function isFocusableTarget(element: HTMLElement | null | undefined): element is HTMLElement {
  if (!element || !element.isConnected) {
    return false;
  }
  if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') {
    return false;
  }
  if (element.closest('[inert]')) {
    return false;
  }
  return true;
}

/**
 * Returns connected, focusable descendants inside a modal dialog container.
 */
export function getDialogFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) =>
    isFocusableTarget(el),
  );
}

/**
 * Opens a native `<dialog>` in the top layer via `showModal()` when not already open
 * and optionally moves focus to a deterministic initial target.
 */
export function openModalDialog(
  dialog: HTMLDialogElement | null | undefined,
  options?: { initialFocus?: HTMLElement | null },
): boolean {
  if (!dialog) {
    return false;
  }

  let opened = false;
  if (!dialog.open) {
    dialog.showModal();
    opened = true;
  }

  const initialFocus = options?.initialFocus;
  if (opened && isFocusableTarget(initialFocus)) {
    initialFocus.focus();
  }

  return opened;
}

/**
 * Closes an open native `<dialog>` cleanly.
 */
export function closeModalDialog(dialog: HTMLDialogElement | null | undefined): boolean {
  if (!dialog || !dialog.open) {
    return false;
  }
  dialog.close();
  return true;
}

/**
 * Resolves a deterministic page landmark (`#main-content` or `<main>`) to receive focus
 * when a dialog's original trigger has unmounted from the DOM.
 */
export function resolveFallbackLandmark(doc: Document | null | undefined): HTMLElement | null {
  if (!doc) {
    return null;
  }
  return doc.getElementById('main-content') ?? doc.querySelector<HTMLElement>('main');
}

/**
 * Restores focus to the primary trigger element if still connected and interactive,
 * otherwise falls back through the provided candidate targets in order.
 */
export function restoreDialogFocus(
  primary: HTMLElement | null | undefined,
  ...fallbacks: (HTMLElement | null | undefined)[]
): HTMLElement | null {
  const candidates = [primary, ...fallbacks];
  for (const candidate of candidates) {
    if (isFocusableTarget(candidate)) {
      candidate.focus();
      return candidate;
    }
  }
  return null;
}

/**
 * Hands off focus deterministically after an item at `removedIndex` is deleted:
 * focuses the next remaining item (now at `removedIndex`), or the previous remaining
 * item when the last entry was removed, or falls back through `fallbacks` when empty.
 */
export function handoffFocusAfterItemRemoval(
  remainingTargets: readonly (HTMLElement | null | undefined)[],
  removedIndex: number,
  ...fallbacks: (HTMLElement | null | undefined)[]
): HTMLElement | null {
  const liveTargets = remainingTargets.filter((el): el is HTMLElement => isFocusableTarget(el));
  if (liveTargets.length > 0) {
    const safeIndex = Number.isFinite(removedIndex) ? Math.max(0, Math.floor(removedIndex)) : 0;
    const target = liveTargets[Math.min(safeIndex, liveTargets.length - 1)];
    target.focus();
    return target;
  }

  return restoreDialogFocus(fallbacks[0], ...fallbacks.slice(1));
}
