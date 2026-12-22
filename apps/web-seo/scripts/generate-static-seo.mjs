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
 *   - `_headers` (updated with build-time SHA-256 hashes for prerendered inline scripts)
 *
 * Usage (from `apps/web-seo`):
 *   node scripts/generate-static-seo.mjs
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_DIR = path.resolve(__dirname, '..');

export const DIST_BROWSER_DIR = path.join(APP_DIR, 'dist/web-seo/browser');
export const PUBLIC_HEADERS_PATH = path.join(APP_DIR, 'public/_headers');
export const MAX_CSP_HEADER_LINE_LENGTH = 1800;
const CORE_DIR = path.join(APP_DIR, 'src/app/core');
export const CANONICAL_SITE_URL = 'https://meuterraco.com.br';

const EXECUTABLE_SCRIPT_TYPES = new Set([
  '',
  'module',
  'text/javascript',
  'application/javascript',
  'application/ecmascript',
  'application/x-ecmascript',
  'application/x-javascript',
  'text/ecmascript',
  'text/javascript1.0',
  'text/javascript1.1',
  'text/javascript1.2',
  'text/javascript1.3',
  'text/javascript1.4',
  'text/javascript1.5',
  'text/jscript',
  'text/livescript',
  'text/x-ecmascript',
  'text/x-javascript',
]);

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

export function isExecutableScriptType(typeAttrValue) {
  if (!typeAttrValue) {
    return true;
  }
  const mimeType = typeAttrValue.split(';')[0].trim().toLowerCase();
  return EXECUTABLE_SCRIPT_TYPES.has(mimeType);
}

export function extractExecutableInlineScriptHashes(html) {
  const hashes = new Set();
  const scriptPattern = /<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(scriptPattern)) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';

    if (/(?:^|\s)src(?:\s*=|\s|$)/i.test(attrs)) {
      continue;
    }

    const typeMatch = attrs.match(/(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const typeValue = typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '';
    if (!isExecutableScriptType(typeValue)) {
      continue;
    }

    if (body.length === 0) {
      continue;
    }

    const digest = createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.add(`'sha256-${digest}'`);
  }

  return Array.from(hashes).sort();
}

async function listHtmlFilesRecursively(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const htmlFiles = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      htmlFiles.push(...(await listHtmlFilesRecursively(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      htmlFiles.push(fullPath);
    }
  }

  return htmlFiles.sort();
}

export async function collectDistScriptHashes(distBrowserDir = DIST_BROWSER_DIR) {
  const htmlFiles = await listHtmlFilesRecursively(distBrowserDir);
  const allHashes = new Set();

  for (const filePath of htmlFiles) {
    const html = await readFile(filePath, 'utf8');
    for (const hash of extractExecutableInlineScriptHashes(html)) {
      allHashes.add(hash);
    }
  }

  return Array.from(allHashes).sort();
}

export function injectScriptHashesIntoHeaders(
  headersContent,
  hashes,
  { maxLineLength = MAX_CSP_HEADER_LINE_LENGTH } = {},
) {
  const cspLinePattern = /^([ \t]*Content-Security-Policy:[ \t]*)([^\r\n]+)$/m;
  const match = headersContent.match(cspLinePattern);
  if (!match) {
    throw new Error('Content-Security-Policy header not found in _headers template.');
  }

  const prefix = match[1];
  const cspValue = match[2];

  let foundScriptSrc = false;
  const updatedDirectives = cspValue
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((directive) => {
      const tokens = directive.split(/\s+/).filter(Boolean);
      if (tokens[0]?.toLowerCase() !== 'script-src') {
        return directive;
      }

      foundScriptSrc = true;
      const filteredTokens = tokens.slice(1).filter((token) => {
        const lower = token.toLowerCase();
        return lower !== "'unsafe-inline'" && !lower.startsWith("'sha256-");
      });

      const selfIndex = filteredTokens.findIndex((token) => token.toLowerCase() === "'self'");
      const insertAt = selfIndex >= 0 ? selfIndex + 1 : 0;
      const mergedTokens = [
        ...filteredTokens.slice(0, insertAt),
        ...hashes,
        ...filteredTokens.slice(insertAt),
      ];

      return `script-src ${mergedTokens.join(' ')}`;
    });

  if (!foundScriptSrc) {
    throw new Error('script-src directive not found in Content-Security-Policy header.');
  }

  const updatedLine = `${prefix}${updatedDirectives.join('; ')}`;
  if (updatedLine.length > maxLineLength) {
    throw new Error(
      `Generated Content-Security-Policy header line is ${updatedLine.length} characters, ` +
        `exceeding the safe Cloudflare limit of ${maxLineLength} characters. ` +
        `Consider splitting hashes per route pattern in _headers.`,
    );
  }

  return headersContent.replace(cspLinePattern, updatedLine);
}

export async function generateStaticSeoFiles(options = {}) {
  const distBrowserDir = options.distBrowserDir ?? DIST_BROWSER_DIR;
  const siteUrl = options.siteUrl ?? CANONICAL_SITE_URL;
  const maxCspHeaderLineLength = options.maxCspHeaderLineLength ?? MAX_CSP_HEADER_LINE_LENGTH;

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

  const distHeadersPath = path.join(distBrowserDir, '_headers');
  const sourceHeadersPath =
    options.sourceHeadersPath ??
    (existsSync(PUBLIC_HEADERS_PATH) ? PUBLIC_HEADERS_PATH : distHeadersPath);

  const [scriptHashes, headersTemplate] = await Promise.all([
    collectDistScriptHashes(distBrowserDir),
    readFile(sourceHeadersPath, 'utf8'),
  ]);

  const updatedHeaders = injectScriptHashesIntoHeaders(headersTemplate, scriptHashes, {
    maxLineLength: maxCspHeaderLineLength,
  });
  await writeFile(distHeadersPath, updatedHeaders, 'utf8');

  return { scriptHashes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  generateStaticSeoFiles()
    .then(({ scriptHashes }) => {
      console.log(
        `Generated static SEO files (sitemap.xml, robots.txt, llms.txt, .well-known/ard.json, 404.html) ` +
          `and updated _headers with ${scriptHashes.length} SHA-256 script hashes.`,
      );
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
