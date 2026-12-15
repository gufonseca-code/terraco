/**
 * Shared Node loader for extracting exported array literals (`LANCAMENTOS`, `BAIRROS_BH`)
 * directly from the Angular TypeScript data modules without executing extensionless
 * Angular imports.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const LANCAMENTOS_DATA_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/app/core/lancamentos.data.ts',
);

export const BAIRROS_DATA_PATH = path.join(
  ROOT_DIR,
  'apps/web-seo/src/app/core/bairros.data.ts',
);

function hasExportModifier(node) {
  return Boolean(
    node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
  );
}

/**
 * Extracts and evaluates an exported array literal from a TypeScript module
 * using the TypeScript compiler API (`createSourceFile` + `transpileModule`).
 *
 * @param {string} filePath Absolute path to the `.ts` data module.
 * @param {string} exportName Exported variable identifier (e.g. `LANCAMENTOS`).
 * @returns {Promise<unknown[]>}
 */
export async function extractExportedArrayFromTs(filePath, exportName) {
  const sourceText = await readFile(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);

  let initializerText = null;

  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement) || !hasExportModifier(statement)) {
      continue;
    }

    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.name.text === exportName &&
        declaration.initializer
      ) {
        initializerText = declaration.initializer.getText(sourceFile);
        break;
      }
    }

    if (initializerText !== null) {
      break;
    }
  }

  if (initializerText === null) {
    throw new Error(`Could not find exported "${exportName}" declaration in ${filePath}`);
  }

  const transpiled = ts.transpileModule(`const __DATA__ = ${initializerText};`, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.Preserve,
    },
    reportDiagnostics: true,
  });

  const errors = (transpiled.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (errors.length > 0) {
    const messages = errors
      .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
      .join('; ');
    throw new Error(`Failed to transpile "${exportName}" from ${filePath}: ${messages}`);
  }

  const data = new Function(`${transpiled.outputText}\nreturn __DATA__;`)();
  if (!Array.isArray(data)) {
    throw new Error(`Expected exported "${exportName}" in ${filePath} to evaluate to an array.`);
  }

  return data;
}

export async function loadLancamentosCatalog() {
  return extractExportedArrayFromTs(LANCAMENTOS_DATA_PATH, 'LANCAMENTOS');
}

export async function loadBairrosCatalog() {
  return extractExportedArrayFromTs(BAIRROS_DATA_PATH, 'BAIRROS_BH');
}
