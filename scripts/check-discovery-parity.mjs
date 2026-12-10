#!/usr/bin/env node
/**
 * Semantic discovery parity check for Terraço.
 *
 * Verifies parity between single-source TypeScript definitions and public AI
 * discovery artifacts:
 *   1. Registered WebMCP tools in `apps/web-seo/src/app/core/webmcp.providers.ts`
 *      (extracted via TypeScript compiler API) vs. `capabilities` in
 *      `apps/web-seo/public/.well-known/ard.json` and `ai-catalog.json`.
 *   2. Exact launch slugs (`LANCAMENTOS`) and neighborhood slugs (`BAIRROS_BH`)
 *      in `ard.json`, `ai-catalog.json`, and `apps/web-seo/public/llms.txt`.
 *   3. Matching `specVersion` metadata across `ard.json`, `ai-catalog.json`,
 *      and `llms.txt` (`ARD v<specVersion>`).
 *
 * Uses only Node.js built-in ESM modules + repository `typescript` devDependency.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { loadCatalog, ROOT_DIR } from './catalog-loader.mjs';

const __filename = fileURLToPath(import.meta.url);

export const WEBMCP_PROVIDERS_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/app/core/webmcp.providers.ts',
);
export const ARD_JSON_PATH = path.join(ROOT_DIR, 'apps/web-seo/public/.well-known/ard.json');
export const AI_CATALOG_JSON_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/public/.well-known/ai-catalog.json',
);
export const LLMS_TXT_PATH = path.join(ROOT_DIR, 'apps/web-seo/public/llms.txt');

function getPropertyNameText(propName) {
  if (ts.isIdentifier(propName) || ts.isStringLiteral(propName)) {
    return propName.text;
  }
  return null;
}

/**
 * Extracts registered tool `name` string literals passed to
 * `provideExperimentalWebMcpTools([...])` using the TypeScript AST.
 */
export function extractWebMcpToolNames(sourceText, filePath = WEBMCP_PROVIDERS_PATH) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const toolNames = [];

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'provideExperimentalWebMcpTools' &&
      node.arguments.length > 0 &&
      ts.isArrayLiteralExpression(node.arguments[0])
    ) {
      for (const element of node.arguments[0].elements) {
        if (!ts.isObjectLiteralExpression(element)) continue;
        for (const prop of element.properties) {
          if (
            ts.isPropertyAssignment(prop) &&
            getPropertyNameText(prop.name) === 'name' &&
            ts.isStringLiteralLike(prop.initializer)
          ) {
            toolNames.push(prop.initializer.text);
          }
        }
      }
      return;
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return toolNames;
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
    errors.push(`${label}: unknown/stale slug(s): ${extra.join(', ')}`);
  }
}

function validateManifest(manifest, relPath, registeredTools, launchSlugs, bairroSlugs, errors) {
  if (!manifest || typeof manifest !== 'object') {
    errors.push(`${relPath}: root value must be a JSON object`);
    return;
  }

  if (typeof manifest.specVersion !== 'string' || manifest.specVersion.trim().length === 0) {
    errors.push(`${relPath}: missing non-empty string "specVersion"`);
  }

  if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
    errors.push(`${relPath}: missing non-empty "entries" array`);
    return;
  }

  const registeredSet = new Set(registeredTools);
  const declaredCapabilities = new Set();

  let foundLaunchesEntry = false;
  let foundNeighborhoodsEntry = false;

  for (const entry of manifest.entries) {
    const entryId = typeof entry?.identifier === 'string' ? entry.identifier : '(unnamed entry)';

    if (Array.isArray(entry?.capabilities)) {
      for (const cap of entry.capabilities) {
        if (typeof cap !== 'string' || cap.trim().length === 0) {
          errors.push(`${relPath} (${entryId}): invalid capability value "${cap}"`);
          continue;
        }
        declaredCapabilities.add(cap);
        if (!registeredSet.has(cap)) {
          errors.push(
            `${relPath} (${entryId}): declares unregistered WebMCP capability "${cap}" (registered in webmcp.providers.ts: ${registeredTools.join(', ')})`,
          );
        }
      }
    }

    if (Array.isArray(entry?.data?.launches)) {
      foundLaunchesEntry = true;
      const manifestLaunchSlugs = [];
      for (const item of entry.data.launches) {
        if (typeof item?.slug !== 'string' || item.slug.trim().length === 0) {
          errors.push(`${relPath} (${entryId}): launch item is missing a valid "slug"`);
          continue;
        }
        manifestLaunchSlugs.push(item.slug);
        if (typeof item.url !== 'string' || !item.url.endsWith(`/lancamentos/${item.slug}`)) {
          errors.push(
            `${relPath} (${entryId}): launch "${item.slug}" url "${item.url}" does not end with "/lancamentos/${item.slug}"`,
          );
        }
      }
      compareSlugSets(`${relPath} launches`, manifestLaunchSlugs, launchSlugs, errors);
    }

    if (Array.isArray(entry?.data?.neighborhoods)) {
      foundNeighborhoodsEntry = true;
      const manifestBairroSlugs = [];
      for (const item of entry.data.neighborhoods) {
        if (typeof item?.slug !== 'string' || item.slug.trim().length === 0) {
          errors.push(`${relPath} (${entryId}): neighborhood item is missing a valid "slug"`);
          continue;
        }
        manifestBairroSlugs.push(item.slug);
        if (typeof item.url !== 'string' || !item.url.endsWith(`/bairros/${item.slug}`)) {
          errors.push(
            `${relPath} (${entryId}): neighborhood "${item.slug}" url "${item.url}" does not end with "/bairros/${item.slug}"`,
          );
        }
      }
      compareSlugSets(`${relPath} neighborhoods`, manifestBairroSlugs, bairroSlugs, errors);
    }
  }

  for (const tool of registeredTools) {
    if (!declaredCapabilities.has(tool)) {
      errors.push(
        `${relPath}: registered WebMCP tool "${tool}" is not advertised in any entry capabilities`,
      );
    }
  }

  if (!foundLaunchesEntry) {
    errors.push(`${relPath}: missing entry with data.launches array`);
  }
  if (!foundNeighborhoodsEntry) {
    errors.push(`${relPath}: missing entry with data.neighborhoods array`);
  }
}

function extractUrlSlugs(text, prefix) {
  const regex = new RegExp(`https?://[^\\s)]+/${prefix}/([a-z0-9-]+)(?=[)\\s/?#]|$)`, 'g');
  const slugs = [];
  for (const match of text.matchAll(regex)) {
    slugs.push(match[1]);
  }
  return slugs;
}

export async function runDiscoveryParityCheck() {
  const errors = [];

  const [{ launches, bairros }, webmcpSource, ardRaw, aiCatalogRaw, llmsTxt] = await Promise.all([
    loadCatalog(),
    readFile(WEBMCP_PROVIDERS_PATH, 'utf8'),
    readFile(ARD_JSON_PATH, 'utf8'),
    readFile(AI_CATALOG_JSON_PATH, 'utf8'),
    readFile(LLMS_TXT_PATH, 'utf8'),
  ]);

  const registeredTools = extractWebMcpToolNames(webmcpSource);
  if (registeredTools.length === 0) {
    errors.push(
      'apps/web-seo/src/app/core/webmcp.providers.ts: failed to extract any WebMCP tools from provideExperimentalWebMcpTools([...])',
    );
  }

  const launchSlugs = launches.map((item) => item.slug);
  const bairroSlugs = bairros.map((item) => item.slug);

  let ard = null;
  let aiCatalog = null;

  try {
    ard = JSON.parse(ardRaw);
  } catch (err) {
    errors.push(`apps/web-seo/public/.well-known/ard.json: invalid JSON (${err.message})`);
  }

  try {
    aiCatalog = JSON.parse(aiCatalogRaw);
  } catch (err) {
    errors.push(`apps/web-seo/public/.well-known/ai-catalog.json: invalid JSON (${err.message})`);
  }

  if (ard) {
    validateManifest(
      ard,
      'apps/web-seo/public/.well-known/ard.json',
      registeredTools,
      launchSlugs,
      bairroSlugs,
      errors,
    );
  }

  if (aiCatalog) {
    validateManifest(
      aiCatalog,
      'apps/web-seo/public/.well-known/ai-catalog.json',
      registeredTools,
      launchSlugs,
      bairroSlugs,
      errors,
    );
  }

  if (ard?.specVersion && aiCatalog?.specVersion && ard.specVersion !== aiCatalog.specVersion) {
    errors.push(
      `specVersion mismatch between ard.json ("${ard.specVersion}") and ai-catalog.json ("${aiCatalog.specVersion}")`,
    );
  }

  // Validate llms.txt launch/neighborhood slugs and ARD specVersion
  const llmsLaunchSlugs = extractUrlSlugs(llmsTxt, 'lancamentos');
  const llmsBairroSlugs = extractUrlSlugs(llmsTxt, 'bairros');
  compareSlugSets('apps/web-seo/public/llms.txt launches', llmsLaunchSlugs, launchSlugs, errors);
  compareSlugSets(
    'apps/web-seo/public/llms.txt neighborhoods',
    llmsBairroSlugs,
    bairroSlugs,
    errors,
  );

  const ardVersionMatch = /\bARD\s+v([0-9]+(?:\.[0-9]+)*)\b/.exec(llmsTxt);
  if (!ardVersionMatch) {
    errors.push('apps/web-seo/public/llms.txt: missing "ARD v<version>" reference');
  } else if (ard?.specVersion && ardVersionMatch[1] !== ard.specVersion) {
    errors.push(
      `apps/web-seo/public/llms.txt: cites "ARD v${ardVersionMatch[1]}" but ard.json declares specVersion "${ard.specVersion}"`,
    );
  }

  return {
    errors,
    summary: `${registeredTools.length} WebMCP tools, ${launchSlugs.length} launches, ${bairroSlugs.length} bairros verified across ard.json, ai-catalog.json, and llms.txt`,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runDiscoveryParityCheck()
    .then(({ errors, summary }) => {
      if (errors.length > 0) {
        console.error(`\nDiscovery parity check FAILED with ${errors.length} error(s):`);
        for (const err of errors) {
          console.error(`  - ${err}`);
        }
        process.exit(1);
      }
      console.log(`Discovery parity check PASSED (${summary}).`);
    })
    .catch((err) => {
      console.error('Discovery parity check crashed:', err);
      process.exit(1);
    });
}
