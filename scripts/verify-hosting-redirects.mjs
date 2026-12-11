#!/usr/bin/env node
/**
 * Verifies that retired Firebase Hosting mirror domains redirect all probed paths
 * with HTTP 301 to the exact matching URL on https://meuterraco.com.br and emit
 * `X-Robots-Tag: noindex, nofollow`.
 *
 * Usage:
 *   node scripts/verify-hosting-redirects.mjs
 *   node scripts/verify-hosting-redirects.mjs --retries 5 --retry-delay-ms 5000
 *   node scripts/verify-hosting-redirects.mjs --origins http://127.0.0.1:5000
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Source of truth: `FIREBASE_MIRROR_HOSTNAMES` in `apps/web-seo/src/production-hostnames.ts`.
// Kept static here so this script runs standalone without `node_modules`; parity is
// enforced by `scripts/test-verify-hosting-redirects.mjs`.
export const DEFAULT_ORIGINS = [
  'https://terraco-a5ff7.web.app',
  'https://terraco-a5ff7.firebaseapp.com',
];

export const DEFAULT_PATHS = [
  '/',
  '/lancamentos',
  '/privacidade',
  '/llms.txt',
  '/robots.txt',
  '/sitemap.xml',
];

export const DEFAULT_CANONICAL_ORIGIN = 'https://meuterraco.com.br';
export const EXPECTED_STATUS = 301;
export const EXPECTED_ROBOTS_TAG = 'noindex, nofollow';
export const DEFAULT_RETRIES = 1;
export const DEFAULT_RETRY_DELAY_MS = 3_000;
export const DEFAULT_TIMEOUT_MS = 10_000;

function normalizeOrigin(origin) {
  return origin.trim().replace(/\/+$/, '');
}

function normalizePath(probePath) {
  const trimmed = probePath.trim();
  if (!trimmed) {
    return '/';
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function parseList(rawValue) {
  return rawValue
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parsePositiveInt(rawValue, flagName) {
  const parsed = Number.parseInt(String(rawValue), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error(`${flagName} must be a positive integer, received "${rawValue}"`);
  }
  return parsed;
}

function parseNonNegativeInt(rawValue, flagName) {
  const parsed = Number.parseInt(String(rawValue), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${flagName} must be a non-negative integer, received "${rawValue}"`);
  }
  return parsed;
}

export function parseCliArgs(argv, env = process.env) {
  let origins = env.HOSTING_REDIRECT_ORIGINS
    ? parseList(env.HOSTING_REDIRECT_ORIGINS)
    : [...DEFAULT_ORIGINS];
  let paths = env.HOSTING_REDIRECT_PATHS
    ? parseList(env.HOSTING_REDIRECT_PATHS)
    : [...DEFAULT_PATHS];
  let canonicalOrigin = env.CANONICAL_ORIGIN || DEFAULT_CANONICAL_ORIGIN;
  let retries = env.HOSTING_REDIRECT_RETRIES
    ? parsePositiveInt(env.HOSTING_REDIRECT_RETRIES, 'HOSTING_REDIRECT_RETRIES')
    : DEFAULT_RETRIES;
  let retryDelayMs = env.HOSTING_REDIRECT_RETRY_DELAY_MS
    ? parseNonNegativeInt(env.HOSTING_REDIRECT_RETRY_DELAY_MS, 'HOSTING_REDIRECT_RETRY_DELAY_MS')
    : DEFAULT_RETRY_DELAY_MS;
  let timeoutMs = env.HOSTING_REDIRECT_TIMEOUT_MS
    ? parsePositiveInt(env.HOSTING_REDIRECT_TIMEOUT_MS, 'HOSTING_REDIRECT_TIMEOUT_MS')
    : DEFAULT_TIMEOUT_MS;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === '--origins') {
      origins = parseList(nextValue());
    } else if (arg.startsWith('--origins=')) {
      origins = parseList(arg.slice('--origins='.length));
    } else if (arg === '--paths') {
      paths = parseList(nextValue());
    } else if (arg.startsWith('--paths=')) {
      paths = parseList(arg.slice('--paths='.length));
    } else if (arg === '--canonical-origin') {
      canonicalOrigin = nextValue();
    } else if (arg.startsWith('--canonical-origin=')) {
      canonicalOrigin = arg.slice('--canonical-origin='.length);
    } else if (arg === '--retries') {
      retries = parsePositiveInt(nextValue(), '--retries');
    } else if (arg.startsWith('--retries=')) {
      retries = parsePositiveInt(arg.slice('--retries='.length), '--retries');
    } else if (arg === '--retry-delay-ms') {
      retryDelayMs = parseNonNegativeInt(nextValue(), '--retry-delay-ms');
    } else if (arg.startsWith('--retry-delay-ms=')) {
      retryDelayMs = parseNonNegativeInt(arg.slice('--retry-delay-ms='.length), '--retry-delay-ms');
    } else if (arg === '--timeout-ms') {
      timeoutMs = parsePositiveInt(nextValue(), '--timeout-ms');
    } else if (arg.startsWith('--timeout-ms=')) {
      timeoutMs = parsePositiveInt(arg.slice('--timeout-ms='.length), '--timeout-ms');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const normalizedOrigins = origins.map(normalizeOrigin).filter(Boolean);
  const normalizedPaths = paths.map(normalizePath);
  const normalizedCanonical = normalizeOrigin(canonicalOrigin);

  if (normalizedOrigins.length === 0) {
    throw new Error('At least one origin must be provided');
  }
  if (normalizedPaths.length === 0) {
    throw new Error('At least one path must be provided');
  }
  if (!normalizedCanonical) {
    throw new Error('Canonical origin must not be empty');
  }

  return {
    origins: normalizedOrigins,
    paths: normalizedPaths,
    canonicalOrigin: normalizedCanonical,
    retries,
    retryDelayMs,
    timeoutMs,
  };
}

export function evaluateProbeResponse({ url, expectedLocation, status, location, robotsTag }) {
  const errors = [];

  if (status !== EXPECTED_STATUS) {
    errors.push(`expected HTTP ${EXPECTED_STATUS}, got HTTP ${status}`);
  }

  if (!location) {
    errors.push(`missing Location header (expected "${expectedLocation}")`);
  } else if (location !== expectedLocation) {
    errors.push(`Location mismatch: expected "${expectedLocation}", got "${location}"`);
  }

  const normalizedRobots = robotsTag ? robotsTag.trim().toLowerCase() : '';
  if (!robotsTag) {
    errors.push(`missing X-Robots-Tag header (expected "${EXPECTED_ROBOTS_TAG}")`);
  } else if (normalizedRobots !== EXPECTED_ROBOTS_TAG) {
    errors.push(`X-Robots-Tag mismatch: expected "${EXPECTED_ROBOTS_TAG}", got "${robotsTag}"`);
  }

  return {
    ok: errors.length === 0,
    url,
    expectedLocation,
    status,
    location,
    robotsTag,
    errors,
  };
}

async function probeOnce({ url, expectedLocation, timeoutMs, fetchImpl }) {
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    // Drain or cancel body to avoid leaking open connections.
    if (response.body) {
      await response.body.cancel().catch(() => {});
    }

    return evaluateProbeResponse({
      url,
      expectedLocation,
      status: response.status,
      location: response.headers.get('location'),
      robotsTag: response.headers.get('x-robots-tag'),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      url,
      expectedLocation,
      status: null,
      location: null,
      robotsTag: null,
      errors: [`request failed: ${message}`],
    };
  }
}

export async function verifyHostingRedirects({
  origins = DEFAULT_ORIGINS,
  paths = DEFAULT_PATHS,
  canonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  retries = DEFAULT_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = fetch,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const normalizedOrigins = origins.map(normalizeOrigin);
  const normalizedPaths = paths.map(normalizePath);
  const normalizedCanonical = normalizeOrigin(canonicalOrigin);

  const probes = [];
  for (const origin of normalizedOrigins) {
    for (const probePath of normalizedPaths) {
      probes.push({
        url: `${origin}${probePath}`,
        expectedLocation: `${normalizedCanonical}${probePath}`,
      });
    }
  }

  let lastResults = [];
  for (let attempt = 1; attempt <= retries; attempt++) {
    lastResults = await Promise.all(
      probes.map((probe) =>
        probeOnce({
          ...probe,
          timeoutMs,
          fetchImpl,
        }),
      ),
    );

    const allPassed = lastResults.every((result) => result.ok);
    if (allPassed) {
      return {
        ok: true,
        attempts: attempt,
        results: lastResults,
      };
    }

    if (attempt < retries && retryDelayMs > 0) {
      await sleepImpl(retryDelayMs);
    }
  }

  return {
    ok: false,
    attempts: retries,
    results: lastResults,
  };
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const summary = await verifyHostingRedirects(options);

  for (const result of summary.results) {
    if (result.ok) {
      console.log(
        `PASS ${result.url} -> ${result.status} ${result.location} (X-Robots-Tag: ${result.robotsTag})`,
      );
    } else {
      console.error(`FAIL ${result.url}: ${result.errors.join('; ')}`);
    }
  }

  if (!summary.ok) {
    const failedCount = summary.results.filter((result) => !result.ok).length;
    console.error(
      `Firebase Hosting redirect verification FAILED (${failedCount}/${summary.results.length} probes failed after ${summary.attempts} attempt(s)).`,
    );
    process.exit(1);
  }

  console.log(
    `Firebase Hosting redirect verification PASSED (${summary.results.length}/${summary.results.length} probes verified in ${summary.attempts} attempt(s)).`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(
      'Firebase Hosting redirect verification ERROR:',
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  });
}
