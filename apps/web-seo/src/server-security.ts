import type { RequestHandler } from 'express';
import type { IncomingHttpHeaders } from 'node:http';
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

const DISALLOWED_HOST_HEADER_CHARS = /[/?#\\@\s]/;

function parseValidatedHostEntry(rawEntry: string): string | null {
  const trimmed = rawEntry.trim();
  if (!trimmed || DISALLOWED_HOST_HEADER_CHARS.test(trimmed)) {
    return null;
  }

  const candidateUrl = `http://${trimmed}`;
  if (!URL.canParse(candidateUrl)) {
    return null;
  }

  const parsed = new URL(candidateUrl);
  if (
    parsed.pathname !== '/' ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  return hostname && !hostname.startsWith('.') ? hostname : null;
}

export type ParsedHostHeaderResult =
  | { readonly status: 'absent' }
  | { readonly status: 'invalid' }
  | { readonly status: 'valid'; readonly hostname: string };

/**
 * Parses and validates every element and comma-separated entry of a `Host` or
 * `X-Forwarded-Host` header. Rejects headers containing empty, malformed, or
 * conflicting (multiple distinct) hostnames so Express middleware and
 * `AngularNodeAppEngine` always agree on the same effective hostname.
 */
export function parseHostHeaderValue(
  rawHeader: string | readonly string[] | undefined,
): ParsedHostHeaderResult {
  if (rawHeader === undefined) {
    return { status: 'absent' };
  }

  const rawValues: readonly string[] = Array.isArray(rawHeader) ? rawHeader : [rawHeader];
  if (rawValues.length === 0) {
    return { status: 'absent' };
  }

  if (rawValues.length === 1 && typeof rawValues[0] === 'string' && rawValues[0].trim() === '') {
    return { status: 'absent' };
  }

  let resolvedHostname: string | null = null;

  for (const rawValue of rawValues) {
    if (typeof rawValue !== 'string') {
      return { status: 'invalid' };
    }

    for (const part of rawValue.split(',')) {
      const hostname = parseValidatedHostEntry(part);
      if (!hostname) {
        return { status: 'invalid' };
      }

      if (resolvedHostname === null) {
        resolvedHostname = hostname;
      } else if (resolvedHostname !== hostname) {
        return { status: 'invalid' };
      }
    }
  }

  return resolvedHostname ? { status: 'valid', hostname: resolvedHostname } : { status: 'absent' };
}

/**
 * Matches a hostname (optionally with port or mixed case) against allowlist entries
 * returned by `resolveAllowedHosts(env)`, supporting exact matches and leading
 * wildcard patterns such as `*.meuterraco.com.br`.
 */
export function isHostAllowed(hostname: string, allowedHosts: readonly string[]): boolean {
  const normalizedHost = parseValidatedHostEntry(hostname);
  if (!normalizedHost) {
    return false;
  }

  for (const entry of allowedHosts) {
    const pattern = entry.trim().toLowerCase();
    if (!pattern) {
      continue;
    }

    if (pattern === normalizedHost) {
      return true;
    }

    if (pattern.startsWith('*.')) {
      const suffix = pattern.slice(1);
      if (suffix.length > 1 && !suffix.startsWith('..') && normalizedHost.endsWith(suffix)) {
        const subdomainPrefix = normalizedHost.slice(0, -suffix.length);
        if (subdomainPrefix.length > 0 && !subdomainPrefix.endsWith('.')) {
          return true;
        }
      }
    }
  }

  return false;
}

export interface RequestHostValidationOptions {
  readonly allowedHosts?: readonly string[];
  readonly env?: Record<string, string | undefined>;
  readonly trustProxyHeaders?: readonly string[];
}

/**
 * Validates both `x-forwarded-host` (when trusted via `TRUSTED_PROXY_HEADERS` and
 * present) and `host` against `allowedHosts`, matching `AngularNodeAppEngine` and
 * `extractEffectiveHostname` precedence so an untrusted `X-Forwarded-Host` cannot
 * bypass validation even when `Host` is allowed.
 */
export function isRequestHostAllowed(
  headers: IncomingHttpHeaders,
  options: RequestHostValidationOptions = {},
): boolean {
  const allowedHosts = options.allowedHosts ?? resolveAllowedHosts(options.env);
  const trustProxyHeaders = options.trustProxyHeaders ?? TRUSTED_PROXY_HEADERS;
  const trustsForwardedHost = trustProxyHeaders.some(
    (header) => header.trim().toLowerCase() === 'x-forwarded-host',
  );

  const candidates: ParsedHostHeaderResult[] = [];

  if (trustsForwardedHost) {
    const forwardedHost = parseHostHeaderValue(headers['x-forwarded-host']);
    if (forwardedHost.status === 'invalid') {
      return false;
    }
    if (forwardedHost.status === 'valid') {
      candidates.push(forwardedHost);
    }
  }

  const hostHeader = parseHostHeaderValue(headers['host']);
  if (hostHeader.status === 'invalid') {
    return false;
  }
  if (hostHeader.status === 'valid') {
    candidates.push(hostHeader);
  }

  if (candidates.length === 0) {
    return false;
  }

  return candidates.every(
    (candidate) => candidate.status === 'valid' && isHostAllowed(candidate.hostname, allowedHosts),
  );
}

/**
 * Express middleware that enforces the same host allowlist as `AngularNodeAppEngine`
 * at the Express entry point, rejecting missing, malformed, or disallowed hosts with
 * HTTP 400 plain-text responses and no public `Cache-Control` header.
 */
export function createHostAllowlistMiddleware(
  options: RequestHostValidationOptions = {},
): RequestHandler {
  const allowedHosts = options.allowedHosts ?? resolveAllowedHosts(options.env);
  const trustProxyHeaders = options.trustProxyHeaders ?? TRUSTED_PROXY_HEADERS;

  return (req, res, next) => {
    if (!isRequestHostAllowed(req.headers, { allowedHosts, trustProxyHeaders })) {
      res.status(400).type('text/plain; charset=utf-8').send('Bad Request: Invalid Host header');
      return;
    }
    next();
  };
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
