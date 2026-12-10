import { CSP_SCRIPT_HASHES } from './csp-script-hashes';
import { PRODUCTION_HOSTNAMES } from './production-hostnames';

/**
 * Explicit hostnames owned by Terraço. Kept aligned with
 * `projects.web-seo.architect.build.options.security.allowedHosts` in `angular.json`.
 */
export const BASE_ALLOWED_HOSTS: readonly string[] = [
  ...PRODUCTION_HOSTNAMES,
  '*.meuterraco.com.br',
  'terraco-a5ff7.web.app',
  'terraco-a5ff7.firebaseapp.com',
];

export const DEV_ALLOWED_HOSTS: readonly string[] = ['localhost', '127.0.0.1'];

/**
 * Only trust forwarding headers overwritten by the Firebase App Hosting / Cloud Run reverse proxy.
 */
export const TRUSTED_PROXY_HEADERS: readonly string[] = ['x-forwarded-host', 'x-forwarded-proto'];

export function resolveAllowedHosts(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const hosts = new Set<string>(BASE_ALLOWED_HOSTS);

  if (env['NODE_ENV'] !== 'production') {
    for (const host of DEV_ALLOWED_HOSTS) {
      hosts.add(host);
    }
  }

  const extraHosts = env['ALLOWED_HOSTS'];
  if (extraHosts) {
    for (const entry of extraHosts.split(',')) {
      const normalized = entry.trim().toLowerCase();
      if (normalized) {
        hosts.add(normalized);
      }
    }
  }

  return [...hosts];
}

export const BASE_CSP_CONNECT_SRC: readonly string[] = [
  "'self'",
  'https://firestore.googleapis.com',
  'https://firebasestorage.googleapis.com',
  'https://firebaseinstallations.googleapis.com',
  'https://firebaseappcheck.googleapis.com',
  'https://www.google-analytics.com',
  'https://www.googletagmanager.com',
  'https://www.facebook.com',
  'https://www.google.com',
];

const LOOPBACK_HOST_PORT_PATTERN = /^(?:127\.0\.0\.1|localhost):(\d{1,5})$/;

export function resolveCspConnectSrc(
  env: Record<string, string | undefined> = process.env,
): string {
  const sources = [...BASE_CSP_CONNECT_SRC];

  if (env['NODE_ENV'] !== 'production') {
    const useEmulatorsRaw = env['NG_APP_FIREBASE_USE_EMULATORS'];
    const rawHost = (
      env['FIRESTORE_EMULATOR_HOST'] ??
      env['NG_APP_FIRESTORE_EMULATOR_HOST'] ??
      (useEmulatorsRaw === 'true' || useEmulatorsRaw === '1' ? '127.0.0.1:8080' : '')
    )
      .trim()
      .replace(/^https?:\/\//i, '');
    const match = LOOPBACK_HOST_PORT_PATTERN.exec(rawHost);
    const portCapture = match?.[1];
    if (portCapture) {
      const port = Number.parseInt(portCapture, 10);
      if (port >= 1 && port <= 65535) {
        sources.push(`http://${rawHost}`);
      }
    }
  }

  return `connect-src ${sources.join(' ')}`;
}

export const BASE_CSP_SCRIPT_SRC: readonly string[] = [
  "'self'",
  ...CSP_SCRIPT_HASHES,
  'https://www.googletagmanager.com/gtag/js',
  'https://connect.facebook.net',
  'https://www.google.com/recaptcha/',
  'https://www.gstatic.com/recaptcha/',
];

export const STRICT_TRANSPORT_SECURITY = 'max-age=31536000; includeSubDomains';

export function buildContentSecurityPolicy(
  env: Record<string, string | undefined> = process.env,
): string {
  return [
    "default-src 'self'",
    `script-src ${BASE_CSP_SCRIPT_SRC.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://tile.openstreetmap.org https://firebasestorage.googleapis.com https://www.google-analytics.com https://www.facebook.com https://www.google.com",
    resolveCspConnectSrc(env),
    "frame-src 'self' https://www.google.com",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export const CONTENT_SECURITY_POLICY = buildContentSecurityPolicy({ NODE_ENV: 'production' });

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
};

export interface HttpsCheckRequest {
  readonly secure?: boolean;
  readonly headers?: Readonly<Record<string, string | readonly string[] | undefined>>;
}

export function isHttpsRequest(req: HttpsCheckRequest): boolean {
  const forwardedProto = req.headers?.['x-forwarded-proto'];
  const rawValues = Array.isArray(forwardedProto)
    ? forwardedProto
    : typeof forwardedProto === 'string'
      ? [forwardedProto]
      : [];

  for (let i = rawValues.length - 1; i >= 0; i--) {
    const value = rawValues[i];
    if (typeof value !== 'string') {
      continue;
    }
    const parts = value.split(',');
    for (let j = parts.length - 1; j >= 0; j--) {
      const candidate = parts[j]?.trim().toLowerCase() ?? '';
      if (candidate) {
        return candidate === 'https';
      }
    }
  }

  return Boolean(req.secure);
}

export interface BuildSecurityHeadersOptions {
  readonly isHttps?: boolean;
  readonly env?: Record<string, string | undefined>;
}

export function buildSecurityHeaders(
  options: BuildSecurityHeadersOptions = {},
): Record<string, string> {
  const headers: Record<string, string> = {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': buildContentSecurityPolicy(options.env),
  };

  if (options.isHttps) {
    headers['Strict-Transport-Security'] = STRICT_TRANSPORT_SECURITY;
  }

  return headers;
}
