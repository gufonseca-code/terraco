#!/usr/bin/env node
/**
 * Verifies data parity between `apps/web-seo/src/app/core/lancamentos.data.ts`
 * and `scripts/seed-launches.json`.
 *
 * Exits 1 on any mismatch, except for the three known image-dimension drifts
 * which are reported as warnings until the source of truth is decided.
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

const KNOWN_DIMENSION_WARNINGS = new Map([
  ['prime-view', { ts: [800, 480], json: [1024, 614] }],
  ['horizon', { ts: [640, 400], json: [641, 576] }],
  ['brumadinho-165', { ts: [800, 1047], json: [1400, 1833] }],
  ['upside-square', { ts: [640, 400], json: [641, 1024] }],
]);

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

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateMonthlyCosts(launch, label, errors) {
  const custos = launch?.custosMensaisEstimados;
  if (custos === undefined) {
    return;
  }
  if (custos === null || typeof custos !== 'object') {
    errors.push(`${label}.custosMensaisEstimados: must be an object`);
    return;
  }

  const field = (name) => `${label}.custosMensaisEstimados.${name}`;
  const { condominioMensal, iptuMensal, iptuAnualReferencia, observacaoFonte, estimado } = custos;

  if (typeof estimado !== 'boolean') {
    errors.push(`${field('estimado')}: must be a boolean (got ${estimado})`);
  }
  if (!isNonEmptyString(observacaoFonte)) {
    errors.push(`${field('observacaoFonte')}: must be a non-empty string`);
  }

  const hasCondo = condominioMensal !== undefined;
  const hasIptu = iptuMensal !== undefined;
  if (!hasCondo && !hasIptu) {
    errors.push(
      `${label}.custosMensaisEstimados: must define at least one of condominioMensal or iptuMensal`,
    );
  }
  if (hasCondo && (!isFiniteNumber(condominioMensal) || condominioMensal <= 0)) {
    errors.push(
      `${field('condominioMensal')}: must be a positive finite number (got ${condominioMensal})`,
    );
  }
  if (hasIptu && (!isFiniteNumber(iptuMensal) || iptuMensal <= 0)) {
    errors.push(`${field('iptuMensal')}: must be a positive finite number (got ${iptuMensal})`);
  }
  if (iptuAnualReferencia !== undefined) {
    if (!isFiniteNumber(iptuAnualReferencia) || iptuAnualReferencia <= 0) {
      errors.push(
        `${field('iptuAnualReferencia')}: must be a positive finite number (got ${iptuAnualReferencia})`,
      );
    } else if (hasIptu && isFiniteNumber(iptuMensal) && iptuMensal > 0) {
      if (Math.abs(iptuAnualReferencia - iptuMensal * 12) > 12) {
        errors.push(
          `${field('iptuAnualReferencia')}: ${iptuAnualReferencia} is inconsistent with 12 × iptuMensal (${iptuMensal * 12})`,
        );
      }
    }
  }
}

function isKnownDimensionWarning(slug, tsItem, jsonItem) {
  const known = KNOWN_DIMENSION_WARNINGS.get(slug);
  if (!known) return false;
  return (
    tsItem.imagemWidth === known.ts[0] &&
    tsItem.imagemHeight === known.ts[1] &&
    jsonItem.imagemWidth === known.json[0] &&
    jsonItem.imagemHeight === known.json[1]
  );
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
  const warnings = [];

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
    'custosMensaisEstimados',
    'fluxoDireto',
    'imagem',
    'imagemWidth',
    'imagemHeight',
  ];

  for (const [slug, tsItem] of tsBySlug.entries()) {
    validateMonthlyCosts(tsItem, `[${slug}] ts`, errors);
    const jsonItem = jsonBySlug.get(slug);
    if (!jsonItem) continue;
    validateMonthlyCosts(jsonItem, `[${slug}] json`, errors);

    for (const field of requiredFields) {
      if (field === 'imagemWidth' || field === 'imagemHeight') {
        if (tsItem[field] !== jsonItem[field]) {
          if (isKnownDimensionWarning(slug, tsItem, jsonItem)) {
            if (field === 'imagemWidth') {
              warnings.push(
                `[${slug}] Known image-dimension drift: lancamentos.data.ts=${tsItem.imagemWidth}x${tsItem.imagemHeight} vs seed-launches.json=${jsonItem.imagemWidth}x${jsonItem.imagemHeight}`,
              );
            }
          } else {
            errors.push(
              `[${slug}] ${field} mismatch: ts=${JSON.stringify(tsItem[field])} vs json=${JSON.stringify(jsonItem[field])}`,
            );
          }
        }
        continue;
      }

      if (!deepEqual(tsItem[field], jsonItem[field])) {
        errors.push(
          `[${slug}] ${field} mismatch:\n  ts:   ${JSON.stringify(tsItem[field])}\n  json: ${JSON.stringify(jsonItem[field])}`,
        );
      }
    }
  }

  for (const warning of warnings) {
    console.warn(`WARN: ${warning}`);
  }

  if (errors.length > 0) {
    console.error(`\nData parity check FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Data parity check PASSED (${tsLaunches.length} launches checked, ${warnings.length} known warning(s)).`,
  );
}

main().catch((err) => {
  console.error('Data parity check crashed:', err);
  process.exit(1);
});
