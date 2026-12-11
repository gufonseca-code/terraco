import type { RequestHandler } from 'express';
import type { IncomingHttpHeaders } from 'node:http';

/**
 * Allowed hostnames for Terraço SSR and Express routes. Shared between the
 * Express host allowlist middleware and `AngularNodeAppEngine`.
 */
export const ALLOWED_HOSTS: readonly string[] = [
  'localhost',
  '127.0.0.1',
  'meuterraco.com.br',
  'www.meuterraco.com.br',
  '*.meuterraco.com.br',
  '*.web.app',
  '*.firebaseapp.com',
  '*.hosted.app',
  '*.run.app',
];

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
 * Matches a hostname (optionally with port or mixed case) against allowlist entries,
 * supporting exact matches and leading wildcard patterns such as `*.meuterraco.com.br`.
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
  readonly trustProxyHeaders?: boolean | readonly string[];
}

function shouldTrustForwardedHost(
  trustProxyHeaders: boolean | readonly string[] | undefined,
): boolean {
  if (trustProxyHeaders === undefined || trustProxyHeaders === true) {
    return true;
  }
  if (trustProxyHeaders === false) {
    return false;
  }
  return trustProxyHeaders.some((header) => header.trim().toLowerCase() === 'x-forwarded-host');
}

/**
 * Validates both `x-forwarded-host` (when trusted and present) and `host` against
 * `allowedHosts`, rejecting missing, malformed, untrusted, or conflicting multi-entry
 * host headers so an untrusted `X-Forwarded-Host` cannot bypass validation even when
 * `Host` is allowed.
 */
export function isRequestHostAllowed(
  headers: IncomingHttpHeaders,
  options: RequestHostValidationOptions = {},
): boolean {
  const allowedHosts = options.allowedHosts ?? ALLOWED_HOSTS;
  const trustsForwardedHost = shouldTrustForwardedHost(options.trustProxyHeaders);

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
  const allowedHosts = options.allowedHosts ?? ALLOWED_HOSTS;
  const trustProxyHeaders = options.trustProxyHeaders ?? true;

  return (req, res, next) => {
    if (!isRequestHostAllowed(req.headers, { allowedHosts, trustProxyHeaders })) {
      res.status(400).type('text/plain; charset=utf-8').send('Bad Request: Invalid Host header');
      return;
    }
    next();
  };
}
