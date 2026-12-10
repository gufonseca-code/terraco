#!/usr/bin/env node
/**
 * Verifies design token parity across:
 *   1. `branding/tokens.json` -> `branding/tokens.css` and `apps/web-seo/src/generated/theme.css`
 *   2. `apps/web-seo/src/index.html` `<meta name="theme-color">` === `color.canvas`
 *   3. `apps/web-seo/src/styles.css` does not declare `:root` custom properties outside the
 *      runtime variable allowlist and does not re-declare any token owned by `branding/tokens.css`
 *   4. `branding/` and `apps/web-seo/src/` contain no stale color literals
 *      (`rgba(30, 29, 27`, `rgba(46, 91, 70`, `#F8F5EA`)
 *   5. All backticked `color.*`, `typography.*`, `radius.*`, `shadow.*`, and `motion.*`
 *      token paths in `branding/DESIGN.md` resolve in `branding/tokens.json`
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ROOT_DIR,
  THEME_CSS_PATH,
  TOKENS_CSS_PATH,
  TOKENS_JSON_PATH,
  generateThemeCss,
  generateTokensCss,
  getOwnedTokenCssVars,
  resolveTokenPrimitiveValue,
} from './build-tokens.mjs';

const BRANDING_DIR = path.join(ROOT_DIR, 'branding');
const DESIGN_MD_PATH = path.join(BRANDING_DIR, 'DESIGN.md');
const WEB_SRC_DIR = path.join(ROOT_DIR, 'apps/web-seo/src');
const INDEX_HTML_PATH = path.join(WEB_SRC_DIR, 'index.html');
const STYLES_CSS_PATH = path.join(WEB_SRC_DIR, 'styles.css');
const DESIGN_TOKEN_PATH_REGEX = /`((?:color|typography|radius|shadow|motion)\.[a-zA-Z0-9_.-]+)`/g;

/**
 * Runtime CSS custom properties that are dynamically mutated or configured in CSS
 * at runtime and are explicitly allowed inside `:root` in `apps/web-seo/src/styles.css`.
 */
const RUNTIME_ROOT_VAR_ALLOWLIST = new Set([
  '--terraco-top-inset',
  '--terraco-bottom-inset',
  '--terraco-consent-banner-inset',
  '--terraco-navbar-height',
  '--terraco-reveal-start',
  '--terraco-reveal-end',
]);

const STALE_COLOR_PATTERNS = [
  { label: 'rgba(30, 29, 27, ...)', regex: /rgba\(\s*30\s*,\s*29\s*,\s*27\b/gi },
  { label: 'rgba(46, 91, 70, ...)', regex: /rgba\(\s*46\s*,\s*91\s*,\s*70\b/gi },
  { label: '#F8F5EA', regex: /#f8f5ea\b/gi },
];

const TEXT_FILE_EXTENSIONS = new Set(['.ts', '.html', '.css', '.scss', '.svg', '.json', '.md']);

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

function lineNumberAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i += 1) {
    if (text[i] === '\n') line += 1;
  }
  return line;
}

/**
 * Finds all `:root` rule blocks (including nested inside `@media` / `@supports` / `@layer`)
 * and returns their custom property declarations with 1-based line numbers.
 */
function findRootDeclarations(css) {
  const declarations = [];

  function walk(text, baseOffset) {
    let i = 0;
    let preludeStart = 0;

    while (i < text.length) {
      const ch = text[i];
      if (ch === ';') {
        preludeStart = i + 1;
        i += 1;
        continue;
      }

      if (ch === '{') {
        const prelude = text.slice(preludeStart, i).trim();
        let depth = 1;
        let j = i + 1;
        while (j < text.length && depth > 0) {
          if (text[j] === '{') depth += 1;
          else if (text[j] === '}') depth -= 1;
          j += 1;
        }
        const body = text.slice(i + 1, j - 1);
        const bodyOffset = baseOffset + i + 1;

        if (
          prelude.startsWith('@media') ||
          prelude.startsWith('@supports') ||
          prelude.startsWith('@layer')
        ) {
          walk(body, bodyOffset);
        } else {
          const selectors = prelude.split(',').map((s) => s.trim());
          if (selectors.includes(':root')) {
            for (const match of body.matchAll(/(?:^|[;\s])(--[a-z0-9-]+)\s*:/gi)) {
              const varOffset = bodyOffset + match.index + match[0].indexOf(match[1]);
              declarations.push({
                varName: match[1],
                line: lineNumberAt(css, varOffset),
              });
            }
          }
        }

        i = j;
        preludeStart = i;
        continue;
      }

      i += 1;
    }
  }

  walk(css, 0);
  return declarations;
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

async function readOptionalFile(filePath) {
  try {
    return await readFile(filePath, 'utf8');
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

function tokenPathExists(tokens, tokenPath) {
  const parts = tokenPath.split('.');
  let current = tokens;
  for (const part of parts) {
    if (current == null || typeof current !== 'object' || !Object.hasOwn(current, part)) {
      return false;
    }
    current = current[part];
  }
  return current != null && typeof current === 'object';
}

function findDesignDocTokenReferences(markdown) {
  const refs = [];
  const lines = normalizeLineEndings(markdown).split('\n');
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) {
      continue;
    }

    DESIGN_TOKEN_PATH_REGEX.lastIndex = 0;
    for (const match of line.matchAll(DESIGN_TOKEN_PATH_REGEX)) {
      refs.push({ tokenPath: match[1], line: i + 1 });
    }
  }

  return refs;
}

async function main() {
  const [tokensJsonRaw, tokensCssRaw, themeCssRaw, indexHtmlRaw, stylesCssRaw, designMdRaw] =
    await Promise.all([
      readFile(TOKENS_JSON_PATH, 'utf8'),
      readFile(TOKENS_CSS_PATH, 'utf8'),
      readOptionalFile(THEME_CSS_PATH),
      readFile(INDEX_HTML_PATH, 'utf8'),
      readFile(STYLES_CSS_PATH, 'utf8'),
      readFile(DESIGN_MD_PATH, 'utf8'),
    ]);

  const tokens = JSON.parse(tokensJsonRaw);
  const errors = [];

  // 1a. Verify branding/tokens.css matches generated output of branding/tokens.json
  const expectedTokensCss = normalizeLineEndings(generateTokensCss(tokens));
  const actualTokensCss = normalizeLineEndings(tokensCssRaw);
  if (actualTokensCss !== expectedTokensCss) {
    errors.push(
      'branding/tokens.css is out of sync with branding/tokens.json. Run `npm run build:tokens` to regenerate.',
    );
  }

  // 1b. Verify apps/web-seo/src/generated/theme.css matches generated output of branding/tokens.json
  const expectedThemeCss = normalizeLineEndings(generateThemeCss(tokens));
  if (themeCssRaw === null) {
    errors.push(
      'apps/web-seo/src/generated/theme.css is missing. Run `npm run build:tokens` to generate it.',
    );
  } else if (normalizeLineEndings(themeCssRaw) !== expectedThemeCss) {
    errors.push(
      'apps/web-seo/src/generated/theme.css is out of sync with branding/tokens.json. Run `npm run build:tokens` to regenerate.',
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

  // 3a. Reject any `:root` custom property in apps/web-seo/src/styles.css outside runtime allowlist
  const ownedVars = new Set(getOwnedTokenCssVars());
  const cleanedStylesCss = stripTailwindThemeBlocks(stripCssComments(stylesCssRaw));
  const rootDecls = findRootDeclarations(cleanedStylesCss);
  const reportedRootLines = new Set();
  for (const { varName, line } of rootDecls) {
    if (!RUNTIME_ROOT_VAR_ALLOWLIST.has(varName)) {
      reportedRootLines.add(`${line}:${varName}`);
      errors.push(
        `apps/web-seo/src/styles.css:${line} declares parallel :root custom property "${varName}" outside the runtime allowlist. Define design tokens in branding/tokens.json instead.`,
      );
    }
  }

  // 3b. Verify apps/web-seo/src/styles.css does not re-declare any variable owned by branding/tokens.css
  const styleLines = cleanedStylesCss.split('\n');
  for (let i = 0; i < styleLines.length; i += 1) {
    const declMatches = styleLines[i].matchAll(/(--[a-z0-9-]+)\s*:/gi);
    for (const match of declMatches) {
      const varName = match[1];
      const key = `${i + 1}:${varName}`;
      if (ownedVars.has(varName) && !reportedRootLines.has(key)) {
        errors.push(
          `apps/web-seo/src/styles.css:${i + 1} re-declares token "${varName}" owned by branding/tokens.css`,
        );
      }
    }
  }

  // 4. Verify zero stale color literals in branding/ and apps/web-seo/src/
  const [brandingFiles, srcFiles] = await Promise.all([
    collectFiles(BRANDING_DIR),
    collectFiles(WEB_SRC_DIR),
  ]);
  const scannedFiles = [...brandingFiles, ...srcFiles];
  for (const filePath of scannedFiles) {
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

  // 5. Verify all backticked token paths in branding/DESIGN.md resolve in branding/tokens.json
  const designTokenRefs = findDesignDocTokenReferences(designMdRaw);
  for (const { tokenPath, line } of designTokenRefs) {
    if (!tokenPathExists(tokens, tokenPath)) {
      errors.push(
        `branding/DESIGN.md:${line} references token path "${tokenPath}" which does not exist in branding/tokens.json`,
      );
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
    `Token parity check PASSED (${ownedVars.size} tokens verified, ${designTokenRefs.length} DESIGN.md token paths validated, ${scannedFiles.length} files scanned across branding/ and apps/web-seo/src/).`,
  );
}

main().catch((err) => {
  console.error('Token parity check crashed:', err);
  process.exit(1);
});
