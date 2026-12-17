#!/usr/bin/env node
/**
 * Self-contained build-time static SEO & 404 generator for Cloudflare Workers
 * (root directory: `apps/web-seo`).
 *
 * Generates into `apps/web-seo/dist/web-seo/browser/`:
 *   - `sitemap.xml` (using `buildSitemapXml` from `src/app/core/sitemap-builder.ts`)
 *   - `robots.txt`
 *   - `llms.txt`
 *   - `.well-known/ard.json`
 *   - `404.html` (promoted from prerendered `404/index.html`)
 *
 * Usage (from `apps/web-seo`):
 *   node scripts/generate-static-seo.mjs
 */

import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.resolve(__dirname, '..');

export const DIST_BROWSER_DIR = path.join(APP_DIR, 'dist/web-seo/browser');
const CORE_DIR = path.join(APP_DIR, 'src/app/core');
export const CANONICAL_SITE_URL = 'https://meuterraco.com.br';

function hasExportModifier(node) {
  return Boolean(node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword));
}

async function extractExportedArrayFromTs(filePath, exportName) {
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

/**
 * Loads `buildSitemapXml` directly from `src/app/core/sitemap-builder.ts`
 * so the static build uses the exact same sitemap logic without duplication.
 */
async function loadBuildSitemapXml() {
  const urlUtilsSrc = await readFile(path.join(CORE_DIR, 'url.utils.ts'), 'utf8');
  const sitemapBuilderSrc = await readFile(path.join(CORE_DIR, 'sitemap-builder.ts'), 'utf8');

  const transpile = (code) =>
    ts.transpileModule(code, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText;

  const urlUtilsExports = {};
  new Function('exports', transpile(urlUtilsSrc))(urlUtilsExports);

  const builderExports = {};
  const customRequire = (id) => {
    if (id === './url.utils') {
      return urlUtilsExports;
    }
    throw new Error(`Unexpected import "${id}" in sitemap-builder.ts`);
  };
  new Function('exports', 'require', transpile(sitemapBuilderSrc))(builderExports, customRequire);

  if (typeof builderExports.buildSitemapXml !== 'function') {
    throw new Error('Failed to load buildSitemapXml from sitemap-builder.ts');
  }
  return builderExports.buildSitemapXml;
}

export function buildRobotsTxt(siteUrl = CANONICAL_SITE_URL) {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  return `User-Agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
}

export function buildLlmsTxt(siteUrl, lancamentos, bairros) {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = lancamentos.filter((item) => item && item.published !== false);
  const publishedBairros = bairros.filter((item) => item && item.published !== false);

  const launchLines = publishedLaunches.map((item) => {
    const summary = item.subtitulo || item.descricaoSeo || item.tipologia || '';
    return `- [${item.nome} — ${item.bairro}](${baseUrl}/lancamentos/${item.slug}): ${summary}`;
  });

  const bairroLines = publishedBairros.map((item) => {
    const summary = item.resumo || item.descricaoSeo || '';
    return `- [${item.nome}](${baseUrl}/bairros/${item.slug}): ${summary}`;
  });

  return [
    '# Terraço',
    '',
    '> Curadoria de lançamentos imobiliários residenciais em Belo Horizonte (MG), com plantas claras, informações transparentes de metragem, vagas e entrega, e atendimento direto no WhatsApp sem burocracia.',
    '',
    'O Terraço reúne lançamentos selecionados em bairros estratégicos de Belo Horizonte, permitindo comparar tipologias, áreas privativas, diferenciais de lazer e condições direto pelo site ou com um especialista via WhatsApp.',
    '',
    '## Páginas Principais',
    '',
    `- [Início](${baseUrl}/): Busca rápida por bairro ou lançamento e destaques selecionados em Belo Horizonte.`,
    `- [Catálogo de Lançamentos](${baseUrl}/lancamentos): Lista completa de empreendimentos com filtros por bairro, tipologia e busca textual.`,
    `- [Guia de Bairros](${baseUrl}/bairros): Panorama dos bairros com lançamentos ativos em Belo Horizonte.`,
    '',
    '## Lançamentos em Belo Horizonte',
    '',
    ...launchLines,
    '',
    '## Bairros Atendidos',
    '',
    ...bairroLines,
    '',
    '## Descoberta para Agentes de IA',
    '',
    `- [ARD Manifest](${baseUrl}/.well-known/ard.json): Catálogo Agentic Resource Discovery (ARD v0.91) com os recursos estruturados do domínio.`,
    `- [Sitemap XML](${baseUrl}/sitemap.xml): Mapa completo de URLs indexáveis do Terraço.`,
    '',
  ].join('\n');
}

export function buildArdJson(siteUrl, lancamentos, bairros) {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const publishedLaunches = lancamentos.filter((item) => item && item.published !== false);
  const publishedBairros = bairros.filter((item) => item && item.published !== false);

  const manifest = {
    specVersion: '1.0',
    entries: [
      {
        identifier: 'urn:air:meuterraco.com.br:web:llms-txt',
        displayName: 'Terraço — Índice de Conteúdo para LLMs (llms.txt)',
        type: 'text/markdown; profile="urn:air:agent-skills"',
        url: `${baseUrl}/llms.txt`,
        representativeQueries: [
          'Quais lançamentos imobiliários estão disponíveis no Terraço em Belo Horizonte?',
          'Resumo dos bairros e empreendimentos residenciais do Terraço em BH',
          'Como funciona o atendimento do Terraço para imóveis na planta em BH?',
        ],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:launches-catalog',
        displayName: 'Terraço — Catálogo de Lançamentos em Belo Horizonte',
        type: 'application/ai-catalog+json',
        data: {
          catalogUrl: `${baseUrl}/lancamentos`,
          city: 'Belo Horizonte',
          state: 'MG',
          launches: publishedLaunches.map((item) => ({
            slug: item.slug,
            name: item.nome,
            neighborhood: item.bairro,
            url: `${baseUrl}/lancamentos/${item.slug}`,
          })),
        },
        capabilities: ['list_launches', 'get_launch_details', 'search_launches', 'filter_launches'],
        representativeQueries: [
          'Buscar apartamentos de 2 quartos na planta no Estoril em BH',
          'Detalhes de metragem, plantas e vagas do Prime View',
          'Comparar lançamentos imobiliários em Santa Efigênia e Serrano',
        ],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:neighborhood-guides',
        displayName: 'Terraço — Guia de Bairros de Belo Horizonte',
        type: 'application/ai-catalog+json',
        data: {
          indexUrl: `${baseUrl}/bairros`,
          neighborhoods: publishedBairros.map((item) => ({
            slug: item.slug,
            name: item.nome,
            url: `${baseUrl}/bairros/${item.slug}`,
          })),
        },
        capabilities: ['list_neighborhoods'],
        representativeQueries: [
          'Como é morar no bairro Estoril em Belo Horizonte?',
          'Guia de bairros com lançamentos imobiliários em BH',
          'Quais bairros o Terraço atende em Belo Horizonte?',
        ],
      },
    ],
  };

  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export async function generateStaticSeoFiles(options = {}) {
  const distBrowserDir = options.distBrowserDir ?? DIST_BROWSER_DIR;
  const siteUrl = options.siteUrl ?? CANONICAL_SITE_URL;

  if (!existsSync(distBrowserDir)) {
    throw new Error(
      `Browser build directory not found: ${path.relative(APP_DIR, distBrowserDir)}. Run ng build first.`,
    );
  }

  const [lancamentos, bairros, buildSitemapXml] = await Promise.all([
    extractExportedArrayFromTs(path.join(CORE_DIR, 'lancamentos.data.ts'), 'LANCAMENTOS'),
    extractExportedArrayFromTs(path.join(CORE_DIR, 'bairros.data.ts'), 'BAIRROS_BH'),
    loadBuildSitemapXml(),
  ]);

  const sitemapXml = buildSitemapXml(siteUrl, lancamentos, bairros);
  const robotsTxt = buildRobotsTxt(siteUrl);
  const llmsTxt = buildLlmsTxt(siteUrl, lancamentos, bairros);
  const ardJson = buildArdJson(siteUrl, lancamentos, bairros);

  const wellKnownDir = path.join(distBrowserDir, '.well-known');
  await mkdir(wellKnownDir, { recursive: true });

  await Promise.all([
    writeFile(path.join(distBrowserDir, 'sitemap.xml'), sitemapXml, 'utf8'),
    writeFile(path.join(distBrowserDir, 'robots.txt'), robotsTxt, 'utf8'),
    writeFile(path.join(distBrowserDir, 'llms.txt'), llmsTxt, 'utf8'),
    writeFile(path.join(wellKnownDir, 'ard.json'), ardJson, 'utf8'),
  ]);

  const prerendered404Dir = path.join(distBrowserDir, '404');
  const prerendered404Html = path.join(prerendered404Dir, 'index.html');
  const root404Html = path.join(distBrowserDir, '404.html');
  if (existsSync(prerendered404Html)) {
    await copyFile(prerendered404Html, root404Html);
    await rm(prerendered404Dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  generateStaticSeoFiles()
    .then(() => {
      console.log(
        'Generated static SEO files (sitemap.xml, robots.txt, llms.txt, .well-known/ard.json, 404.html).',
      );
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
