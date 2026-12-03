/**
 * Feature-detects native `<dialog closedby="...">` support so callers only run
 * the pointerdown/pointerup light-dismiss fallback when native support is absent.
 */
export function supportsDialogClosedBy(): boolean {
  return (
    typeof HTMLDialogElement !== 'undefined' &&
    'closedBy' in HTMLDialogElement.prototype
  );
}

/**
 * Returns true when a pointer event occurred outside the element's bounding box.
 * Used as a fallback for `<dialog closedby="any">` where padding/gap clicks
 * still target the `<dialog>` element itself.
 */
export function isPointerOutsideElement(
  event: PointerEvent,
  element: HTMLElement,
): boolean {
  const rect = element.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}
