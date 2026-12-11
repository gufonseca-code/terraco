#!/usr/bin/env node
/**
 * Shared TypeScript catalog loader for Node scripts.
 *
 * Extracts `LANCAMENTOS` from `apps/web-seo/src/app/core/lancamentos.data.ts`
 * and `BAIRROS_BH` from `apps/web-seo/src/app/core/bairros.data.ts` using the
 * repository's `typescript` compiler API so scripts consume the exact same
 * single-source TypeScript modules as the Angular SSR/prerendered app without
 * duplicating JSON seed files or introducing a bundler.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';

export const ROOT_DIR = path.resolve(import.meta.dirname, '..');

export const LANCAMENTOS_DATA_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/app/core/lancamentos.data.ts',
);
export const BAIRROS_DATA_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/app/core/bairros.data.ts');
export const PRODUCTION_HOSTNAMES_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/production-hostnames.ts',
);

function extractExportedArrayFromTs(filePath, exportName, sourceText) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);

  let initializerText = null;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === exportName &&
      node.initializer
    ) {
      initializerText = node.initializer.getText(sourceFile);
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (!initializerText) {
    throw new Error(
      `Could not find exported "${exportName}" array in ${path.relative(ROOT_DIR, filePath)}`,
    );
  }

  const transpiled = ts.transpileModule(`const __DATA__ = ${initializerText};`, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  });

  if (transpiled.diagnostics && transpiled.diagnostics.length > 0) {
    const messages = transpiled.diagnostics.map((d) =>
      ts.flattenDiagnosticMessageText(d.messageText, '\n'),
    );
    throw new Error(
      `Failed to transpile "${exportName}" from ${path.relative(ROOT_DIR, filePath)}: ${messages.join('; ')}`,
    );
  }

  const data = new Function(`${transpiled.outputText}\nreturn __DATA__;`)();
  if (!Array.isArray(data)) {
    throw new Error(
      `Expected "${exportName}" in ${path.relative(ROOT_DIR, filePath)} to evaluate to an array.`,
    );
  }

  return data;
}

export async function loadLancamentos() {
  const sourceText = await readFile(LANCAMENTOS_DATA_PATH, 'utf8');
  return extractExportedArrayFromTs(LANCAMENTOS_DATA_PATH, 'LANCAMENTOS', sourceText);
}

export async function loadBairros() {
  const sourceText = await readFile(BAIRROS_DATA_PATH, 'utf8');
  return extractExportedArrayFromTs(BAIRROS_DATA_PATH, 'BAIRROS_BH', sourceText);
}

export async function loadFirebaseMirrorHostnames() {
  const sourceText = await readFile(PRODUCTION_HOSTNAMES_PATH, 'utf8');
  return extractExportedArrayFromTs(
    PRODUCTION_HOSTNAMES_PATH,
    'FIREBASE_MIRROR_HOSTNAMES',
    sourceText,
  );
}

export async function loadCatalog() {
  const [launches, bairros] = await Promise.all([loadLancamentos(), loadBairros()]);
  return { launches, bairros };
}
