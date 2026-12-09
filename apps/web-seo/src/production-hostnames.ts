/**
 * Canonical production hostnames owned by Terraço.
 *
 * Shared between SSR host validation (`server-security.ts`) and browser-only
 * analytics/pixel trackers (`consent-gated-tracker.ts`). Keep this module free
 * of Angular and Node imports so it can be imported safely in any runtime.
 */
export const PRODUCTION_HOSTNAMES = ['meuterraco.com.br', 'www.meuterraco.com.br'] as const;

export const PRODUCTION_HOSTNAME_SET: ReadonlySet<string> = new Set(PRODUCTION_HOSTNAMES);
