const VIEWPORT_GUTTER_PX = 16;
const MENU_OFFSET_PX = 8;
const DEFAULT_MENU_WIDTH_PX = 216;

export interface PopoverPosition {
  readonly top: number;
  readonly left: number;
}

/**
 * Feature-detects native Popover API support (`showPopover` / `hidePopover`).
 */
export function hasNativePopoverSupport(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    typeof HTMLElement.prototype.showPopover === 'function' &&
    typeof HTMLElement.prototype.hidePopover === 'function'
  );
}

/**
 * Safely opens a native popover element when it is not already in the top layer.
 */
export function openNativePopover(element: HTMLElement): void {
  if (typeof element.showPopover !== 'function') {
    return;
  }
  try {
    if (!element.matches(':popover-open')) {
      element.showPopover();
    }
  } catch {
    // Ignore environments where popover activation is unsupported or detached.
  }
}

/**
 * Safely hides a native popover element when it is currently in the top layer.
 */
export function hideNativePopover(element: HTMLElement | null | undefined): void {
  if (!element || typeof element.hidePopover !== 'function') {
    return;
  }
  try {
    if (element.matches(':popover-open')) {
      element.hidePopover();
    }
  } catch {
    // Ignore if already closed or disconnected.
  }
}

/**
 * Computes fixed viewport coordinates for a top-layer popover menu anchored to
 * `triggerEl` and clamped within horizontal 16 px viewport gutters.
 */
export function applyFixedPopoverPosition(
  menuEl: HTMLElement,
  triggerEl: HTMLElement,
  win: Window,
  align: 'start' | 'end',
  placement: 'top' | 'bottom',
): PopoverPosition | null {
  if (win.innerWidth <= 0) {
    return null;
  }

  const triggerRect = triggerEl.getBoundingClientRect();
  const menuRect = menuEl.getBoundingClientRect();
  const menuWidth = menuRect.width || DEFAULT_MENU_WIDTH_PX;
  const menuHeight = menuRect.height || 0;

  const rawLeft = align === 'start' ? triggerRect.left : triggerRect.right - menuWidth;
  const maxLeft = Math.max(VIEWPORT_GUTTER_PX, win.innerWidth - VIEWPORT_GUTTER_PX - menuWidth);
  const left = Math.round(Math.min(Math.max(rawLeft, VIEWPORT_GUTTER_PX), maxLeft));

  const rawTop =
    placement === 'top'
      ? triggerRect.top - menuHeight - MENU_OFFSET_PX
      : triggerRect.bottom + MENU_OFFSET_PX;
  const maxTop = Math.max(MENU_OFFSET_PX, win.innerHeight - MENU_OFFSET_PX - menuHeight);
  const top = Math.round(Math.min(Math.max(rawTop, MENU_OFFSET_PX), maxTop));

  menuEl.style.position = 'fixed';
  menuEl.style.margin = '0';
  menuEl.style.top = `${top}px`;
  menuEl.style.left = `${left}px`;
  menuEl.style.right = 'auto';
  menuEl.style.bottom = 'auto';

  return { top, left };
}

/**
 * Computes the horizontal pixel shift needed to keep an absolutely positioned
 * menu inside 16 px horizontal viewport gutters (matching FilterDropdownComponent).
 */
export function computeHorizontalClampDelta(menuEl: HTMLElement, win: Window): number {
  if (win.innerWidth <= 0) {
    return 0;
  }
  const rect = menuEl.getBoundingClientRect();
  if (rect.width <= 0) {
    return 0;
  }
  const maxRight = win.innerWidth - VIEWPORT_GUTTER_PX;
  let delta = 0;
  if (rect.right > maxRight) {
    delta = maxRight - rect.right;
    if (rect.left + delta < VIEWPORT_GUTTER_PX) {
      delta = VIEWPORT_GUTTER_PX - rect.left;
    }
  } else if (rect.left < VIEWPORT_GUTTER_PX) {
    delta = VIEWPORT_GUTTER_PX - rect.left;
    if (rect.right + delta > maxRight) {
      delta = maxRight - rect.right;
    }
  }
  return delta;
}

/**
 * Moves focus to the active (or first) menuitem inside `menuEl` if focus is not
 * already inside the menu.
 */
export function focusActiveMenuItem(menuEl: HTMLElement, doc: Document): void {
  const active = doc.activeElement;
  if (active && menuEl.contains(active)) {
    return;
  }
  const targetItem =
    menuEl.querySelector<HTMLElement>('[role="menuitem"][tabindex="0"]') ??
    menuEl.querySelector<HTMLElement>('[role="menuitem"]');
  targetItem?.focus();
}
