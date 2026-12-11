/**
 * Canonical production and Firebase Hosting mirror hostnames owned by Terraço.
 *
 * Shared between SSR host validation (`server-security.ts`), canonical redirect
 * rules (`server-redirects.ts`), and browser-only analytics/pixel trackers
 * (`consent-gated-tracker.ts`). Keep this module free of Angular and Node
 * imports so it can be imported safely in any runtime.
 */
export const PRODUCTION_HOSTNAMES = ['meuterraco.com.br', 'www.meuterraco.com.br'] as const;

export const PRODUCTION_HOSTNAME_SET: ReadonlySet<string> = new Set(PRODUCTION_HOSTNAMES);

export const FIREBASE_MIRROR_HOSTNAMES = [
  'terraco-a5ff7.web.app',
  'terraco-a5ff7.firebaseapp.com',
] as const;
