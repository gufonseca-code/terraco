import type { Router, UrlTree } from '@angular/router';

/**
 * Checks whether a parsed Angular UrlTree targets the `/comparar` primary route.
 */
export function isCompararUrlTree(urlTree: UrlTree): boolean {
  const primarySegments = urlTree.root.children['primary']?.segments ?? [];
  return primarySegments[0]?.path === 'comparar';
}

/**
 * Detects whether a router URL string targets the `/comparar` primary route
 * using Angular's `Router.parseUrl` primary segment matching.
 */
export function isCompararRoute(router: Pick<Router, 'parseUrl'>, url: string): boolean {
  return isCompararUrlTree(router.parseUrl(url));
}
