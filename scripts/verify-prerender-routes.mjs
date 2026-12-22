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

/**
 * Validates prerendered HTML content for missing/404 titles, robots noindex
 * directives, and Angular error fallback markup.
 *
 * @param {string} html
 * @param {{ allowNoindex?: boolean }} [options]
 * @returns {string[]} List of failure reasons (empty if valid)
 */
export function validatePrerenderedHtml(html, { allowNoindex = false } = {}) {
  const reasons = [];

  const titleMatch = html.match(TITLE_TAG_PATTERN);
  if (!titleMatch) {
    reasons.push('missing <title> tag');
  } else {
    const titleText = titleMatch[1].replace(/\s+/g, ' ').trim();
    if (titleText.length === 0) {
      reasons.push('empty <title> tag');
    } else if (NOT_FOUND_TITLE_PATTERN.test(titleText)) {
      reasons.push(`404 <title> ("${titleText}")`);
    }
  }

  if (!allowNoindex) {
    for (const metaMatch of html.matchAll(META_TAG_PATTERN)) {
      const attrs = new Map();
      for (const attrMatch of metaMatch[0].matchAll(HTML_ATTR_PATTERN)) {
        const name = attrMatch[1].toLowerCase();
        const value = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
        attrs.set(name, value);
      }

      if (attrs.get('name')?.trim().toLowerCase() === 'robots') {
        const content = attrs.get('content') ?? '';
        const hasNoindex = content
          .split(/[\s,]+/)
          .some((token) => token.toLowerCase() === 'noindex');
        if (hasNoindex) {
          reasons.push('robots meta tag contains "noindex"');
          break;
        }
      }
    }
  }

  for (const { pattern, reason } of ERROR_MARKER_PATTERNS) {
    if (pattern.test(html)) {
      reasons.push(reason);
    }
  }

  return reasons;
}

/**
 * Verifies that every expected prerendered route has an existing, non-empty `index.html`.
 *
 * @param {{ serverRoutesPath?: string, distBrowserDir?: string, resolvers?: Map<string, () => Promise<string[]>> }} [options]
 */
export async function verifyPrerenderRoutes(options = {}) {
  const serverRoutesPath = options.serverRoutesPath ?? SERVER_ROUTES_PATH;
  const distBrowserDir = options.distBrowserDir ?? DIST_BROWSER_DIR;
  const resolvers = options.resolvers ?? PARAMETERIZED_ROUTE_RESOLVERS;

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
      const htmlErrors = validatePrerenderedHtml(html, { allowNoindex });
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
      const expectedLoc = route
        ? `https://meuterraco.com.br/${route}`
        : 'https://meuterraco.com.br';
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
