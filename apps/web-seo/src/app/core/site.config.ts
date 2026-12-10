import { InjectionToken } from '@angular/core';
import { WHATSAPP_NUMBER } from './lancamentos.helpers';
import { DEFAULT_SITE_URL, resolveSiteUrl, SITE_URL } from './url.utils';

export { DEFAULT_SITE_URL, resolveSiteUrl, SITE_URL };

export const SITE_NAME = 'Terraço';
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SITE_LOGO_PATH = '/apple-touch-icon.png';
export const SITE_LOGO_URL = `${SITE_URL}${SITE_LOGO_PATH}`;
export const SITE_TELEPHONE = `+${WHATSAPP_NUMBER}`;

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
    enabled: true,
    address: 'contato@meuterraco.com.br',
    label: 'E-mail',
    description: 'Receba confirmação e retorno por e-mail',
    defaultSubject: 'Contato via Terraço',
  },
};

export const DEFAULT_OG_IMAGE_PATH = '/images/og/default.jpg';
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;

export const DEFAULT_LAUNCH_OG_IMAGE_URL = `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`;

export interface FirebaseEmulatorEndpoints {
  readonly authHost?: string;
  readonly firestoreHost?: string;
  readonly storageHost?: string;
}

export interface FirebaseEnvironmentConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly storageBucket: string;
  readonly messagingSenderId: string;
  readonly appId: string;
  readonly measurementId?: string;
  readonly metaPixelId?: string;
  readonly firestoreDatabaseId?: string;
  readonly recaptchaEnterpriseSiteKey?: string;
  readonly appCheckDebugToken?: string | boolean;
  readonly useEmulators?: boolean;
  readonly emulators?: FirebaseEmulatorEndpoints;
}

export const DEFAULT_FIREBASE_CONFIG: FirebaseEnvironmentConfig = {
  apiKey: 'AIzaSyBKOdqHRbLWF-wxxM2DuVcn7YHWneBxFWk',
  authDomain: 'terraco-a5ff7.firebaseapp.com',
  projectId: 'terraco-a5ff7',
  storageBucket: 'terraco-a5ff7.firebasestorage.app',
  messagingSenderId: '781209113133',
  appId: '1:781209113133:web:ba33ca0e71755faed79ea4',
  measurementId: 'G-TM99M0DRMF',
  metaPixelId: '988981240606357',
  firestoreDatabaseId: '(default)',
  recaptchaEnterpriseSiteKey: '6LeStysuAAAAAMLothdZ4Fb4-DHKvDMqt35IZLtM',
  useEmulators: false,
  emulators: {
    authHost: 'http://127.0.0.1:9099',
    firestoreHost: '127.0.0.1:8080',
    storageHost: 'http://127.0.0.1:9199',
  },
};

export function isFirebaseConfigured(config: FirebaseEnvironmentConfig): boolean {
  if (config.useEmulators) {
    return Boolean(config.projectId);
  }
  return Boolean(
    config.apiKey &&
    config.apiKey !== 'demo-terraco-api-key' &&
    config.projectId &&
    config.appId &&
    !config.appId.endsWith(':terraco000000'),
  );
}

/**
 * Resolves runtime Firebase configuration from server environment variables
 * (e.g. Firebase App Hosting / Cloud Run) merged on top of defaults.
 * Safe to call in browser bundles (no direct Node `process` import).
 */
export function resolveFirebaseEnvConfig(
  base: FirebaseEnvironmentConfig = DEFAULT_FIREBASE_CONFIG,
): FirebaseEnvironmentConfig {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;

  if (!env) {
    return base;
  }

  const useEmulatorsRaw = env['NG_APP_FIREBASE_USE_EMULATORS'] ?? env['FIRESTORE_EMULATOR_HOST'];
  const useEmulators =
    useEmulatorsRaw === 'true' ||
    useEmulatorsRaw === '1' ||
    Boolean(env['FIRESTORE_EMULATOR_HOST']) ||
    base.useEmulators;

  const debugTokenRaw =
    env['NG_APP_FIREBASE_APPCHECK_DEBUG_TOKEN'] ?? env['FIREBASE_APPCHECK_DEBUG_TOKEN'];
  const appCheckDebugToken =
    debugTokenRaw === 'true' ? true : debugTokenRaw || base.appCheckDebugToken;

  return {
    ...base,
    apiKey: env['NG_APP_FIREBASE_API_KEY'] ?? base.apiKey,
    authDomain: env['NG_APP_FIREBASE_AUTH_DOMAIN'] ?? base.authDomain,
    projectId: env['NG_APP_FIREBASE_PROJECT_ID'] ?? base.projectId,
    storageBucket: env['NG_APP_FIREBASE_STORAGE_BUCKET'] ?? base.storageBucket,
    messagingSenderId: env['NG_APP_FIREBASE_MESSAGING_SENDER_ID'] ?? base.messagingSenderId,
    appId: env['NG_APP_FIREBASE_APP_ID'] ?? base.appId,
    measurementId: env['NG_APP_FIREBASE_MEASUREMENT_ID'] ?? base.measurementId,
    metaPixelId: env['NG_APP_META_PIXEL_ID'] ?? base.metaPixelId,
    firestoreDatabaseId: env['NG_APP_FIRESTORE_DATABASE_ID'] ?? base.firestoreDatabaseId,
    recaptchaEnterpriseSiteKey:
      env['NG_APP_RECAPTCHA_ENTERPRISE_SITE_KEY'] ?? base.recaptchaEnterpriseSiteKey,
    appCheckDebugToken,
    useEmulators,
    emulators: {
      ...base.emulators,
      firestoreHost:
        env['FIRESTORE_EMULATOR_HOST'] ??
        env['NG_APP_FIRESTORE_EMULATOR_HOST'] ??
        base.emulators?.firestoreHost,
    },
  };
}

export const FIREBASE_CONFIG = new InjectionToken<FirebaseEnvironmentConfig>(
  'terraco.firebase.config',
  {
    providedIn: 'root',
    factory: () => resolveFirebaseEnvConfig(DEFAULT_FIREBASE_CONFIG),
  },
);
