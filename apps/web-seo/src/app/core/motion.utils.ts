/**
 * Safely checks whether the user prefers reduced motion without throwing in
 * SSR or jsdom environments where `window.matchMedia` may be absent.
 */
export function prefersReducedMotion(win?: Window | null): boolean {
  const target = win === undefined ? (typeof window !== 'undefined' ? window : null) : win;
  if (!target || typeof target.matchMedia !== 'function') {
    return false;
  }
  return Boolean(target.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
