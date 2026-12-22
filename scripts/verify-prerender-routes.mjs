#!/usr/bin/env node
/**
 * Verifies that every `RenderMode.Prerender` route configured in
 * `apps/web-seo/src/app/app.routes.server.ts` produced a non-empty `index.html`
 * under `apps/web-seo/dist/web-seo/browser/` without 404 or error fallback markers.
 *
 * Parameterized routes are expanded from the canonical TypeScript catalogs
 * (`LANCAMENTOS`, `BAIRROS_BH`) filtered by `published !== false` to match
 * `FirestoreCatalogStore` (`LancamentosService` / `BairrosService`).
 *
 * Usage:
 *   node scripts/verify-prerender-routes.mjs
 *   npm run verify:prerender
 */

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { loadBairrosCatalog, loadLancamentosCatalog } from './load-ts-catalog.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const SERVER_ROUTES_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/app.routes.server.ts');

export const DIST_BROWSER_DIR = path.join(ROOT_DIR, 'apps/web-seo/dist/web-seo/browser');

const PARAM_SEGMENT_PATTERN = /(?:^|\/):[^/]+/;
const NOINDEX_UTILITY_ROUTES = new Set(['comparar']);

export const CANONICAL_SITE_URL = 'https://meuterraco.com.br';
export const TITLE_MIN_LENGTH = 15;
export const TITLE_MAX_LENGTH = 70;
export const DESCRIPTION_MIN_LENGTH = 50;
export const DESCRIPTION_MAX_LENGTH = 260;

function getPublishedSlugs(items, catalogName) {
  const slugs = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    if (item.published === false) {
      continue;
    }
    if (typeof item.slug !== 'string' || item.slug.trim().length === 0) {
      throw new Error(`Published entry in ${catalogName} is missing a valid string "slug".`);
    }
    slugs.push(item.slug.trim());
  }

  if (slugs.length === 0) {
    throw new Error(`No published slugs found in ${catalogName}.`);
  }

  return slugs;
}

const PARAMETERIZED_ROUTE_RESOLVERS = new Map([
  [
    'lancamentos/:slug',
    async () =>
      getPublishedSlugs(await loadLancamentosCatalog(), 'LANCAMENTOS').map(
        (slug) => `lancamentos/${slug}`,
      ),
  ],
  [
    'bairros/:slug',
    async () =>
      getPublishedSlugs(await loadBairrosCatalog(), 'BAIRROS_BH').map((slug) => `bairros/${slug}`),
  ],
]);

function hasExportModifier(node) {
  return Boolean(node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword));
}

function unwrapExpression(expr) {
  let current = expr;
  while (
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isParenthesizedExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function getPropertyName(nameNode) {
  if (
    ts.isIdentifier(nameNode) ||
    ts.isStringLiteral(nameNode) ||
    ts.isNoSubstitutionTemplateLiteral(nameNode)
  ) {
    return nameNode.text;
  }
  return null;
}

function isRenderModePrerender(expr) {
  const unwrapped = unwrapExpression(expr);
  return (
    ts.isPropertyAccessExpression(unwrapped) &&
    ts.isIdentifier(unwrapped.expression) &&
    unwrapped.expression.text === 'RenderMode' &&
    unwrapped.name.text === 'Prerender'
  );
}

/**
 * Parses `app.routes.server.ts` via the TypeScript compiler API and returns
 * every `path` whose `renderMode` is `RenderMode.Prerender`.
 *
 * @param {string} [filePath]
 * @returns {Promise<string[]>}
 */
export async function extractPrerenderRoutePatterns(filePath = SERVER_ROUTES_PATH) {
  const sourceText = await readFile(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);

  let routesArray = null;

  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement) || !hasExportModifier(statement)) {
      continue;
    }

    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.name.text === 'serverRoutes' &&
        declaration.initializer
      ) {
        const unwrapped = unwrapExpression(declaration.initializer);
        if (ts.isArrayLiteralExpression(unwrapped)) {
          routesArray = unwrapped;
          break;
        }
      }
    }

    if (routesArray !== null) {
      break;
    }
  }

  if (routesArray === null) {
    throw new Error(`Could not find exported "serverRoutes" array in ${filePath}`);
  }

  const prerenderPaths = [];

  for (const element of routesArray.elements) {
    const unwrappedElement = unwrapExpression(element);
    if (!ts.isObjectLiteralExpression(unwrappedElement)) {
      continue;
    }

    let routePath = null;
    let isPrerender = false;

    for (const property of unwrappedElement.properties) {
      if (!ts.isPropertyAssignment(property)) {
        continue;
      }

      const propName = getPropertyName(property.name);
      if (propName === 'path') {
        const value = unwrapExpression(property.initializer);
        if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
          routePath = value.text;
        }
      } else if (propName === 'renderMode') {
        isPrerender = isRenderModePrerender(property.initializer);
      }
    }

    if (isPrerender) {
      if (routePath === null) {
        throw new Error(
          `Found RenderMode.Prerender entry without a static string "path" in ${filePath}`,
        );
      }
      if (routePath !== '404') {
        prerenderPaths.push(routePath);
      }
    }
  }

  if (prerenderPaths.length === 0) {
    throw new Error(`No RenderMode.Prerender routes found in ${filePath}`);
  }

  return prerenderPaths;
}

/**
 * Expands static and parameterized prerender route patterns into concrete routes.
 *
 * @param {string[]} routePatterns
 * @param {Map<string, () => Promise<string[]>>} [resolvers]
 * @returns {Promise<string[]>}
 */
export async function expandPrerenderRoutes(
  routePatterns,
  resolvers = PARAMETERIZED_ROUTE_RESOLVERS,
) {
  const expanded = [];
  const seen = new Set();

  for (const rawPattern of routePatterns) {
    const pattern = rawPattern.replace(/^\/+|\/+$/g, '');

    if (PARAM_SEGMENT_PATTERN.test(pattern)) {
      const resolver = resolvers.get(pattern);
      if (!resolver) {
        throw new Error(
          `Unregistered parameterized RenderMode.Prerender route "${rawPattern}" in ` +
            `${path.relative(ROOT_DIR, SERVER_ROUTES_PATH)}. ` +
            `Register a slug resolver for "${pattern}" in scripts/verify-prerender-routes.mjs.`,
        );
      }

      const resolvedRoutes = await resolver();
      for (const route of resolvedRoutes) {
        const normalized = route.replace(/^\/+|\/+$/g, '');
        if (!seen.has(normalized)) {
          seen.add(normalized);
          expanded.push(normalized);
        }
      }
    } else if (!seen.has(pattern)) {
      seen.add(pattern);
      expanded.push(pattern);
    }
  }

  return expanded;
}

export function routeToIndexHtmlPath(route, distBrowserDir = DIST_BROWSER_DIR) {
  const normalized = route.replace(/^\/+|\/+$/g, '');
  return normalized
    ? path.join(distBrowserDir, normalized, 'index.html')
    : path.join(distBrowserDir, 'index.html');
}

const TITLE_TAG_PATTERN = /<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i;
const NOT_FOUND_TITLE_PATTERN = /página não encontrada/i;
const META_TAG_PATTERN = /<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
const LINK_TAG_PATTERN = /<link\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
const JSONLD_SCRIPT_PATTERN = /<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script>/gi;
const HTML_ATTR_PATTERN = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
const ERROR_MARKER_PATTERNS = [
  {
    pattern: /<app-not-found-page(?=[\s/>])/i,
    reason: 'contains <app-not-found-page> error fallback',
  },
  {
    pattern: /<app-page-error-fallback(?=[\s/>])/i,
    reason: 'contains <app-page-error-fallback> error fallback',
  },
  {
    pattern: /<app-error-state(?=[\s/>])/i,
    reason: 'contains <app-error-state> error fallback',
  },
  {
    pattern: /\brole\s*=\s*(?:"alert"|'alert'|alert(?=[\s/>]))/i,
    reason: 'contains role="alert" error marker',
  },
];

const REQUIRED_OG_TAGS = [
  'og:type',
  'og:locale',
  'og:site_name',
  'og:url',
  'og:title',
  'og:description',
  'og:image',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
];

const REQUIRED_TWITTER_TAGS = [
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
];

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ');
}

function parseTagAttributes(tagSource) {
  const attrs = new Map();
  for (const attrMatch of tagSource.matchAll(HTML_ATTR_PATTERN)) {
    const name = attrMatch[1].toLowerCase();
    const rawValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
    attrs.set(name, decodeHtmlEntities(rawValue));
  }
  return attrs;
}

function normalizeBairroName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Parses SEO-relevant head tags and JSON-LD payloads from an HTML document.
 *
 * @param {string} html
 */
export function parseHtmlSeoMetadata(html) {
  const titleMatch = html.match(TITLE_TAG_PATTERN);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : null;

  const metaByName = new Map();
  const metaByProperty = new Map();
  for (const metaMatch of html.matchAll(META_TAG_PATTERN)) {
    const attrs = parseTagAttributes(metaMatch[0]);
    const content = attrs.get('content') ?? '';
    const name = attrs.get('name')?.trim().toLowerCase();
    const property = attrs.get('property')?.trim().toLowerCase();
    if (name) {
      metaByName.set(name, content);
    }
    if (property) {
      metaByProperty.set(property, content);
    }
  }

  let canonical = null;
  for (const linkMatch of html.matchAll(LINK_TAG_PATTERN)) {
    const attrs = parseTagAttributes(linkMatch[0]);
    const relTokens = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    if (relTokens.includes('canonical')) {
      canonical = attrs.get('href')?.trim() ?? null;
      break;
    }
  }

  const jsonLdScripts = [];
  for (const scriptMatch of html.matchAll(JSONLD_SCRIPT_PATTERN)) {
    const attrs = parseTagAttributes(scriptMatch[1] ?? '');
    const typeValue = (attrs.get('type') ?? '').split(';')[0].trim().toLowerCase();
    if (typeValue !== 'application/ld+json') {
      continue;
    }
    const raw = (scriptMatch[2] ?? '').trim();
    const id = attrs.get('id') ?? null;
    try {
      const parsed = JSON.parse(raw);
      jsonLdScripts.push({ id, raw, parsed, parseError: null });
    } catch (error) {
      jsonLdScripts.push({
        id,
        raw,
        parsed: null,
        parseError: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { title, metaByName, metaByProperty, canonical, jsonLdScripts };
}

function getRobotsTokens(robotsContent) {
  return String(robotsContent ?? '')
    .split(/[\s,]+/)
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function getExpectedCanonicalUrl(route, siteUrl = CANONICAL_SITE_URL) {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const normalized = String(route ?? '').replace(/^\/+|\/+$/g, '');
  return normalized ? `${baseUrl}/${normalized}` : baseUrl;
}

function validateJsonLdForRoute(jsonLdScripts, route, { requireNonEmptyItemList = false } = {}) {
  const reasons = [];
  const normalizedRoute = String(route ?? '').replace(/^\/+|\/+$/g, '');
  const validGraphs = [];

  for (const script of jsonLdScripts) {
    if (script.parseError) {
      reasons.push(`invalid JSON-LD (${script.parseError})`);
      continue;
    }
    const payload = script.parsed;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      reasons.push('JSON-LD payload must be a JSON object');
      continue;
    }
    if (payload['@context'] !== 'https://schema.org') {
      reasons.push(`JSON-LD @context must be "https://schema.org" (got "${payload['@context']}")`);
    }
    if (!Array.isArray(payload['@graph']) || payload['@graph'].length === 0) {
      reasons.push('JSON-LD payload must contain a non-empty "@graph" array');
      continue;
    }
    validGraphs.push(payload['@graph']);
  }

  const graphNodes = validGraphs.flat();
  const findNode = (type) => graphNodes.find((node) => node && node['@type'] === type);

  if (normalizedRoute === '') {
    if (!findNode('RealEstateAgent')) {
      reasons.push('missing RealEstateAgent node in JSON-LD @graph');
    }
    if (!findNode('WebSite')) {
      reasons.push('missing WebSite node in JSON-LD @graph');
    }
  } else if (normalizedRoute === 'lancamentos' || normalizedRoute === 'bairros') {
    const collectionPage = findNode('CollectionPage');
    if (!collectionPage) {
      reasons.push('missing CollectionPage node in JSON-LD @graph');
    } else {
      const itemList = collectionPage.mainEntity;
      if (!itemList || itemList['@type'] !== 'ItemList') {
        reasons.push('CollectionPage mainEntity must be an ItemList');
      } else {
        const items = Array.isArray(itemList.itemListElement) ? itemList.itemListElement : [];
        if (typeof itemList.numberOfItems !== 'number' || itemList.numberOfItems <= 0) {
          reasons.push(`CollectionPage ItemList must be non-empty (got ${itemList.numberOfItems})`);
        } else if (items.length !== itemList.numberOfItems) {
          reasons.push(
            `CollectionPage ItemList itemListElement length (${items.length}) does not match numberOfItems (${itemList.numberOfItems})`,
          );
        }
      }
    }
    if (!findNode('BreadcrumbList')) {
      reasons.push('missing BreadcrumbList node in JSON-LD @graph');
    }
  } else if (normalizedRoute.startsWith('lancamentos/')) {
    if (!findNode('BreadcrumbList')) {
      reasons.push('missing BreadcrumbList node in JSON-LD @graph');
    }
    if (!findNode('RealEstateListing')) {
      reasons.push('missing RealEstateListing node in JSON-LD @graph');
    }
    const faq = findNode('FAQPage');
    if (!faq || !Array.isArray(faq.mainEntity) || faq.mainEntity.length === 0) {
      reasons.push('missing non-empty FAQPage node in JSON-LD @graph');
    }
  } else if (normalizedRoute.startsWith('bairros/')) {
    if (!findNode('BreadcrumbList')) {
      reasons.push('missing BreadcrumbList node in JSON-LD @graph');
    }
    const faq = findNode('FAQPage');
    if (!faq || !Array.isArray(faq.mainEntity) || faq.mainEntity.length === 0) {
      reasons.push('missing non-empty FAQPage node in JSON-LD @graph');
    }
    const itemList = findNode('ItemList');
    if (!itemList) {
      reasons.push('missing ItemList node in JSON-LD @graph');
    } else {
      const items = Array.isArray(itemList.itemListElement) ? itemList.itemListElement : [];
      if (typeof itemList.numberOfItems !== 'number') {
        reasons.push('ItemList numberOfItems must be a number');
      } else if (items.length !== itemList.numberOfItems) {
        reasons.push(
          `ItemList itemListElement length (${items.length}) does not match numberOfItems (${itemList.numberOfItems})`,
        );
      } else if (requireNonEmptyItemList && itemList.numberOfItems <= 0) {
        reasons.push('neighborhood ItemList must be non-empty when published launches exist');
      }
    }
  }

  return reasons;
}

/**
 * Validates `404.html` for a non-empty `<title>` and a `robots` `noindex` directive.
 *
 * @param {string} html
 * @returns {string[]} List of failure reasons (empty if valid)
 */
export function validateNotFoundHtml(html) {
  const reasons = [];
  const parsed = parseHtmlSeoMetadata(html);

  if (parsed.title === null) {
    reasons.push('missing <title> tag');
  } else if (parsed.title.length === 0) {
    reasons.push('empty <title> tag');
  }

  const robotsTokens = getRobotsTokens(parsed.metaByName.get('robots'));
  if (!robotsTokens.includes('noindex')) {
    reasons.push('404.html robots meta tag must contain "noindex"');
  }

  return reasons;
}

/**
 * Validates prerendered HTML content for missing/404 titles, robots noindex
 * directives, Angular error fallback markup, and (when `strictMetadata` or
 * `route`/`expectedCanonicalUrl` is provided) full SEO metadata & JSON-LD rules.
 *
 * @param {string} html
 * @param {{
 *   allowNoindex?: boolean,
 *   route?: string,
 *   expectedCanonicalUrl?: string,
 *   siteUrl?: string,
 *   strictMetadata?: boolean,
 *   requireNonEmptyItemList?: boolean,
 * }} [options]
 * @returns {string[]} List of failure reasons (empty if valid)
 */
export function validatePrerenderedHtml(
  html,
  {
    allowNoindex = false,
    route,
    expectedCanonicalUrl,
    siteUrl = CANONICAL_SITE_URL,
    strictMetadata = false,
    requireNonEmptyItemList = false,
  } = {},
) {
  const reasons = [];
  const parsed = parseHtmlSeoMetadata(html);
  const runStrictChecks =
    strictMetadata || route !== undefined || expectedCanonicalUrl !== undefined;

  if (parsed.title === null) {
    reasons.push('missing <title> tag');
  } else if (parsed.title.length === 0) {
    reasons.push('empty <title> tag');
  } else if (NOT_FOUND_TITLE_PATTERN.test(parsed.title)) {
    reasons.push(`404 <title> ("${parsed.title}")`);
  } else if (
    runStrictChecks &&
    (parsed.title.length < TITLE_MIN_LENGTH || parsed.title.length > TITLE_MAX_LENGTH)
  ) {
    reasons.push(
      `<title> length ${parsed.title.length} is outside [${TITLE_MIN_LENGTH}, ${TITLE_MAX_LENGTH}] ("${parsed.title}")`,
    );
  }

  const robotsContent = parsed.metaByName.get('robots');
  const robotsTokens = getRobotsTokens(robotsContent);

  if (!allowNoindex && robotsTokens.includes('noindex')) {
    reasons.push('robots meta tag contains "noindex"');
  }

  for (const { pattern, reason } of ERROR_MARKER_PATTERNS) {
    if (pattern.test(html)) {
      reasons.push(reason);
    }
  }

  if (runStrictChecks) {
    const description = parsed.metaByName.get('description')?.trim() ?? '';
    if (!description) {
      reasons.push('missing <meta name="description">');
    } else if (
      description.length < DESCRIPTION_MIN_LENGTH ||
      description.length > DESCRIPTION_MAX_LENGTH
    ) {
      reasons.push(
        `<meta name="description"> length ${description.length} is outside [${DESCRIPTION_MIN_LENGTH}, ${DESCRIPTION_MAX_LENGTH}]`,
      );
    }

    const canonicalTarget = expectedCanonicalUrl ?? getExpectedCanonicalUrl(route ?? '', siteUrl);
    if (!parsed.canonical) {
      reasons.push('missing <link rel="canonical">');
    } else if (parsed.canonical !== canonicalTarget) {
      reasons.push(
        `canonical URL mismatch (expected "${canonicalTarget}", got "${parsed.canonical}")`,
      );
    }

    if (robotsTokens.length === 0) {
      reasons.push('missing <meta name="robots">');
    } else if (allowNoindex && !robotsTokens.includes('noindex')) {
      reasons.push('utility route robots meta tag must contain "noindex"');
    } else if (!allowNoindex && !robotsTokens.includes('index')) {
      reasons.push(`robots meta tag must include "index" (got "${robotsContent}")`);
    }

    for (const ogKey of REQUIRED_OG_TAGS) {
      const value = parsed.metaByProperty.get(ogKey)?.trim() ?? '';
      if (!value) {
        reasons.push(`missing <meta property="${ogKey}">`);
      } else if (ogKey === 'og:url' && value !== canonicalTarget) {
        reasons.push(`og:url mismatch (expected "${canonicalTarget}", got "${value}")`);
      } else if (ogKey === 'og:image' && !/^https:\/\//i.test(value)) {
        reasons.push(`og:image must be an absolute https:// URL (got "${value}")`);
      }
    }

    for (const twitterKey of REQUIRED_TWITTER_TAGS) {
      const value = parsed.metaByName.get(twitterKey)?.trim() ?? '';
      if (!value) {
        reasons.push(`missing <meta name="${twitterKey}">`);
      } else if (twitterKey === 'twitter:card' && value !== 'summary_large_image') {
        reasons.push(`twitter:card must be "summary_large_image" (got "${value}")`);
      } else if (twitterKey === 'twitter:image' && !/^https:\/\//i.test(value)) {
        reasons.push(`twitter:image must be an absolute https:// URL (got "${value}")`);
      }
    }

    reasons.push(
      ...validateJsonLdForRoute(parsed.jsonLdScripts, route ?? '', { requireNonEmptyItemList }),
    );
  }

  return reasons;
}

async function resolveBairrosWithDirectLaunches() {
  const [lancamentos, bairros] = await Promise.all([
    loadLancamentosCatalog(),
    loadBairrosCatalog(),
  ]);
  const publishedLaunches = lancamentos.filter((item) => item && item.published !== false);
  const slugsWithLaunches = new Set();

  for (const bairro of bairros) {
    if (!bairro || bairro.published === false || typeof bairro.slug !== 'string') {
      continue;
    }
    const matchTargets = new Set(
      (Array.isArray(bairro.matchBairros) ? bairro.matchBairros : [bairro.nome]).map(
        normalizeBairroName,
      ),
    );
    const hasDirectLaunch = publishedLaunches.some((launch) =>
      matchTargets.has(normalizeBairroName(launch.bairro)),
    );
    if (hasDirectLaunch) {
      slugsWithLaunches.add(bairro.slug.trim());
    }
  }

  return slugsWithLaunches;
}

/**
 * Verifies that every expected prerendered route has an existing, non-empty `index.html`
 * that passes full SEO metadata and JSON-LD checks, and that `404.html` and static SEO
 * artifacts are present and valid.
 *
 * @param {{
 *   serverRoutesPath?: string,
 *   distBrowserDir?: string,
 *   resolvers?: Map<string, () => Promise<string[]>>,
 *   siteUrl?: string,
 *   bairrosWithLaunches?: Set<string>,
 * }} [options]
 */
export async function verifyPrerenderRoutes(options = {}) {
  const serverRoutesPath = options.serverRoutesPath ?? SERVER_ROUTES_PATH;
  const distBrowserDir = options.distBrowserDir ?? DIST_BROWSER_DIR;
  const resolvers = options.resolvers ?? PARAMETERIZED_ROUTE_RESOLVERS;
  const siteUrl = options.siteUrl ?? CANONICAL_SITE_URL;

  let distStats;
  try {
    distStats = await stat(distBrowserDir);
  } catch {
    throw new Error(
      `Prerender output directory does not exist: ${path.relative(ROOT_DIR, distBrowserDir)}. ` +
        'Run "npm run build" before verifying prerendered routes.',
    );
  }

  if (!distStats.isDirectory()) {
    throw new Error(
      `Expected prerender output path to be a directory: ${path.relative(ROOT_DIR, distBrowserDir)}.`,
    );
  }

  const patterns = await extractPrerenderRoutePatterns(serverRoutesPath);
  const routes = await expandPrerenderRoutes(patterns, resolvers);
  const hasBairroDetailRoutes = routes.some((route) => route.startsWith('bairros/'));
  const bairrosWithLaunches =
    options.bairrosWithLaunches ??
    (hasBairroDetailRoutes ? await resolveBairrosWithDirectLaunches() : new Set());

  const verified = [];
  const failures = [];

  for (const route of routes) {
    const filePath = routeToIndexHtmlPath(route, distBrowserDir);
    const relativePath = path.relative(ROOT_DIR, filePath);

    let fileStats;
    try {
      fileStats = await stat(filePath);
    } catch {
      failures.push({ route: `/${route}`, filePath: relativePath, reason: 'missing' });
      continue;
    }

    if (!fileStats.isFile()) {
      failures.push({ route: `/${route}`, filePath: relativePath, reason: 'not a file' });
    } else if (fileStats.size === 0) {
      failures.push({ route: `/${route}`, filePath: relativePath, reason: 'empty (0 bytes)' });
    } else {
      const html = await readFile(filePath, 'utf8');
      const allowNoindex = NOINDEX_UTILITY_ROUTES.has(route);
      const bairroSlug = route.startsWith('bairros/') ? route.slice('bairros/'.length) : null;
      const requireNonEmptyItemList = bairroSlug !== null && bairrosWithLaunches.has(bairroSlug);
      const htmlErrors = validatePrerenderedHtml(html, {
        allowNoindex,
        route,
        siteUrl,
        strictMetadata: true,
        requireNonEmptyItemList,
      });
      if (htmlErrors.length > 0) {
        failures.push({
          route: `/${route}`,
          filePath: relativePath,
          reason: htmlErrors.join('; '),
        });
      } else {
        verified.push({ route: `/${route}`, filePath: relativePath, bytes: fileStats.size });
      }
    }
  }

  const requiredStaticArtifacts = [
    '404.html',
    'sitemap.xml',
    'robots.txt',
    'llms.txt',
    '.well-known/ard.json',
    '_headers',
  ];

  for (const artifact of requiredStaticArtifacts) {
    const filePath = path.join(distBrowserDir, artifact);
    const relativePath = path.relative(ROOT_DIR, filePath);
    try {
      const fileStats = await stat(filePath);
      if (!fileStats.isFile() || fileStats.size === 0) {
        failures.push({
          route: `/${artifact}`,
          filePath: relativePath,
          reason: !fileStats.isFile() ? 'not a file' : 'empty (0 bytes)',
        });
      } else if (artifact === '404.html') {
        const html404 = await readFile(filePath, 'utf8');
        const notFoundErrors = validateNotFoundHtml(html404);
        if (notFoundErrors.length > 0) {
          failures.push({
            route: '/404.html',
            filePath: relativePath,
            reason: notFoundErrors.join('; '),
          });
        }
      }
    } catch {
      failures.push({ route: `/${artifact}`, filePath: relativePath, reason: 'missing' });
    }
  }

  const sitemapPath = path.join(distBrowserDir, 'sitemap.xml');
  try {
    const sitemapXml = await readFile(sitemapPath, 'utf8');
    const sitemapLocs = new Set(
      Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]),
    );
    for (const route of routes) {
      if (NOINDEX_UTILITY_ROUTES.has(route)) {
        continue;
      }
      const expectedLoc = getExpectedCanonicalUrl(route, siteUrl);
      if (!sitemapLocs.has(expectedLoc)) {
        failures.push({
          route: `/${route}`,
          filePath: path.relative(ROOT_DIR, sitemapPath),
          reason: `missing <loc>${expectedLoc}</loc>`,
        });
      }
    }
  } catch {
    // Already reported above if sitemap.xml is missing
  }

  return { routes, verified, failures };
}

async function main() {
  const { verified, failures } = await verifyPrerenderRoutes();

  if (failures.length > 0) {
    console.error(
      `Prerender verification failed (${failures.length} missing, empty, or invalid route${failures.length === 1 ? '' : 's'}):`,
    );
    for (const failure of failures) {
      console.error(`  - ${failure.filePath} (${failure.reason})`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`Verified ${verified.length} prerendered routes:`);
  for (const entry of verified) {
    console.log(`  - ${entry.filePath} (${entry.bytes} bytes)`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
