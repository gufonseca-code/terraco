#!/usr/bin/env node
/**
 * Verifies live production parity on https://meuterraco.com.br across:
 *   1. `/.well-known/ard.json` and `/.well-known/ai-catalog.json`:
 *      - HTTP 200, valid JSON, `specVersion: "1.0"`, identical normalized payload.
 *      - Advertises ONLY registered WebMCP tools (`list_launches`, `get_launch_details`,
 *        `list_neighborhoods`, `get_neighborhood_details`) and zero phantom tools (`search_launches`, `filter_launches`).
 *      - Contains all published launch and neighborhood slugs with matching URLs.
 *   2. `/llms.txt`:
 *      - HTTP 200, references `ARD v1.0`, links to `/.well-known/ard.json`,
 *        `/.well-known/ai-catalog.json`, and `/sitemap.xml`, and includes all
 *        published launch and neighborhood URLs.
 *   3. `/sitemap.xml`:
 *      - HTTP 200, valid `<urlset>` XML including all 14 indexed routes (5 static +
 *        4 launches + 5 neighborhoods) with a valid `<lastmod>` on every `<url>`.
 *   4. `/robots.txt`:
 *      - HTTP 200, includes AI search/training crawler directives, default `Allow: /`,
 *        `Sitemap`, and `/llms.txt` pointer.
 *   5. `/LANCAMENTOS`:
 *      - HTTP 301 redirect to `/lancamentos` (preserving canonical lowercase path).
 *   6. `/` (homepage):
 *      - HTTP 200, exposes non-sensitive `X-App-Release` header (matching `--expected-release`
 *        when provided) and renders the desktop hero image (`hero-lead-cover-image`)
 *        with `fetchpriority="high"` and without `loading="lazy"`.
 *   7. `/bairros`:
 *      - HTTP 200, renders `<img>` elements with zero empty or missing `alt` attributes.
 *   8. `/lancamentos?q=buritis`:
 *      - HTTP 200, emits both `X-Robots-Tag: noindex, follow` header and
 *        `<meta name="robots" content="noindex, follow">`.
 *   9. All 9 launch and neighborhood detail pages:
 *      - HTTP 200, 1200x630 JPEG `og:image` tags (`og:image`, `og:image:type`,
 *        `og:image:width`, `og:image:height`).
 *      - Off-plan launch detail pages and neighborhood detail pages with direct
 *        launches emit `https://schema.org/PreOrder` JSON-LD offers (never `InStock`).
 *      - `/bairros/buritis` `<title>` matches `Morar no Buritis, Belo Horizonte | Terraço`.
 *
 * Read-only with zero required cloud secrets or external npm dependencies so it
 * can run safely in scheduled GitHub Actions workflows with `contents: read`.
 *
 * Usage:
 *   node scripts/verify-live-production.mjs
 *   node scripts/verify-live-production.mjs --retries 6 --retry-delay-ms 10000 --cache-bust
 *   node scripts/verify-live-production.mjs --origin http://127.0.0.1:4100 --expected-release abc1234
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ORIGIN = 'https://meuterraco.com.br';
export const DEFAULT_CANONICAL_ORIGIN = 'https://meuterraco.com.br';
export const EXPECTED_ARD_SPEC_VERSION = '1.0';
export const EXPECTED_WEBMCP_TOOLS = [
  'list_launches',
  'get_launch_details',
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
export const EXPECTED_BAIRRO_WITH_LAUNCHES_SLUGS = [
  'estoril',
  'prado',
  'santa-efigenia',
  'serrano',
];
export const EXPECTED_PREORDER_AVAILABILITY = 'https://schema.org/PreOrder';
export const EXPECTED_BURITIS_PATH = '/bairros/buritis';
export const EXPECTED_BURITIS_TITLE = 'Morar no Buritis, Belo Horizonte | Terraço';
export const EXPECTED_OG_IMAGE_WIDTH = '1200';
export const EXPECTED_OG_IMAGE_HEIGHT = '630';
export const EXPECTED_OG_IMAGE_TYPE = 'image/jpeg';
export const EXPECTED_AI_SEARCH_CRAWLERS = ['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot'];
export const EXPECTED_AI_TRAINING_CRAWLERS = ['GPTBot', 'ClaudeBot', 'Google-Extended'];
export const EXPECTED_FILTERED_CATALOG_PATH = '/lancamentos?q=buritis';
export const EXPECTED_NOINDEX_DIRECTIVE = 'noindex, follow';
export const EXPECTED_UPPERCASE_REDIRECT_PATH = '/LANCAMENTOS';
export const EXPECTED_UPPERCASE_REDIRECT_TARGET = '/lancamentos';
export const EXPECTED_HERO_IMAGE_TESTID = 'hero-lead-cover-image';
export const EXPECTED_RELEASE_HEADER = 'x-app-release';

export const DEFAULT_RETRIES = 1;
export const DEFAULT_RETRY_DELAY_MS = 5_000;
export const DEFAULT_BACKOFF_FACTOR = 1.5;
export const DEFAULT_MAX_RETRY_DELAY_MS = 60_000;
export const DEFAULT_TIMEOUT_MS = 15_000;

const ISO_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const SAFE_RELEASE_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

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
  let expectedRelease = (env.LIVE_PRODUCTION_EXPECTED_RELEASE || '').trim();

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
    } else if (arg === '--expected-release') {
      expectedRelease = nextValue().trim();
    } else if (arg.startsWith('--expected-release=')) {
      expectedRelease = arg.slice('--expected-release='.length).trim();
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
    expectedRelease,
  };
}

function normalizeHeaders(headers) {
  const map = new Map();
  if (!headers) {
    return map;
  }
  if (typeof headers.entries === 'function') {
    for (const [key, value] of headers.entries()) {
      map.set(key.toLowerCase(), String(value));
    }
    return map;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined && value !== null) {
      map.set(key.toLowerCase(), Array.isArray(value) ? value.join(', ') : String(value));
    }
  }
  return map;
}

function getHeader(headers, name) {
  const normalized = normalizeHeaders(headers);
  return normalized.get(name.toLowerCase()) ?? null;
}

function normalizeRobotsDirective(value) {
  return value
    .toLowerCase()
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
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

function parseHtmlAttributes(tag) {
  const attrs = new Map();
  const attrRegex =
    /\s([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const tagBody = tag.replace(/^<\s*[a-zA-Z0-9-]+/, '').replace(/\/?>$/, '');
  for (const match of tagBody.matchAll(attrRegex)) {
    const name = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    attrs.set(name, decodeBasicHtmlEntities(rawValue));
  }
  return attrs;
}

function extractMetaContent(html, attrName, attrValue) {
  const metaRegex = /<meta\b[^>]*>/gi;
  const targetName = attrName.toLowerCase();
  const targetValue = attrValue.toLowerCase();
  for (const match of html.matchAll(metaRegex)) {
    const attrs = parseHtmlAttributes(match[0]);
    if ((attrs.get(targetName) ?? '').trim().toLowerCase() === targetValue) {
      return attrs.has('content') ? (attrs.get('content') ?? '').trim() : null;
    }
  }
  return null;
}

function extractImgTags(html) {
  const imgs = [];
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    imgs.push(parseHtmlAttributes(match[0]));
  }
  return imgs;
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

    const urlEntries = new Map();
    for (const match of body.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
      const block = match[1];
      const locMatch = /<loc>\s*([^<\s]+)\s*<\/loc>/i.exec(block);
      if (!locMatch) {
        errors.push('found <url> block missing <loc> element');
        continue;
      }
      const loc = locMatch[1].trim();
      const lastmodMatch = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i.exec(block);
      const lastmod = lastmodMatch ? lastmodMatch[1].trim() : null;
      urlEntries.set(loc, lastmod);

      if (!lastmod) {
        errors.push(`missing <lastmod> for "${loc}"`);
      } else if (!ISO_DATE_PATTERN.test(lastmod) || Number.isNaN(Date.parse(lastmod))) {
        errors.push(`invalid <lastmod> "${lastmod}" for "${loc}"`);
      }
    }

    if (urlEntries.size === 0) {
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
          urlEntries.has(requiredUrl) ||
          (requiredUrl === expectedCanonicalOrigin &&
            urlEntries.has(`${expectedCanonicalOrigin}/`));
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

export function evaluateRobotsTxtResponse({
  url,
  status,
  body,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedSearchCrawlers = EXPECTED_AI_SEARCH_CRAWLERS,
  expectedTrainingCrawlers = EXPECTED_AI_TRAINING_CRAWLERS,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const normalizedBody = body.replace(/\r\n/g, '\n');
    const agentDirectives = new Map();
    let currentAgents = [];
    let sawRuleForCurrentGroup = false;

    for (const rawLine of normalizedBody.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }
      const uaMatch = /^user-agent\s*:\s*(.+)$/i.exec(line);
      if (uaMatch) {
        const agent = uaMatch[1].trim();
        if (sawRuleForCurrentGroup) {
          currentAgents = [agent];
          sawRuleForCurrentGroup = false;
        } else {
          currentAgents.push(agent);
        }
        if (!agentDirectives.has(agent)) {
          agentDirectives.set(agent, []);
        }
        continue;
      }

      const ruleMatch = /^(allow|disallow)\s*:\s*(.*)$/i.exec(line);
      if (ruleMatch && currentAgents.length > 0) {
        sawRuleForCurrentGroup = true;
        const directive = `${ruleMatch[1].toLowerCase()}:${ruleMatch[2].trim()}`;
        for (const agent of currentAgents) {
          agentDirectives.get(agent)?.push(directive);
        }
      }
    }

    for (const bot of expectedSearchCrawlers) {
      const directives = agentDirectives.get(bot) ?? [];
      if (!directives.includes('allow:/')) {
        errors.push(`missing "User-agent: ${bot}" with "Allow: /"`);
      }
    }

    for (const bot of expectedTrainingCrawlers) {
      const directives = agentDirectives.get(bot) ?? [];
      if (!directives.includes('disallow:/')) {
        errors.push(`missing "User-agent: ${bot}" with "Disallow: /"`);
      }
    }

    const wildcardDirectives = agentDirectives.get('*') ?? [];
    if (!wildcardDirectives.includes('allow:/')) {
      errors.push('missing default "User-agent: *" with "Allow: /"');
    }

    const expectedSitemap = `Sitemap: ${expectedCanonicalOrigin}/sitemap.xml`;
    if (!normalizedBody.includes(expectedSitemap)) {
      errors.push(`missing "${expectedSitemap}"`);
    }

    const expectedLlmsUrl = `${expectedCanonicalOrigin}/llms.txt`;
    if (!normalizedBody.includes(expectedLlmsUrl)) {
      errors.push(`missing /llms.txt reference "${expectedLlmsUrl}"`);
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    errors,
  };
}

export function evaluateUppercaseRedirectResponse({
  url,
  status,
  headers,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedTargetPath = EXPECTED_UPPERCASE_REDIRECT_TARGET,
}) {
  const errors = [];
  const location = getHeader(headers, 'location');

  if (status !== 301) {
    errors.push(`expected HTTP 301, got HTTP ${status}`);
  }

  if (!location) {
    errors.push(`missing Location header (expected redirect to "${expectedTargetPath}")`);
  } else {
    try {
      const canonical = new URL(expectedCanonicalOrigin);
      const resolved = new URL(location, canonical);
      if (resolved.origin !== canonical.origin) {
        errors.push(
          `redirect origin mismatch: expected "${canonical.origin}", got "${resolved.origin}" (Location: "${location}")`,
        );
      }
      if (resolved.pathname !== expectedTargetPath) {
        errors.push(
          `redirect target mismatch: expected pathname "${expectedTargetPath}", got "${resolved.pathname}" (Location: "${location}")`,
        );
      }
    } catch {
      errors.push(`invalid Location header "${location}"`);
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    location,
    errors,
  };
}

export function evaluateReleaseHeaderResponse({
  url,
  status,
  headers,
  expectedRelease = '',
  headerName = EXPECTED_RELEASE_HEADER,
}) {
  const errors = [];
  const actualRelease = getHeader(headers, headerName)?.trim() ?? null;

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else if (!actualRelease) {
    errors.push(`missing ${headerName} response header`);
  } else if (actualRelease.toLowerCase() === 'unknown') {
    errors.push(`${headerName} resolved to "unknown"`);
  } else if (!SAFE_RELEASE_ID_PATTERN.test(actualRelease)) {
    errors.push(`${headerName} contains invalid format "${actualRelease}"`);
  } else if (expectedRelease && actualRelease !== expectedRelease) {
    errors.push(
      `release mismatch on ${headerName}: expected "${expectedRelease}", got "${actualRelease}"`,
    );
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    release: actualRelease,
    errors,
  };
}

export function evaluateHeroLcpResponse({
  url,
  status,
  body,
  expectedTestId = EXPECTED_HERO_IMAGE_TESTID,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const imgs = extractImgTags(body);
    const heroImg = imgs.find((attrs) => attrs.get('data-testid') === expectedTestId);
    if (!heroImg) {
      errors.push(`missing hero image <img data-testid="${expectedTestId}">`);
    } else {
      const fetchPriority = (heroImg.get('fetchpriority') ?? '').trim().toLowerCase();
      const loading = (heroImg.get('loading') ?? '').trim().toLowerCase();
      if (fetchPriority !== 'high') {
        errors.push(
          `hero image missing fetchpriority="high" (got "${heroImg.get('fetchpriority') ?? '(absent)'}")`,
        );
      }
      if (loading === 'lazy') {
        errors.push('hero image must not have loading="lazy"');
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

export function evaluateBairrosAltResponse({ url, status, body }) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const mainMatch = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(body);
    const scopeHtml = mainMatch ? mainMatch[1] : body;
    const imgs = extractImgTags(scopeHtml).filter(
      (attrs) => (attrs.get('aria-hidden') ?? '').trim().toLowerCase() !== 'true',
    );
    if (imgs.length === 0) {
      errors.push('expected at least one content <img> element on /bairros, found 0');
    } else {
      const emptyAlts = [];
      for (const attrs of imgs) {
        const alt = attrs.get('alt');
        if (alt === undefined || alt.trim().length === 0) {
          emptyAlts.push(attrs.get('src') || attrs.get('ngsrc') || '(no src)');
        }
      }
      if (emptyAlts.length > 0) {
        errors.push(
          `found ${emptyAlts.length} <img> element(s) with empty or missing alt attribute (${emptyAlts.slice(0, 3).join(', ')})`,
        );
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

export function evaluateFilteredCatalogNoindexResponse({
  url,
  status,
  headers,
  body,
  expectedDirective = EXPECTED_NOINDEX_DIRECTIVE,
}) {
  const errors = [];
  const normalizedExpected = normalizeRobotsDirective(expectedDirective);

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const headerValue = getHeader(headers, 'x-robots-tag');
    if (!headerValue) {
      errors.push(`missing X-Robots-Tag header (expected "${expectedDirective}")`);
    } else if (normalizeRobotsDirective(headerValue) !== normalizedExpected) {
      errors.push(`X-Robots-Tag mismatch: expected "${expectedDirective}", got "${headerValue}"`);
    }

    const metaRobots = extractMetaContent(body, 'name', 'robots');
    if (!metaRobots) {
      errors.push(`missing <meta name="robots"> tag (expected "${expectedDirective}")`);
    } else if (normalizeRobotsDirective(metaRobots) !== normalizedExpected) {
      errors.push(
        `<meta name="robots"> mismatch: expected "${expectedDirective}", got "${metaRobots}"`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    url,
    status,
    errors,
  };
}

export function evaluateOgImageResponse({
  url,
  status,
  body,
  expectedCanonicalOrigin = DEFAULT_CANONICAL_ORIGIN,
  expectedWidth = EXPECTED_OG_IMAGE_WIDTH,
  expectedHeight = EXPECTED_OG_IMAGE_HEIGHT,
  expectedType = EXPECTED_OG_IMAGE_TYPE,
}) {
  const errors = [];

  if (status !== 200) {
    errors.push(`expected HTTP 200, got HTTP ${status}`);
  } else {
    const ogImage = extractMetaContent(body, 'property', 'og:image');
    const ogImageType = extractMetaContent(body, 'property', 'og:image:type');
    const ogImageWidth = extractMetaContent(body, 'property', 'og:image:width');
    const ogImageHeight = extractMetaContent(body, 'property', 'og:image:height');

    if (!ogImage) {
      errors.push('missing <meta property="og:image">');
    } else {
      const cleanImageUrl = ogImage.split(/[?#]/, 1)[0] ?? '';
      if (!cleanImageUrl.startsWith(`${expectedCanonicalOrigin}/`)) {
        errors.push(
          `og:image must use canonical origin "${expectedCanonicalOrigin}", got "${ogImage}"`,
        );
      }
      if (!/\.jpe?g$/i.test(cleanImageUrl)) {
        errors.push(`og:image must point to a JPEG asset (.jpg/.jpeg), got "${ogImage}"`);
      }
    }

    if (ogImageType !== expectedType) {
      errors.push(
        `og:image:type mismatch: expected "${expectedType}", got "${ogImageType ?? '(missing)'}"`,
      );
    }
    if (ogImageWidth !== String(expectedWidth)) {
      errors.push(
        `og:image:width mismatch: expected "${expectedWidth}", got "${ogImageWidth ?? '(missing)'}"`,
      );
    }
    if (ogImageHeight !== String(expectedHeight)) {
      errors.push(
        `og:image:height mismatch: expected "${expectedHeight}", got "${ogImageHeight ?? '(missing)'}"`,
      );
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

async function fetchTextOnce({ url, timeoutMs, fetchImpl, redirect = 'follow' }) {
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect,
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
      headers: normalizeHeaders(response.headers),
      body,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      status: null,
      headers: new Map(),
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
  expectedRelease = '',
  expectedSpecVersion = EXPECTED_ARD_SPEC_VERSION,
  expectedTools = EXPECTED_WEBMCP_TOOLS,
  forbiddenTools = FORBIDDEN_WEBMCP_TOOLS,
  expectedLaunchSlugs = EXPECTED_LAUNCH_SLUGS,
  expectedOffPlanLaunchSlugs = EXPECTED_OFF_PLAN_LAUNCH_SLUGS,
  expectedBairroSlugs = EXPECTED_BAIRRO_SLUGS,
  expectedBairroWithLaunchesSlugs = EXPECTED_BAIRRO_WITH_LAUNCHES_SLUGS,
  expectedBuritisPath = EXPECTED_BURITIS_PATH,
  expectedBuritisTitle = EXPECTED_BURITIS_TITLE,
  fetchImpl = fetch,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  nowImpl = () => Date.now(),
} = {}) {
  const normalizedOrigin = normalizeOrigin(origin);
  const normalizedCanonicalOrigin = normalizeOrigin(canonicalOrigin);
  const bairroWithLaunchesSet = new Set(expectedBairroWithLaunchesSlugs);

  let lastResults = [];

  for (let attempt = 1; attempt <= retries; attempt++) {
    const cacheBustToken = cacheBust ? `${nowImpl()}-${attempt}` : '';

    const fetchProbe = async (probePath, options = {}) => {
      const requestUrl = buildProbeUrl(normalizedOrigin, probePath, cacheBustToken);
      const displayUrl = `${normalizedOrigin}${probePath}`;
      const fetched = await fetchTextOnce({
        url: requestUrl,
        timeoutMs,
        fetchImpl,
        redirect: options.redirect ?? 'follow',
      });
      return { displayUrl, fetched };
    };

    const evaluateFetched = (label, probe, evaluator) => {
      if (!probe.fetched.ok) {
        return {
          ok: false,
          label,
          url: probe.displayUrl,
          status: null,
          parsed: null,
          errors: [probe.fetched.error],
        };
      }

      const evaluation = evaluator({
        url: probe.displayUrl,
        status: probe.fetched.status,
        headers: probe.fetched.headers,
        body: probe.fetched.body,
      });

      return {
        label,
        ...evaluation,
      };
    };

    const [
      ardProbe,
      aiCatalogProbe,
      llmsProbe,
      sitemapProbe,
      robotsProbe,
      homeProbe,
      bairrosIndexProbe,
      filteredCatalogProbe,
      uppercaseRedirectProbe,
      launchProbes,
      bairroProbes,
    ] = await Promise.all([
      fetchProbe('/.well-known/ard.json'),
      fetchProbe('/.well-known/ai-catalog.json'),
      fetchProbe('/llms.txt'),
      fetchProbe('/sitemap.xml'),
      fetchProbe('/robots.txt'),
      fetchProbe('/'),
      fetchProbe('/bairros'),
      fetchProbe(EXPECTED_FILTERED_CATALOG_PATH),
      fetchProbe(EXPECTED_UPPERCASE_REDIRECT_PATH, { redirect: 'manual' }),
      Promise.all(
        expectedLaunchSlugs.map(async (slug) => ({
          slug,
          probe: await fetchProbe(`/lancamentos/${slug}`),
        })),
      ),
      Promise.all(
        expectedBairroSlugs.map(async (slug) => ({
          slug,
          probe: await fetchProbe(`/bairros/${slug}`),
        })),
      ),
    ]);

    const ardResult = evaluateFetched('ARD manifest', ardProbe, (res) =>
      evaluateArdManifestResponse({
        ...res,
        expectedCanonicalOrigin: normalizedCanonicalOrigin,
        expectedSpecVersion,
        expectedTools,
        forbiddenTools,
        expectedLaunchSlugs,
        expectedBairroSlugs,
      }),
    );

    const aiCatalogResult = evaluateFetched('AI catalog mirror', aiCatalogProbe, (res) =>
      evaluateArdManifestResponse({
        ...res,
        expectedCanonicalOrigin: normalizedCanonicalOrigin,
        expectedSpecVersion,
        expectedTools,
        forbiddenTools,
        expectedLaunchSlugs,
        expectedBairroSlugs,
      }),
    );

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

    const llmsResult = evaluateFetched('llms.txt', llmsProbe, (res) =>
      evaluateLlmsTxtResponse({
        ...res,
        expectedCanonicalOrigin: normalizedCanonicalOrigin,
        expectedSpecVersion,
        expectedLaunchSlugs,
        expectedBairroSlugs,
      }),
    );

    const sitemapResult = evaluateFetched('sitemap.xml', sitemapProbe, (res) =>
      evaluateSitemapResponse({
        ...res,
        expectedCanonicalOrigin: normalizedCanonicalOrigin,
        expectedLaunchSlugs,
        expectedBairroSlugs,
      }),
    );

    const robotsResult = evaluateFetched('robots.txt', robotsProbe, (res) =>
      evaluateRobotsTxtResponse({
        ...res,
        expectedCanonicalOrigin: normalizedCanonicalOrigin,
      }),
    );

    const releaseResult = evaluateFetched('Release metadata header', homeProbe, (res) =>
      evaluateReleaseHeaderResponse({
        ...res,
        expectedRelease,
      }),
    );

    const heroLcpResult = evaluateFetched('Homepage hero LCP priority', homeProbe, (res) =>
      evaluateHeroLcpResponse(res),
    );

    const bairrosAltResult = evaluateFetched('Bairros image alt text', bairrosIndexProbe, (res) =>
      evaluateBairrosAltResponse(res),
    );

    const filteredCatalogResult = evaluateFetched(
      'Filtered catalog noindex',
      filteredCatalogProbe,
      (res) => evaluateFilteredCatalogNoindexResponse(res),
    );

    const uppercaseRedirectResult = evaluateFetched(
      'Uppercase path 301 redirect',
      uppercaseRedirectProbe,
      (res) =>
        evaluateUppercaseRedirectResponse({
          ...res,
          expectedCanonicalOrigin: normalizedCanonicalOrigin,
        }),
    );

    const offPlanSet = new Set(expectedOffPlanLaunchSlugs);
    const launchResults = [];
    for (const { slug, probe } of launchProbes) {
      if (offPlanSet.has(slug)) {
        launchResults.push(
          evaluateFetched(`Launch PreOrder JSON-LD (${slug})`, probe, (res) =>
            evaluateLaunchJsonLdResponse({
              ...res,
              expectedAvailability: EXPECTED_PREORDER_AVAILABILITY,
            }),
          ),
        );
      }
      launchResults.push(
        evaluateFetched(`Launch OG image (${slug})`, probe, (res) =>
          evaluateOgImageResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
          }),
        ),
      );
    }

    const bairroResults = [];
    for (const { slug, probe } of bairroProbes) {
      bairroResults.push(
        evaluateFetched(`Bairro OG image (${slug})`, probe, (res) =>
          evaluateOgImageResponse({
            ...res,
            expectedCanonicalOrigin: normalizedCanonicalOrigin,
          }),
        ),
      );
      if (bairroWithLaunchesSet.has(slug)) {
        bairroResults.push(
          evaluateFetched(`Bairro PreOrder JSON-LD (${slug})`, probe, (res) =>
            evaluateLaunchJsonLdResponse({
              ...res,
              expectedAvailability: EXPECTED_PREORDER_AVAILABILITY,
            }),
          ),
        );
      }
      if (`/bairros/${slug}` === expectedBuritisPath) {
        bairroResults.push(
          evaluateFetched('Buritis SEO title', probe, (res) =>
            evaluatePageTitleResponse({
              ...res,
              expectedTitle: expectedBuritisTitle,
            }),
          ),
        );
      }
    }

    lastResults = [
      releaseResult,
      ardResult,
      aiCatalogResult,
      llmsResult,
      sitemapResult,
      robotsResult,
      uppercaseRedirectResult,
      filteredCatalogResult,
      heroLcpResult,
      bairrosAltResult,
      ...launchResults,
      ...bairroResults,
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
      const detail = result.release ? ` [release=${result.release}]` : '';
      console.log(`PASS [${result.label}] ${result.url} (HTTP ${result.status})${detail}`);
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
