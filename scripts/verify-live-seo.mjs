#!/usr/bin/env node
/**
 * Live production SEO parity verifier for `https://meuterraco.com.br`.
 *
 * Checks against the live deployment:
 *   1. Trailing-slash canonical redirects (301/308) and `www.` -> apex redirect
 *   2. Static SEO artifacts (`robots.txt`, `sitemap.xml`, `llms.txt`, `.well-known/ard.json`)
 *   3. HTTP 200 and full HTML metadata / JSON-LD validation across all prerendered indexable routes
 *   4. HTTP 404 and `noindex` directive on unknown paths
 *
 * Usage:
 *   node scripts/verify-live-seo.mjs
 *   node scripts/verify-live-seo.mjs --base-url https://meuterraco.com.br
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBairrosCatalog, loadLancamentosCatalog } from './load-ts-catalog.mjs';
import {
  CANONICAL_SITE_URL,
  expandPrerenderRoutes,
  extractPrerenderRoutePatterns,
  validateNotFoundHtml,
  validatePrerenderedHtml,
} from './verify-prerender-routes.mjs';

const __filename = fileURLToPath(import.meta.url);

const NOINDEX_UTILITY_ROUTES = new Set(['comparar']);
const TRAILING_SLASH_CHECK_ROUTES = ['/lancamentos/', '/bairros/', '/privacidade/'];
const NOT_FOUND_PROBE_PATH = '/rota-inexistente-seo-parity-check';
const DEFAULT_TIMEOUT_MS = 15_000;

function normalizeBairroName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveBaseUrlFromArgs(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base-url' && argv[i + 1]) {
      return argv[i + 1].replace(/\/+$/, '');
    }
    if (arg.startsWith('--base-url=')) {
      return arg.slice('--base-url='.length).replace(/\/+$/, '');
    }
  }
  return (process.env['LIVE_SEO_BASE_URL'] || CANONICAL_SITE_URL).replace(/\/+$/, '');
}

async function fetchWithTimeout(fetchImpl, url, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveExpectedRoutesAndMetadata() {
  const [patterns, lancamentos, bairros] = await Promise.all([
    extractPrerenderRoutePatterns(),
    loadLancamentosCatalog(),
    loadBairrosCatalog(),
  ]);
  const allRoutes = await expandPrerenderRoutes(patterns);
  const indexableRoutes = allRoutes.filter((route) => !NOINDEX_UTILITY_ROUTES.has(route));

  const publishedLaunches = lancamentos.filter((item) => item && item.published !== false);
  const publishedBairros = bairros.filter((item) => item && item.published !== false);
  const bairrosWithLaunches = new Set();

  for (const bairro of publishedBairros) {
    const matchTargets = new Set(
      (Array.isArray(bairro.matchBairros) ? bairro.matchBairros : [bairro.nome]).map(
        normalizeBairroName,
      ),
    );
    if (publishedLaunches.some((launch) => matchTargets.has(normalizeBairroName(launch.bairro)))) {
      bairrosWithLaunches.add(bairro.slug.trim());
    }
  }

  return {
    indexableRoutes,
    publishedLaunches,
    publishedBairros,
    bairrosWithLaunches,
  };
}

function isRedirectStatus(status) {
  return status === 301 || status === 308;
}

function normalizeRedirectLocation(location, baseUrl) {
  if (!location) {
    return null;
  }
  try {
    return new URL(location, baseUrl).href;
  } catch {
    return location;
  }
}

/**
 * Runs live SEO parity checks against `baseUrl`.
 *
 * @param {{
 *   baseUrl?: string,
 *   fetchImpl?: typeof fetch,
 *   routes?: string[],
 *   bairrosWithLaunches?: Set<string>,
 *   publishedLaunches?: Array<{ slug: string }>,
 *   publishedBairros?: Array<{ slug: string }>,
 *   checkWwwRedirect?: boolean,
 *   timeoutMs?: number,
 * }} [options]
 */
export async function verifyLiveSeo(options = {}) {
  const baseUrl = (options.baseUrl ?? CANONICAL_SITE_URL).replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const resolved =
    options.routes && options.bairrosWithLaunches
      ? {
          indexableRoutes: options.routes,
          bairrosWithLaunches: options.bairrosWithLaunches,
          publishedLaunches: options.publishedLaunches ?? [],
          publishedBairros: options.publishedBairros ?? [],
        }
      : await resolveExpectedRoutesAndMetadata();

  const checks = [];
  const failures = [];

  const recordResult = (name, ok, detail) => {
    if (ok) {
      checks.push({ name, detail });
    } else {
      failures.push({ name, reason: detail });
    }
  };

  // 1. Canonical trailing-slash redirects
  for (const trailingPath of TRAILING_SLASH_CHECK_ROUTES) {
    const expectedTarget = `${baseUrl}${trailingPath.replace(/\/+$/, '')}`;
    const url = `${baseUrl}${trailingPath}`;
    try {
      const res = await fetchWithTimeout(fetchImpl, url, { redirect: 'manual' }, timeoutMs);
      const location = normalizeRedirectLocation(res.headers.get('location'), baseUrl);
      const ok = isRedirectStatus(res.status) && location === expectedTarget;
      recordResult(
        `redirect ${trailingPath}`,
        ok,
        ok
          ? `${res.status} -> ${location}`
          : `expected 301/308 to ${expectedTarget}, got ${res.status} -> ${location ?? '(none)'}`,
      );
    } catch (error) {
      recordResult(
        `redirect ${trailingPath}`,
        false,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  // Optional www -> apex canonical redirect when targeting apex domain
  const parsedBase = new URL(baseUrl);
  const shouldCheckWww =
    options.checkWwwRedirect ??
    (parsedBase.protocol === 'https:' && !parsedBase.hostname.startsWith('www.'));

  if (shouldCheckWww) {
    const wwwUrl = `${parsedBase.protocol}//www.${parsedBase.host}/`;
    try {
      const res = await fetchWithTimeout(fetchImpl, wwwUrl, { redirect: 'manual' }, timeoutMs);
      const location = normalizeRedirectLocation(res.headers.get('location'), baseUrl);
      const ok =
        isRedirectStatus(res.status) &&
        location !== null &&
        location.replace(/\/+$/, '') === baseUrl;
      recordResult(
        `redirect ${wwwUrl}`,
        ok,
        ok
          ? `${res.status} -> ${location}`
          : `expected 301/308 to ${baseUrl}, got ${res.status} -> ${location ?? '(none)'}`,
      );
    } catch (error) {
      recordResult(
        `redirect ${wwwUrl}`,
        false,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  // 2. Static SEO artifacts
  try {
    const robotsRes = await fetchWithTimeout(fetchImpl, `${baseUrl}/robots.txt`, {}, timeoutMs);
    const robotsText = await robotsRes.text();
    const ok =
      robotsRes.status === 200 &&
      /User-Agent:\s*\*/i.test(robotsText) &&
      robotsText.includes(`Sitemap: ${baseUrl}/sitemap.xml`);
    recordResult(
      '/robots.txt',
      ok,
      ok
        ? '200 OK with canonical Sitemap directive'
        : `status=${robotsRes.status}; missing User-Agent or canonical Sitemap: ${baseUrl}/sitemap.xml`,
    );
  } catch (error) {
    recordResult('/robots.txt', false, error instanceof Error ? error.message : String(error));
  }

  try {
    const sitemapRes = await fetchWithTimeout(fetchImpl, `${baseUrl}/sitemap.xml`, {}, timeoutMs);
    const sitemapXml = await sitemapRes.text();
    const locs = new Set(Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]));
    const missingLocs = resolved.indexableRoutes
      .map((route) => (route ? `${baseUrl}/${route}` : baseUrl))
      .filter((expectedLoc) => !locs.has(expectedLoc));
    const ok =
      sitemapRes.status === 200 && sitemapXml.includes('<urlset') && missingLocs.length === 0;
    recordResult(
      '/sitemap.xml',
      ok,
      ok
        ? `200 OK with all ${resolved.indexableRoutes.length} canonical URLs`
        : `status=${sitemapRes.status}; missing <loc>: ${missingLocs.join(', ') || 'invalid XML'}`,
    );
  } catch (error) {
    recordResult('/sitemap.xml', false, error instanceof Error ? error.message : String(error));
  }

  try {
    const llmsRes = await fetchWithTimeout(fetchImpl, `${baseUrl}/llms.txt`, {}, timeoutMs);
    const llmsText = await llmsRes.text();
    const missingEntries = [
      ...resolved.publishedLaunches.map((l) => `${baseUrl}/lancamentos/${l.slug}`),
      ...resolved.publishedBairros.map((b) => `${baseUrl}/bairros/${b.slug}`),
    ].filter((url) => !llmsText.includes(url));
    const ok =
      llmsRes.status === 200 && llmsText.includes('# Terraço') && missingEntries.length === 0;
    recordResult(
      '/llms.txt',
      ok,
      ok
        ? '200 OK with published launch and neighborhood URLs'
        : `status=${llmsRes.status}; missing entries: ${missingEntries.join(', ') || 'missing heading'}`,
    );
  } catch (error) {
    recordResult('/llms.txt', false, error instanceof Error ? error.message : String(error));
  }

  try {
    const ardRes = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}/.well-known/ard.json`,
      {},
      timeoutMs,
    );
    const ardText = await ardRes.text();
    let ardError = null;
    try {
      const parsed = JSON.parse(ardText);
      if (
        parsed?.specVersion !== '1.0' ||
        !Array.isArray(parsed?.entries) ||
        parsed.entries.length < 3
      ) {
        ardError = 'invalid specVersion or missing entries';
      }
    } catch (error) {
      ardError = error instanceof Error ? error.message : String(error);
    }
    const ok = ardRes.status === 200 && ardError === null;
    recordResult(
      '/.well-known/ard.json',
      ok,
      ok ? '200 OK valid ARD 1.0 JSON' : `status=${ardRes.status}; ${ardError}`,
    );
  } catch (error) {
    recordResult(
      '/.well-known/ard.json',
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 3. All indexable prerendered routes: HTTP 200 + full HTML SEO metadata & JSON-LD
  for (const route of resolved.indexableRoutes) {
    const routePath = route ? `/${route}` : '/';
    const url = route ? `${baseUrl}/${route}` : `${baseUrl}/`;
    try {
      const res = await fetchWithTimeout(fetchImpl, url, {}, timeoutMs);
      if (res.status !== 200) {
        recordResult(`route ${routePath}`, false, `expected HTTP 200, got ${res.status}`);
        continue;
      }
      const html = await res.text();
      const bairroSlug = route.startsWith('bairros/') ? route.slice('bairros/'.length) : null;
      const requireNonEmptyItemList =
        bairroSlug !== null && resolved.bairrosWithLaunches.has(bairroSlug);
      const htmlErrors = validatePrerenderedHtml(html, {
        route,
        siteUrl: baseUrl,
        strictMetadata: true,
        requireNonEmptyItemList,
      });
      recordResult(
        `route ${routePath}`,
        htmlErrors.length === 0,
        htmlErrors.length === 0 ? '200 OK metadata & JSON-LD valid' : htmlErrors.join('; '),
      );
    } catch (error) {
      recordResult(
        `route ${routePath}`,
        false,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  // 4. Unknown route returns HTTP 404 with noindex
  try {
    const notFoundRes = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}${NOT_FOUND_PROBE_PATH}`,
      {},
      timeoutMs,
    );
    const notFoundHtml = await notFoundRes.text();
    const notFoundErrors = validateNotFoundHtml(notFoundHtml);
    const ok = notFoundRes.status === 404 && notFoundErrors.length === 0;
    recordResult(
      `404 ${NOT_FOUND_PROBE_PATH}`,
      ok,
      ok
        ? '404 Not Found with noindex'
        : `status=${notFoundRes.status}; ${notFoundErrors.join('; ') || 'expected 404 status'}`,
    );
  } catch (error) {
    recordResult(
      `404 ${NOT_FOUND_PROBE_PATH}`,
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  return { baseUrl, checks, failures };
}

async function main() {
  const baseUrl = resolveBaseUrlFromArgs();
  const { checks, failures } = await verifyLiveSeo({ baseUrl });

  console.log(`Live SEO parity report for ${baseUrl}:`);
  for (const check of checks) {
    console.log(`  [PASS] ${check.name}: ${check.detail}`);
  }

  if (failures.length > 0) {
    console.error(
      `\nLive SEO parity failed (${failures.length} check${failures.length === 1 ? '' : 's'}):`,
    );
    for (const failure of failures) {
      console.error(`  [FAIL] ${failure.name}: ${failure.reason}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`\nAll ${checks.length} live SEO parity checks passed.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
