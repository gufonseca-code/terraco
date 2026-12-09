#!/usr/bin/env node
/**
 * Verifies data parity between `apps/web-seo/src/app/core/lancamentos.data.ts`
 * and `scripts/seed-launches.json`.
 *
 * Exits 1 on any mismatch.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const TS_DATA_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/core/lancamentos.data.ts');
const SEED_JSON_PATH = path.join(ROOT_DIR, 'scripts/seed-launches.json');

function extractLancamentosFromTs(sourceText) {
  const sourceFile = ts.createSourceFile(
    TS_DATA_PATH,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
  );

  let initializerText = null;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'LANCAMENTOS' &&
      node.initializer
    ) {
      initializerText = node.initializer.getText(sourceFile);
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (!initializerText) {
    throw new Error('Could not find LANCAMENTOS array in lancamentos.data.ts');
  }

  const transpiled = ts.transpileModule(`const __DATA__ = ${initializerText};`, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  });

  return new Function(`${transpiled.outputText}\nreturn __DATA__;`)();
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }

  if (typeof a === 'object') {
    const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
    const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]),
    );
  }

  return false;
}

async function main() {
  const [tsRaw, jsonRaw] = await Promise.all([
    readFile(TS_DATA_PATH, 'utf8'),
    readFile(SEED_JSON_PATH, 'utf8'),
  ]);

  const tsLaunches = extractLancamentosFromTs(tsRaw);
  const jsonLaunches = JSON.parse(jsonRaw);

  const tsBySlug = new Map(tsLaunches.map((item) => [item.slug, item]));
  const jsonBySlug = new Map(jsonLaunches.map((item) => [item.slug, item]));

  const errors = [];

  for (const slug of tsBySlug.keys()) {
    if (!jsonBySlug.has(slug)) {
      errors.push(`[${slug}] Missing in scripts/seed-launches.json`);
    }
  }
  for (const slug of jsonBySlug.keys()) {
    if (!tsBySlug.has(slug)) {
      errors.push(`[${slug}] Missing in lancamentos.data.ts`);
    }
  }

  const requiredFields = [
    'nome',
    'construtora',
    'bairro',
    'cidade',
    'uf',
    'endereco',
    'badge',
    'quartos',
    'metragem',
    'tipologias',
    'vagas',
    'precoAPartirDe',
    'fluxoDireto',
    'imagem',
    'imagemWidth',
    'imagemHeight',
    'ogImage',
    'ogImageWidth',
    'ogImageHeight',
  ];

  for (const [slug, tsItem] of tsBySlug.entries()) {
    const jsonItem = jsonBySlug.get(slug);
    if (!jsonItem) continue;

    for (const field of requiredFields) {
      if (!deepEqual(tsItem[field], jsonItem[field])) {
        errors.push(
          `[${slug}] ${field} mismatch:\n  ts:   ${JSON.stringify(tsItem[field])}\n  json: ${JSON.stringify(jsonItem[field])}`,
        );
      }
    }
  }

  if (errors.length > 0) {
    console.error(`\nData parity check FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`Data parity check PASSED (${tsLaunches.length} launches checked).`);
}

main().catch((err) => {
  console.error('Data parity check crashed:', err);
  process.exit(1);
});
