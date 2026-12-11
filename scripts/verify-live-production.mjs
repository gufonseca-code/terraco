#!/usr/bin/env node
/**
 * Verifies live production parity on https://meuterraco.com.br across:
 *   1. `/.well-known/ard.json` and `/.well-known/ai-catalog.json`:
 *      - HTTP 200, valid JSON, `specVersion: "1.0"`, identical normalized payload.
 *      - Advertises ONLY registered WebMCP tools (`list_launches`, `get_launch_details`,
 *        `compare_launches`, `simulate_bank_financing`, `simulate_payment_flow`,
 *        `list_neighborhoods`, `get_neighborhood_details`) and zero phantom tools (`search_launches`, `filter_launches`).
 *      - Contains all published launch and neighborhood slugs with matching URLs.
 *   2. `/llms.txt`:
 *      - HTTP 200, references `ARD v1.0`, links to `/.well-known/ard.json`,
 *        `/.well-known/ai-catalog.json`, and `/sitemap.xml`, and includes all
 *        published launch and neighborhood URLs.
 *   3. `/sitemap.xml`:
 *      - HTTP 200, valid `<urlset>` XML including `/`, `/lancamentos`, `/bairros`,
 *        and all published launch and neighborhood URLs.
 *   4. Off-plan launch detail pages (`/lancamentos/prime-view`,
 *      `/lancamentos/upside-square`, `/lancamentos/horizon`, `/lancamentos/brumadinho-165`):
 *      - HTTP 200, JSON-LD `offers` emit `https://schema.org/PreOrder` (never `InStock`).
 *   5. `/bairros/buritis`:
 *      - HTTP 200, `<title>` matches `Morar no Buritis, Belo Horizonte | Terraço`.
 *
 * Read-only with zero required cloud secrets or external npm dependencies so it
 * can run safely in scheduled GitHub Actions workflows with `contents: read`.
 *
 * Usage:
 *   node scripts/verify-live-production.mjs
 *   node scripts/verify-live-production.mjs --retries 6 --retry-delay-ms 10000 --cache-bust
 *   node scripts/verify-live-production.mjs --origin http://127.0.0.1:4100
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ORIGIN = 'https://meuterraco.com.br';
export const DEFAULT_CANONICAL_ORIGIN = 'https://meuterraco.com.br';
export const EXPECTED_ARD_SPEC_VERSION = '1.0';
export const EXPECTED_WEBMCP_TOOLS = [
  'list_launches',
  'get_launch_details',
  'compare_launches',
  'simulate_bank_financing',
  'simulate_payment_flow',
  'list_neighborhoods',
  'get_neighborhood_details',
];
export const FORBIDDEN_WEBMCP_TOOLS = ['search_launches', 'filter_launches'];
export const EXPECTED_LAUNCH_SLUGS = ['prime-view', 'upside-square', 'horizon', 'brumadinho-165'];
export const EXPECTED_OFF_PLAN_LAUNCH_SLUGS = [
  'prime-view',
  'upside-square',
  'horizon',
  'brumadinho-165',
];
export const EXPECTED_BAIRRO_SLUGS = ['estoril', 'prado', 'santa-efigenia', 'serrano', 'buritis'];
export const EXPECTED_PREORDER_AVAILABILITY = 'https://schema.org/PreOrder';
export const EXPECTED_BURITIS_PATH = '/bairros/buritis';
export const EXPECTED_BURITIS_TITLE = 'Morar no Buritis, Belo Horizonte | Terraço';

export const DEFAULT_RETRIES = 1;
export const DEFAULT_RETRY_DELAY_MS = 5_000;
export const DEFAULT_BACKOFF_FACTOR = 1.5;
export const DEFAULT_MAX_RETRY_DELAY_MS = 60_000;
export const DEFAULT_TIMEOUT_MS = 15_000;

function normalizeOrigin(origin) {
  return origin.trim().replace(/\/+$/, '');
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

function parsePositiveNumber(rawValue, flagName) {
  const parsed = Number.parseFloat(String(rawValue));
  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new Error(`${flagName} must be a number >= 1, received "${rawValue}"`);
  }
  return parsed;
}

function parseBooleanEnv(rawValue) {
  if (!rawValue) {
    return false;
  }
  return ['1', 'true', 'yes', 'on'].includes(String(rawValue).trim().toLowerCase());
}

export function parseCliArgs(argv, env = process.env) {
  let origin = env.LIVE_PRODUCTION_ORIGIN || DEFAULT_ORIGIN;
  let canonicalOrigin = env.CANONICAL_ORIGIN || DEFAULT_CANONICAL_ORIGIN;
  let retries = env.LIVE_PRODUCTION_RETRIES
    ? parsePositiveInt(env.LIVE_PRODUCTION_RETRIES, 'LIVE_PRODUCTION_RETRIES')
    : DEFAULT_RETRIES;
  let retryDelayMs = env.LIVE_PRODUCTION_RETRY_DELAY_MS
    ? parseNonNegativeInt(env.LIVE_PRODUCTION_RETRY_DELAY_MS, 'LIVE_PRODUCTION_RETRY_DELAY_MS')
    : DEFAULT_RETRY_DELAY_MS;
  let backoffFactor = env.LIVE_PRODUCTION_BACKOFF_FACTOR
    ? parsePositiveNumber(env.LIVE_PRODUCTION_BACKOFF_FACTOR, 'LIVE_PRODUCTION_BACKOFF_FACTOR')
    : DEFAULT_BACKOFF_FACTOR;
  let maxRetryDelayMs = env.LIVE_PRODUCTION_MAX_RETRY_DELAY_MS
    ? parseNonNegativeInt(
        env.LIVE_PRODUCTION_MAX_RETRY_DELAY_MS,
        'LIVE_PRODUCTION_MAX_RETRY_DELAY_MS',
      )
    : DEFAULT_MAX_RETRY_DELAY_MS;
  let timeoutMs = env.LIVE_PRODUCTION_TIMEOUT_MS
    ? parsePositiveInt(env.LIVE_PRODUCTION_TIMEOUT_MS, 'LIVE_PRODUCTION_TIMEOUT_MS')
    : DEFAULT_TIMEOUT_MS;
  let cacheBust = parseBooleanEnv(env.LIVE_PRODUCTION_CACHE_BUST);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === '--origin') {
      origin = nextValue();
    } else if (arg.startsWith('--origin=')) {
      origin = arg.slice('--origin='.length);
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
    } else if (arg === '--backoff-factor') {
      backoffFactor = parsePositiveNumber(nextValue(), '--backoff-factor');
    } else if (arg.startsWith('--backoff-factor=')) {
      backoffFactor = parsePositiveNumber(
        arg.slice('--backoff-factor='.length),
        '--backoff-factor',
      );
    } else if (arg === '--max-retry-delay-ms') {
      maxRetryDelayMs = parseNonNegativeInt(nextValue(), '--max-retry-delay-ms');
    } else if (arg.startsWith('--max-retry-delay-ms=')) {
      maxRetryDelayMs = parseNonNegativeInt(
        arg.slice('--max-retry-delay-ms='.length),
        '--max-retry-delay-ms',
      );
    } else if (arg === '--timeout-ms') {
      timeoutMs = parsePositiveInt(nextValue(), '--timeout-ms');
    } else if (arg.startsWith('--timeout-ms=')) {
      timeoutMs = parsePositiveInt(arg.slice('--timeout-ms='.length), '--timeout-ms');
    } else if (arg === '--cache-bust') {
      cacheBust = true;
    } else if (arg === '--no-cache-bust') {
      cacheBust = false;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const normalizedOrigin = normalizeOrigin(origin);
  const normalizedCanonicalOrigin = normalizeOrigin(canonicalOrigin);

  if (!normalizedOrigin) {
    throw new Error('Origin must not be empty');
  }
  if (!normalizedCanonicalOrigin) {
    throw new Error('Canonical origin must not be empty');
  }

  return {
    origin: normalizedOrigin,
    canonicalOrigin: normalizedCanonicalOrigin,
    retries,
    retryDelayMs,
    backoffFactor,
    maxRetryDelayMs,
    timeoutMs,
    cacheBust,
  };
}

function compareSlugSets(label, actualSlugs, expectedSlugs, errors) {
  const seen = new Set();
  for (const slug of actualSlugs) {
    if (seen.has(slug)) {
      errors.push(`${label}: duplicate slug "${slug}"`);
    }
    seen.add(slug);
  }

  const expectedSet = new Set(expectedSlugs);
  const missing = expectedSlugs.filter((slug) => !seen.has(slug));
  const extra = [...seen].filter((slug) => !expectedSet.has(slug));

  if (missing.length > 0) {
    errors.push(`${label}: missing slug(s): ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    errors.push(`${label}: unexpected slug(s): ${extra.join(', ')}`);
  }
}

export function evaluateArdManifestResponse({
  url,
  status,
  body,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedSpecVersion = EXPECTED_ARD_SPEC_VERSION,
  expectedTools = EXPECTED_WEBMCP_TOOLS,
  forbiddenTools = FORBIDDEN_WEBMCP_TOOLS,
  expectedLaunchSlugs = EXPECTED_LAUNCH_SLUGS,
  expectedBairroSlugs = EXPECTED_BAIRRO_SLUGS,
}) {
  const errors = [];
  let parsed = null;

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    try {
      parsed = JSON.parse(body);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`invalid JSON body: ${message}`);
    }
  }

  if (parsed && typeof parsed === 'object') {
    if (parsed.specVersion !== expectedSpecVersion) {
      errors.push(
        `specVersion mismatch: expected "${expectedSpecVersion}", got "${parsed.specVersion}"`,
      );
    }

    if (!Array.isArray(parsed.entries) || parsed.entries.length === 0) {
      errors.push('missing non-empty "entries" array');
    } else {
      const expectedToolSet = new Set(expectedTools);
      const forbiddenToolSet = new Set(forbiddenTools);
      const declaredCapabilities = new Set();
      let foundLaunches = false;
      let foundNeighborhoods = false;

      for (const entry of parsed.entries) {
        const entryId = typeof entry?.identifier === 'string' ? entry.identifier : '(unnamed)';

        if (Array.isArray(entry?.capabilities)) {
          for (const cap of entry.capabilities) {
            if (typeof cap !== 'string' || cap.trim().length === 0) {
              errors.push(`entry "${entryId}": invalid capability "${cap}"`);
              continue;
            }
            declaredCapabilities.add(cap);
            if (forbiddenToolSet.has(cap)) {
              errors.push(`entry "${entryId}": advertises phantom WebMCP capability "${cap}"`);
            } else if (!expectedToolSet.has(cap)) {
              errors.push(
                `entry "${entryId}": advertises unregistered WebMCP capability "${cap}" (expected: ${expectedTools.join(', ')})`,
              );
            }
          }
        }

        if (Array.isArray(entry?.data?.launches)) {
          foundLaunches = true;
          const launchSlugs = [];
          for (const item of entry.data.launches) {
            if (typeof item?.slug !== 'string' || item.slug.trim().length === 0) {
              errors.push(`entry "${entryId}": launch item missing valid slug`);
              continue;
            }
            launchSlugs.push(item.slug);
            const expectedUrl = `${expectedCanonicalOrigin}/lancamentos/${item.slug}`;
            if (item.url !== expectedUrl) {
              errors.push(
                `entry "${entryId}": launch "${item.slug}" url mismatch: expected "${expectedUrl}", got "${item.url}"`,
              );
            }
          }
          compareSlugSets('launches', launchSlugs, expectedLaunchSlugs, errors);
        }

        if (Array.isArray(entry?.data?.neighborhoods)) {
          foundNeighborhoods = true;
          const bairroSlugs = [];
          for (const item of entry.data.neighborhoods) {
            if (typeof item?.slug !== 'string' || item.slug.trim().length === 0) {
              errors.push(`entry "${entryId}": neighborhood item missing valid slug`);
              continue;
            }
            bairroSlugs.push(item.slug);
            const expectedUrl = `${expectedCanonicalOrigin}/bairros/${item.slug}`;
            if (item.url !== expectedUrl) {
              errors.push(
                `entry "${entryId}": neighborhood "${item.slug}" url mismatch: expected "${expectedUrl}", got "${item.url}"`,
              );
            }
          }
          compareSlugSets('neighborhoods', bairroSlugs, expectedBairroSlugs, errors);
        }
      }

      for (const tool of expectedTools) {
        if (!declaredCapabilities.has(tool)) {
          errors.push(`registered WebMCP tool "${tool}" is not advertised in manifest`);
        }
      }

      if (!foundLaunches) {
        errors.push('missing entry with data.launches array');
      }
      if (!foundNeighborhoods) {
        errors.push('missing entry with data.neighborhoods array');
      }
    }
  } else if (status === 200 && errors.length === 0) {
    errors.push('manifest JSON root must be an object');
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    parsed,
    errors,
  };
}

function extractUrlSlugs(text, prefix) {
  const regex = new RegExp(`https?://[^\\s)<]+/${prefix}/([a-z0-9-]+)(?=[)\\s/?#<]|$)`, 'g');
  const slugs = [];
  for (const match of text.matchAll(regex)) {
    slugs.push(match[1]);
  }
  return slugs;
}

export function evaluateLlmsTxtResponse({
  url,
  status,
  body,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedSpecVersion = EXPECTED_ARD_SPEC_VERSION,
  expectedLaunchSlugs = EXPECTED_LAUNCH_SLUGS,
  expectedBairroSlugs = EXPECTED_BAIRRO_SLUGS,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const versionMatches = [...body.matchAll(/\bARD\s+v([0-9]+(?:\.[0-9]+)*)\b/g)];
    if (versionMatches.length === 0) {
      errors.push(`missing "ARD v${expectedSpecVersion}" reference`);
    } else {
      for (const match of versionMatches) {
        if (match[1] !== expectedSpecVersion) {
          errors.push(
            `ARD version mismatch: expected "ARD v${expectedSpecVersion}", found "ARD v${match[1]}"`,
          );
        }
      }
    }

    const requiredLinks = [
      `${expectedCanonicalOrigin}/.well-known/ard.json`,
      `${expectedCanonicalOrigin}/.well-known/ai-catalog.json`,
      `${expectedCanonicalOrigin}/sitemap.xml`,
    ];
    for (const requiredLink of requiredLinks) {
      if (!body.includes(requiredLink)) {
        errors.push(`missing expected link "${requiredLink}"`);
      }
    }

    const launchSlugs = extractUrlSlugs(body, 'lancamentos');
    const bairroSlugs = extractUrlSlugs(body, 'bairros');
    compareSlugSets('llms.txt launches', launchSlugs, expectedLaunchSlugs, errors);
    compareSlugSets('llms.txt neighborhoods', bairroSlugs, expectedBairroSlugs, errors);
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    errors,
  };
}

export function evaluateSitemapResponse({
  url,
  status,
  body,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedLaunchSlugs = EXPECTED_LAUNCH_SLUGS,
  expectedBairroSlugs = EXPECTED_BAIRRO_SLUGS,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    if (!body.includes('<urlset')) {
      errors.push('response does not contain a <urlset> XML root');
    }

    const locs = new Set();
    for (const match of body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
      locs.add(match[1].trim());
    }

    if (locs.size === 0) {
      errors.push('sitemap contains zero <loc> entries');
    } else {
      const requiredUrls = [
        expectedCanonicalOrigin,
        `${expectedCanonicalOrigin}/lancamentos`,
        `${expectedCanonicalOrigin}/bairros`,
        `${expectedCanonicalOrigin}/privacidade`,
        `${expectedCanonicalOrigin}/termos`,
        ...expectedLaunchSlugs.map((slug) => `${expectedCanonicalOrigin}/lancamentos/${slug}`),
        ...expectedBairroSlugs.map((slug) => `${expectedCanonicalOrigin}/bairros/${slug}`),
      ];

      for (const requiredUrl of requiredUrls) {
        const hasMatch =
          locs.has(requiredUrl) ||
          (requiredUrl === expectedCanonicalOrigin && locs.has(`${expectedCanonicalOrigin}/`));
        if (!hasMatch) {
          errors.push(`missing <loc> entry "${requiredUrl}"`);
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    errors,
  };
}

function collectOffersFromJsonLd(node, offers = []) {
  if (!node || typeof node !== 'object') {
    return offers;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectOffersFromJsonLd(item, offers);
    }
    return offers;
  }

  if (node['@type'] === 'Offer') {
    offers.push(node);
  }

  if (node.offers) {
    if (Array.isArray(node.offers)) {
      for (const offer of node.offers) {
        if (offer && typeof offer === 'object' && offer['@type'] !== 'Offer') {
          offers.push(offer);
        }
      }
    } else if (typeof node.offers === 'object' && node.offers['@type'] !== 'Offer') {
      offers.push(node.offers);
    }
  }

  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') {
      collectOffersFromJsonLd(value, offers);
    }
  }

  return offers;
}

export function extractJsonLdBlocks(html) {
  const blocks = [];
  const scriptRegex =
    /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(scriptRegex)) {
    const raw = match[1].trim();
    if (raw) {
      blocks.push(raw);
    }
  }
  return blocks;
}

export function evaluateLaunchJsonLdResponse({
  url,
  status,
  body,
  expectedAvailability = EXPECTED_PREORDER_AVAILABILITY,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const blocks = extractJsonLdBlocks(body);
    if (blocks.length === 0) {
      errors.push('missing <script type="application/ld+json"> block');
    } else {
      const offers = [];
      for (let idx = 0; idx < blocks.length; idx++) {
        try {
          const parsed = JSON.parse(blocks[idx]);
          collectOffersFromJsonLd(parsed, offers);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          errors.push(`invalid JSON-LD block #${idx + 1}: ${message}`);
        }
      }

      if (offers.length === 0) {
        errors.push('JSON-LD does not contain any Offer entries');
      } else {
        for (let idx = 0; idx < offers.length; idx++) {
          const availability = offers[idx]?.availability;
          if (availability !== expectedAvailability) {
            errors.push(
              `JSON-LD offer #${idx + 1} availability mismatch: expected "${expectedAvailability}", got "${availability}"`,
            );
          }
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    errors,
  };
}

function decodeBasicHtmlEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export function extractHtmlTitle(html) {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) {
    return null;
  }
  return decodeBasicHtmlEntities(match[1]).replace(/\s+/g, ' ').trim();
}

export function evaluatePageTitleResponse({ url, status, body, expectedTitle }) {
  const errors = [];
  let actualTitle = null;

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    actualTitle = extractHtmlTitle(body);
    if (!actualTitle) {
      errors.push(`missing <title> element (expected "${expectedTitle}")`);
    } else if (actualTitle !== expectedTitle) {
      errors.push(`<title> mismatch: expected "${expectedTitle}", got "${actualTitle}"`);
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    title: actualTitle,
    errors,
  };
}

function buildProbeUrl(origin, probePath, cacheBustToken) {
  const base = `${origin}${probePath}`;
  if (!cacheBustToken) {
    return base;
  }
  const separator = probePath.includes('?') ? '&' : '?';
  return `${base}${separator}_cb=${encodeURIComponent(cacheBustToken)}`;
}

async function fetchTextOnce({ url, timeoutMs, fetchImpl }) {
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    const body = await response.text();
    return {
      ok: true,
      status: response.status,
      body,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      status: null,
      body: '',
      error: `request failed: ${message}`,
    };
  }
}

export function computeRetryDelayMs(attempt, retryDelayMs, backoffFactor, maxRetryDelayMs) {
  if (retryDelayMs <= 0) {
    return 0;
  }
  const scaled = Math.round(retryDelayMs * backoffFactor ** Math.max(0, attempt - 1));
  return Math.min(maxRetryDelayMs, scaled);
}

export async function verifyLiveProduction({
  origin = DEFAULT_ORIGIN,
  canonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  retries = DEFAULT_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  backoffFactor = DEFAULT_BACKOFF_FACTOR,
  maxRetryDelayMs = DEFAULT_MAX_RETRY_DELAY_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  cacheBust = false,
  expectedSpecVersion = EXPECTED_ARD_SPEC_VERSION,
  expectedTools = EXPECTED_WEBMCP_TOOLS,
  forbiddenTools = FORBIDDEN_WEBMCP_TOOLS,
  expectedLaunchSlugs = EXPECTED_LAUNCH_SLUGS,
  expectedOffPlanLaunchSlugs = EXPECTED_OFF_PLAN_LAUNCH_SLUGS,
  expectedBairroSlugs = EXPECTED_BAIRRO_SLUGS,
  expectedBuritisPath = EXPECTED_BURITIS_PATH,
  expectedBuritisTitle = EXPECTED_BURITIS_TITLE,
  fetchImpl = fetch,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  nowImpl = () => Date.now(),
} = {}) {
  const normalizedOrigin = normalizeOrigin(origin);
  const normalizedCanonicalOrigin = normalizeOrigin(canonicalOrigin);

  let lastResults = [];

  for (let attempt = 1; attempt <= retries; attempt++) {
    const cacheBustToken = cacheBust ? `${nowImpl()}-${attempt}` : '';

    const runEndpoint = async (label, probePath, evaluator) => {
      const requestUrl = buildProbeUrl(normalizedOrigin, probePath, cacheBustToken);
      const displayUrl = `${normalizedOrigin}${probePath}`;
      const fetched = await fetchTextOnce({ url: requestUrl, timeoutMs, fetchImpl });

      if (!fetched.ok) {
        return {
          ok: false,
          label,
          url: displayUrl,
          status: null,
          parsed: null,
          errors: [fetched.error],
        };
      }

      const evaluation = evaluator({
        url: displayUrl,
        status: fetched.status,
        body: fetched.body,
      });

      return {
        label,
        ...evaluation,
      };
    };

    const [ardResult, aiCatalogResult, llmsResult, sitemapResult, buritisResult, ...launchResults] =
      await Promise.all([
        runEndpoint('ARD manifest', '/.well-known/ard.json', (res) =>
          evaluateArdManifestResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
            expectedSpecVersion,
            expectedTools,
            forbiddenTools,
            expectedLaunchSlugs,
            expectedBairroSlugs,
          }),
        ),
        runEndpoint('AI catalog mirror', '/.well-known/ai-catalog.json', (res) =>
          evaluateArdManifestResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
            expectedSpecVersion,
            expectedTools,
            forbiddenTools,
            expectedLaunchSlugs,
            expectedBairroSlugs,
          }),
        ),
        runEndpoint('llms.txt', '/llms.txt', (res) =>
          evaluateLlmsTxtResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
            expectedSpecVersion,
            expectedLaunchSlugs,
            expectedBairroSlugs,
          }),
        ),
        runEndpoint('sitemap.xml', '/sitemap.xml', (res) =>
          evaluateSitemapResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
            expectedLaunchSlugs,
            expectedBairroSlugs,
          }),
        ),
        runEndpoint('Buritis SEO title', expectedBuritisPath, (res) =>
          evaluatePageTitleResponse({
            ...res,
            expectedTitle: expectedBuritisTitle,
          }),
        ),
        ...expectedOffPlanLaunchSlugs.map((slug) =>
          runEndpoint(`Launch PreOrder JSON-LD (${slug})`, `/lancamentos/${slug}`, (res) =>
            evaluateLaunchJsonLdResponse({
              ...res,
              expectedAvailability: EXPECTED_PREORDER_AVAILABILITY,
            }),
          ),
        ),
      ]);

    if (
      ardResult.parsed &&
      aiCatalogResult.parsed &&
      JSON.stringify(ardResult.parsed) !== JSON.stringify(aiCatalogResult.parsed)
    ) {
      aiCatalogResult.ok = false;
      aiCatalogResult.errors = [
        ...aiCatalogResult.errors,
        '/.well-known/ai-catalog.json payload diverges from /.well-known/ard.json',
      ];
    }

    lastResults = [
      ardResult,
      aiCatalogResult,
      llmsResult,
      sitemapResult,
      ...launchResults,
      buritisResult,
    ];

    if (lastResults.every((result) => result.ok)) {
      return {
        ok: true,
        attempts: attempt,
        results: lastResults,
      };
    }

    if (attempt < retries) {
      const delayMs = computeRetryDelayMs(attempt, retryDelayMs, backoffFactor, maxRetryDelayMs);
      if (delayMs > 0) {
        await sleepImpl(delayMs);
      }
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
  const summary = await verifyLiveProduction(options);

  for (const result of summary.results) {
    if (result.ok) {
      console.log(`PASS [${result.label}] ${result.url} (HTTP ${result.status})`);
    } else {
      console.error(`FAIL [${result.label}] ${result.url}: ${result.errors.join('; ')}`);
    }
  }

  if (!summary.ok) {
    const failedCount = summary.results.filter((result) => !result.ok).length;
    console.error(
      `Live production parity verification FAILED (${failedCount}/${summary.results.length} probes failed after ${summary.attempts} attempt(s)).`,
    );
    process.exit(1);
  }

  console.log(
    `Live production parity verification PASSED (${summary.results.length}/${summary.results.length} probes verified in ${summary.attempts} attempt(s)).`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(
      'Live production parity verification ERROR:',
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  });
}
