#!/usr/bin/env node
/**
 * Semantic documentation parity check for Terraço.
 *
 * Verifies factual claims in `README.md` against the live codebase:
 *   1. `e2e/` Playwright spec file count and listed `*.spec.ts` files.
 *   2. Active router features in `apps/web-seo/src/app/app.config.ts`
 *      (and absence of stale features such as `PreloadAllModules`).
 *   3. Prerendered / SSR routes in `apps/web-seo/src/app/app.routes.server.ts`
 *      and catalog counts (`LANCAMENTOS`, `BAIRROS_BH`).
 *   4. Stale design/copy claims (`Warm Brutalism`, English 404 copy).
 *
 * Uses only Node.js built-in ESM modules + repository `typescript` devDependency.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { loadCatalog, ROOT_DIR } from './catalog-loader.mjs';

const __filename = fileURLToPath(import.meta.url);

const README_PATH = path.join(ROOT_DIR, 'README.md');
const E2E_DIR = path.join(ROOT_DIR, 'e2e');
const APP_CONFIG_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/app.config.ts');
const SERVER_ROUTES_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/app.routes.server.ts');
const NOT_FOUND_PAGE_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/pages/not-found.page.ts');

const KNOWN_ROUTER_SYMBOLS = [
  'PreloadAllModules',
  'withPreloading',
  'withViewTransitions',
  'withComponentInputBinding',
  'withInMemoryScrolling',
  'withHashLocation',
  'withDebugTracing',
];

function getPropertyNameText(propName) {
  if (ts.isIdentifier(propName) || ts.isStringLiteral(propName)) {
    return propName.text;
  }
  return null;
}

/**
 * Extracts router feature function names and referenced router strategy identifiers
 * from `provideRouter(...)` inside `app.config.ts`.
 */
function extractRouterFeatures(sourceText, filePath = APP_CONFIG_PATH) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const features = new Set();

  function collectIdentifiers(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text.startsWith('with')) {
        features.add(node.expression.text);
      }
    }
    if (ts.isIdentifier(node) && KNOWN_ROUTER_SYMBOLS.includes(node.text)) {
      features.add(node.text);
    }
    ts.forEachChild(node, collectIdentifiers);
  }

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'provideRouter'
    ) {
      for (const arg of node.arguments.slice(1)) {
        collectIdentifiers(arg);
      }
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return features;
}

/**
 * Extracts `{ path, renderMode }` declarations from `serverRoutes` in `app.routes.server.ts`.
 */
function extractServerRoutes(sourceText, filePath = SERVER_ROUTES_PATH) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const routes = [];

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'serverRoutes' &&
      node.initializer &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      for (const element of node.initializer.elements) {
        if (!ts.isObjectLiteralExpression(element)) continue;
        let routePath = null;
        let renderMode = null;

        for (const prop of element.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const key = getPropertyNameText(prop.name);
          if (key === 'path' && ts.isStringLiteralLike(prop.initializer)) {
            routePath = prop.initializer.text;
          } else if (key === 'renderMode') {
            renderMode = prop.initializer.getText(sourceFile);
          }
        }

        if (routePath !== null && renderMode !== null) {
          routes.push({
            path: routePath === '' ? '/' : `/${routePath}`,
            renderMode,
          });
        }
      }
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return routes;
}

export async function runDocsParityCheck() {
  const errors = [];

  const [readme, e2eEntries, appConfigSource, serverRoutesSource, notFoundSource, catalog] =
    await Promise.all([
      readFile(README_PATH, 'utf8'),
      readdir(E2E_DIR, { withFileTypes: true }),
      readFile(APP_CONFIG_PATH, 'utf8'),
      readFile(SERVER_ROUTES_PATH, 'utf8'),
      readFile(NOT_FOUND_PAGE_PATH, 'utf8'),
      loadCatalog(),
    ]);

  // 1. Validate e2e/*.spec.ts count and listed spec filenames
  const actualSpecs = e2eEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.spec.ts'))
    .map((entry) => entry.name)
    .sort();

  const specCountMatch =
    /\b(\d+)\s+(?:Playwright\s+)?spec\s+files\b|\bacross\s+(\d+)\s+files\b/i.exec(readme);
  if (!specCountMatch) {
    errors.push(
      `README.md: missing E2E spec file count (expected "${actualSpecs.length} spec files")`,
    );
  } else {
    const documentedCount = Number.parseInt(specCountMatch[1] ?? specCountMatch[2], 10);
    if (documentedCount !== actualSpecs.length) {
      errors.push(
        `README.md: cites ${documentedCount} E2E spec files, but e2e/ contains ${actualSpecs.length} (*.spec.ts)`,
      );
    }
  }

  const mentionedSpecs = new Set();
  for (const match of readme.matchAll(/\b([a-z0-9-]+\.spec\.ts)\b/g)) {
    mentionedSpecs.add(match[1]);
  }
  for (const spec of actualSpecs) {
    if (!mentionedSpecs.has(spec)) {
      errors.push(`README.md: omits active E2E spec file "e2e/${spec}"`);
    }
  }
  for (const spec of mentionedSpecs) {
    if (!actualSpecs.includes(spec)) {
      errors.push(`README.md: references non-existent E2E spec file "e2e/${spec}"`);
    }
  }

  // 2. Validate app.config.ts router features in README.md
  const activeRouterFeatures = extractRouterFeatures(appConfigSource);
  for (const symbol of KNOWN_ROUTER_SYMBOLS) {
    const mentionedInReadme = new RegExp(`\\b${symbol}\\b`).test(readme);
    const activeInConfig = activeRouterFeatures.has(symbol);
    if (mentionedInReadme && !activeInConfig) {
      errors.push(
        `README.md: cites router feature/strategy "${symbol}" which is absent from apps/web-seo/src/app/app.config.ts`,
      );
    }
    if (!mentionedInReadme && activeInConfig) {
      errors.push(
        `README.md: omits active router feature "${symbol}" configured in apps/web-seo/src/app/app.config.ts`,
      );
    }
  }

  // 3. Validate app.routes.server.ts routes and render modes in README.md
  const serverRoutes = extractServerRoutes(serverRoutesSource);
  if (serverRoutes.length === 0) {
    errors.push(
      'apps/web-seo/src/app/app.routes.server.ts: failed to extract serverRoutes declarations',
    );
  }

  const readmeLines = readme.split('\n');
  for (const route of serverRoutes) {
    const routeToken = `\`${route.path}\``;
    const matchingRow = readmeLines.find(
      (line) => line.includes(routeToken) && line.includes(`\`${route.renderMode}\``),
    );
    if (!matchingRow) {
      errors.push(
        `README.md: missing route table entry for ${routeToken} with \`${route.renderMode}\` (from app.routes.server.ts)`,
      );
    }
  }

  const launchesCountMatch = /\ball\s+(\d+)\s+launches\b/i.exec(readme);
  if (launchesCountMatch) {
    const documentedLaunches = Number.parseInt(launchesCountMatch[1], 10);
    if (documentedLaunches !== catalog.launches.length) {
      errors.push(
        `README.md: cites "all ${documentedLaunches} launches", but LANCAMENTOS has ${catalog.launches.length}`,
      );
    }
  }

  const guidesCountMatch = /\ball\s+(\d+)\s+guides\b/i.exec(readme);
  if (guidesCountMatch) {
    const documentedGuides = Number.parseInt(guidesCountMatch[1], 10);
    if (documentedGuides !== catalog.bairros.length) {
      errors.push(
        `README.md: cites "all ${documentedGuides} guides", but BAIRROS_BH has ${catalog.bairros.length}`,
      );
    }
  }

  // 4. Reject known stale design direction and 404 copy drift
  if (/Warm\s+Brutalism/i.test(readme)) {
    errors.push(
      'README.md: cites deprecated "Warm Brutalism" design direction (canonical branding is "Bairro Arborizado & Warm Tech")',
    );
  }
  if (/This page could not be found\./i.test(readme)) {
    errors.push(
      'README.md: cites stale English 404 copy ("This page could not be found.") instead of Portuguese copy in not-found.page.ts',
    );
  }
  const notFoundCopyMatch = /<p[^>]*>([^<]+)<\/p>/.exec(notFoundSource);
  if (notFoundCopyMatch) {
    const actual404Copy = notFoundCopyMatch[1].trim();
    if (!readme.includes(actual404Copy)) {
      errors.push(
        `README.md: should reference the active 404 copy "${actual404Copy}" from apps/web-seo/src/app/pages/not-found.page.ts`,
      );
    }
  }

  return {
    errors,
    summary: `${actualSpecs.length} E2E specs, ${activeRouterFeatures.size} router features, and ${serverRoutes.length} server routes verified against README.md`,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runDocsParityCheck()
    .then(({ errors, summary }) => {
      if (errors.length > 0) {
        console.error(`\nDocumentation parity check FAILED with ${errors.length} error(s):`);
        for (const err of errors) {
          console.error(`  - ${err}`);
        }
        process.exit(1);
      }
      console.log(`Documentation parity check PASSED (${summary}).`);
    })
    .catch((err) => {
      console.error('Documentation parity check crashed:', err);
      process.exit(1);
    });
}
