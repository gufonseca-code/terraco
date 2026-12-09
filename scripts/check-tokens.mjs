#!/usr/bin/env node
/**
 * Verifies design token parity across:
 *   1. `branding/tokens.json` -> `branding/tokens.css` (generated output must match)
 *   2. `apps/web-seo/src/index.html` `<meta name="theme-color">` === `color.canvas`
 *   3. `apps/web-seo/src/styles.css` does not re-declare any CSS variable owned by `branding/tokens.css`
 *   4. `apps/web-seo/src/` contains no stale color literals (`rgba(30, 29, 27`, `rgba(46, 91, 70`, `#F8F5EA`)
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ROOT_DIR,
  TOKENS_CSS_PATH,
  TOKENS_JSON_PATH,
  generateTokensCss,
  getOwnedTokenCssVars,
  resolveTokenPrimitiveValue,
} from './build-tokens.mjs';

const WEB_SRC_DIR = path.join(ROOT_DIR, 'apps/web-seo/src');
const INDEX_HTML_PATH = path.join(WEB_SRC_DIR, 'index.html');
const STYLES_CSS_PATH = path.join(WEB_SRC_DIR, 'styles.css');

const STALE_COLOR_PATTERNS = [
  { label: 'rgba(30, 29, 27, ...)', regex: /rgba\(\s*30\s*,\s*29\s*,\s*27\b/gi },
  { label: 'rgba(46, 91, 70, ...)', regex: /rgba\(\s*46\s*,\s*91\s*,\s*70\b/gi },
  { label: '#F8F5EA', regex: /#f8f5ea\b/gi },
];

const TEXT_FILE_EXTENSIONS = new Set(['.ts', '.html', '.css', '.scss', '.svg', '.json']);

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

function stripTailwindThemeBlocks(css) {
  const result = [];
  let index = 0;

  while (index < css.length) {
    const match = /@theme\b[^{]*\{/g;
    match.lastIndex = index;
    const found = match.exec(css);
    if (!found) {
      result.push(css.slice(index));
      break;
    }

    result.push(css.slice(index, found.index));

    let depth = 1;
    let cursor = found.index + found[0].length;
    while (cursor < css.length && depth > 0) {
      const ch = css[cursor];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      cursor += 1;
    }

    // Preserve line breaks so line numbers remain accurate for error reporting.
    const skipped = css.slice(found.index, cursor);
    result.push(skipped.replace(/[^\n]/g, ' '));
    index = cursor;
  }

  return result.join('');
}

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath)));
    } else if (TEXT_FILE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  return files;
}

async function main() {
  const [tokensJsonRaw, tokensCssRaw, indexHtmlRaw, stylesCssRaw] = await Promise.all([
    readFile(TOKENS_JSON_PATH, 'utf8'),
    readFile(TOKENS_CSS_PATH, 'utf8'),
    readFile(INDEX_HTML_PATH, 'utf8'),
    readFile(STYLES_CSS_PATH, 'utf8'),
  ]);

  const tokens = JSON.parse(tokensJsonRaw);
  const errors = [];

  // 1. Verify branding/tokens.css matches generated output of branding/tokens.json
  const expectedTokensCss = normalizeLineEndings(generateTokensCss(tokens));
  const actualTokensCss = normalizeLineEndings(tokensCssRaw);
  if (actualTokensCss !== expectedTokensCss) {
    errors.push(
      'branding/tokens.css is out of sync with branding/tokens.json. Run `npm run build:tokens` to regenerate.',
    );
  }

  // 2. Verify apps/web-seo/src/index.html theme-color matches color.canvas
  let canonicalCanvas;
  try {
    canonicalCanvas = resolveTokenPrimitiveValue(tokens, 'color.canvas');
  } catch (err) {
    errors.push(`branding/tokens.json invalid color.canvas: ${err.message}`);
  }
  if (typeof canonicalCanvas === 'string') {
    const themeColorMatch = indexHtmlRaw.match(
      /<meta\s+[^>]*name=["']theme-color["'][^>]*content=["']([^"']+)["'][^>]*\/?>/i,
    );
    if (!themeColorMatch) {
      errors.push('apps/web-seo/src/index.html is missing <meta name="theme-color" ...>');
    } else if (themeColorMatch[1].toUpperCase() !== canonicalCanvas.toUpperCase()) {
      errors.push(
        `apps/web-seo/src/index.html theme-color mismatch: expected "${canonicalCanvas}", found "${themeColorMatch[1]}"`,
      );
    }
  }

  // 3. Verify apps/web-seo/src/styles.css does not re-declare any variable owned by branding/tokens.css
  const ownedVars = new Set(getOwnedTokenCssVars());
  const cleanedStylesCss = stripTailwindThemeBlocks(stripCssComments(stylesCssRaw));
  const styleLines = cleanedStylesCss.split('\n');
  for (let i = 0; i < styleLines.length; i += 1) {
    const declMatches = styleLines[i].matchAll(/(--[a-z0-9-]+)\s*:/gi);
    for (const match of declMatches) {
      const varName = match[1];
      if (ownedVars.has(varName)) {
        errors.push(
          `apps/web-seo/src/styles.css:${i + 1} re-declares token "${varName}" owned by branding/tokens.css`,
        );
      }
    }
  }

  // 4. Verify zero stale color literals in apps/web-seo/src/
  const srcFiles = await collectFiles(WEB_SRC_DIR);
  for (const filePath of srcFiles) {
    const content = await readFile(filePath, 'utf8');
    const lines = content.split('\n');
    const relPath = path.relative(ROOT_DIR, filePath);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const { label, regex } of STALE_COLOR_PATTERNS) {
        regex.lastIndex = 0;
        if (regex.test(line)) {
          errors.push(`${relPath}:${i + 1} contains stale color literal (${label})`);
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`\nToken parity check FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Token parity check PASSED (${ownedVars.size} tokens verified, ${srcFiles.length} source files scanned).`,
  );
}

main().catch((err) => {
  console.error('Token parity check crashed:', err);
  process.exit(1);
});
