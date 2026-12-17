import { InjectionToken } from '@angular/core';

export const SITE_NAME = 'Terraço';

export const DEFAULT_SITE_URL = 'https://meuterraco.com.br';

/**
 * Resolves the canonical site URL from server environment variables when available,
 * falling back to the official production domain. Safe for browser bundles.
 */
export function resolveSiteUrl(fallback: string = DEFAULT_SITE_URL): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const raw = env?.['NEXT_PUBLIC_SITE_URL'] ?? env?.['SITE_URL'] ?? fallback;
  return raw.replace(/\/+$/, '');
}

export const SITE_URL = resolveSiteUrl();

// Future plan: mobile app is not yet built. Keep links disabled.
export const ENABLE_FLUTTER_APP_LINKS = false;

export interface ContactChannelsConfig {
  readonly whatsapp: {
    readonly enabled: boolean;
    readonly label: string;
    readonly description: string;
    readonly defaultMessage: string;
  };
  readonly email: {
    readonly enabled: boolean;
    readonly address: string;
    readonly label: string;
    readonly description: string;
    readonly defaultSubject: string;
  };
}

export const SITE_CONTACT_CHANNELS: ContactChannelsConfig = {
  whatsapp: {
    enabled: true,
    label: 'WhatsApp',
    description: 'Atendimento direto e sem burocracia',
    defaultMessage:
      'Olá! Vim pelo site da Terraço e gostaria de conversar sobre os lançamentos em Belo Horizonte.',
  },
  email: {
    enabled: false,
    address: '',
    label: 'E-mail',
    description: 'Envie sua mensagem por e-mail',
    defaultSubject: 'Contato via Terraço',
  },
};

export const DEFAULT_LAUNCH_OG_IMAGE_URL =
  'https://firebasestorage.googleapis.com/v0/b/terraco-a5ff7.firebasestorage.app/o/launches%2Fprime-view%2Fimages%2Fprime-view.webp?alt=media';

export interface SiteAnalyticsConfig {
  readonly measurementId: string;
  readonly metaPixelId: string;
}

export const DEFAULT_ANALYTICS_CONFIG: SiteAnalyticsConfig = {
  measurementId: 'G-TM99M0DRMF',
  metaPixelId: '1201844808850647',
};

/**
 * Resolves analytics IDs from server environment variables when available,
 * falling back to the site's production defaults. Safe for browser bundles.
 */
export function resolveAnalyticsConfig(
  base: SiteAnalyticsConfig = DEFAULT_ANALYTICS_CONFIG,
): SiteAnalyticsConfig {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;

  if (!env) {
    return base;
  }

  return {
    measurementId:
      env['NG_APP_GA4_MEASUREMENT_ID'] ??
      env['NG_APP_FIREBASE_MEASUREMENT_ID'] ??
      base.measurementId,
    metaPixelId: env['NG_APP_META_PIXEL_ID'] ?? base.metaPixelId,
  };
}

export const ANALYTICS_CONFIG = new InjectionToken<SiteAnalyticsConfig>(
  'terraco.analytics.config',
  {
    providedIn: 'root',
    factory: () => resolveAnalyticsConfig(DEFAULT_ANALYTICS_CONFIG),
  },
);
