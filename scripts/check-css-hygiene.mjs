#!/usr/bin/env node
/**
 * Enforces design-token parity and CSS hygiene across `branding/tokens.css`
 * and `apps/web-seo/src/styles.css`.
 *
 * Checks:
 *  1. `branding/tokens.css` is up to date with `branding/tokens.json`.
 *  2. No unconditional `:root` rules in `apps/web-seo/src/styles.css` redeclare
 *     tokens imported from `branding/tokens.css` (preventing reduced-motion overrides
 *     and shadow/easing drift).
 *  3. Zero unused custom properties in `branding/tokens.css` and `apps/web-seo/src/styles.css`.
 *  4. Zero unreferenced `@keyframes` rules in `apps/web-seo/src/styles.css`.
 *  5. Zero unused CSS classes in `apps/web-seo/src/styles.css` (with explicit allowlist
 *     for dynamically constructed class names).
 *  6. Every Tailwind `transition-*` utility (excluding `transition-none`) in Angular
 *     component/page templates or class strings is paired with a `motion-reduce:` guard.
 *
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { generateTokensCss, ROOT_DIR, TOKENS_CSS_PATH, TOKENS_JSON_PATH } from './build-tokens.mjs';

const STYLES_CSS_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/styles.css');
const SRC_DIR = path.join(ROOT_DIR, 'apps/web-seo/src');

/**
 * Dynamically bound CSS classes that cannot be found as literal strings in templates.
 * - `.terraco-stairs-step--1` through `.terraco-stairs-step--4`:
 *   bound via `'terraco-stairs-step terraco-stairs-step--' + step.id`
 *   in `apps/web-seo/src/app/components/layout/terraco-logo.component.ts`.
 */
const DYNAMIC_CLASS_ALLOWLIST = [/^terraco-stairs-step--[1-4]$/];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

async function collectSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(fullPath)));
    } else if (/\.(ts|html|svg)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Lightweight brace-balanced CSS block parser.
 * Returns a list of rule/at-rule nodes with their parent at-rule context stack.
 */
function parseCssBlocks(css) {
  const cleaned = stripCssComments(css);
  const blocks = [];

  function walk(text, startIdx, context) {
    let i = startIdx;
    let preludeStart = i;

    while (i < text.length) {
      const ch = text[i];

      if (ch === ';') {
        preludeStart = i + 1;
        i += 1;
        continue;
      }

      if (ch === '{') {
        const prelude = text.slice(preludeStart, i).trim();
        // Find matching closing brace
        let depth = 1;
        let j = i + 1;
        while (j < text.length && depth > 0) {
          if (text[j] === '{') depth += 1;
          else if (text[j] === '}') depth -= 1;
          j += 1;
        }
        const body = text.slice(i + 1, j - 1);

        if (
          prelude.startsWith('@media') ||
          prelude.startsWith('@supports') ||
          prelude.startsWith('@layer')
        ) {
          walk(body, 0, [...context, prelude]);
        } else {
          blocks.push({ prelude, body, context });
        }

        i = j;
        preludeStart = i;
        continue;
      }

      i += 1;
    }
  }

  walk(cleaned, 0, []);
  return blocks;
}

function extractCustomProperties(body) {
  const vars = [];
  for (const match of body.matchAll(/(?:^|[;\s])(--[a-z0-9-]+)\s*:/gi)) {
    vars.push(match[1]);
  }
  return vars;
}

function isReducedMotionContext(context) {
  return context.some((atRule) => /prefers-reduced-motion\s*:\s*reduce/i.test(atRule));
}

function isRootSelector(prelude) {
  return prelude
    .split(',')
    .map((s) => s.trim())
    .some((s) => s === ':root');
}

function extractClassNamesFromSelector(prelude) {
  if (prelude.startsWith('@')) return [];
  // Remove attribute selectors like [class="foo.bar"] before scanning for class tokens
  const withoutAttrs = prelude.replace(/\[[^\]]*\]/g, '');
  const classes = [];
  for (const match of withoutAttrs.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
    classes.push(match[1]);
  }
  return classes;
}

// Match Tailwind `transition-*` utilities while excluding `transition-none` and
// standard CSS property names (e.g. `CSS.supports('transition-behavior', ...)`).
const TAILWIND_TRANSITION_RE =
  /(?<![a-zA-Z0-9_:-])transition-(?!(?:none|behavior|delay|duration|property|timing-function)(?![a-zA-Z0-9_-]))(?:[a-z]+|\[[^\]]+\])/;
const MOTION_REDUCE_TRANSITION_GUARD_RE =
  /(?<![a-zA-Z0-9_-])motion-reduce:(?:transition-none|duration-0)(?![a-zA-Z0-9_-])/;

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Finds Tailwind `transition-*` utilities in Angular templates and component class
 * strings that are missing a `motion-reduce:transition-none` (or `motion-reduce:duration-0`) guard.
 */
function findUnguardedTailwindTransitions(filePath, content) {
  const violations = [];
  const seenKeys = new Set();

  function checkCandidate(snippet, matchIndex) {
    const transitionMatch = TAILWIND_TRANSITION_RE.exec(snippet);
    if (!transitionMatch) return;
    if (MOTION_REDUCE_TRANSITION_GUARD_RE.test(snippet)) return;

    const line = lineNumberAt(content, matchIndex + transitionMatch.index);
    const key = `${line}:${transitionMatch[0]}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    violations.push({
      file: path.relative(ROOT_DIR, filePath),
      line,
      utility: transitionMatch[0],
    });
  }

  // 1. Static HTML/SVG class attributes (works for both .html files and inline TS templates)
  for (const match of content.matchAll(/(?<!\[)\b(?:class|svgClass|styleClass)\s*=\s*"([^"]*)"/g)) {
    const valueOffset = match[0].indexOf('"') + 1;
    checkCandidate(match[1], match.index + valueOffset);
  }

  // 2. Single-quoted string literals (bound [class] ternaries and TS class constants)
  for (const match of content.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
    checkCandidate(match[1], match.index + 1);
  }

  // 3. Non-HTML template literals in TS files (computed class strings)
  if (filePath.endsWith('.ts')) {
    for (const match of content.matchAll(/`([^`\\]*(?:\\.[^`\\]*)*)`/g)) {
      const body = match[1];
      // Skip Angular inline HTML templates (their individual class attributes were checked above)
      if (body.includes('<') && /\b(?:class|svgClass|styleClass)\s*=/.test(body)) {
        continue;
      }
      checkCandidate(body, match.index + 1);
    }
  }

  return violations;
}

async function main() {
  const [tokensJsonRaw, tokensCssRaw, stylesCssRaw, srcFiles] = await Promise.all([
    readFile(TOKENS_JSON_PATH, 'utf8'),
    readFile(TOKENS_CSS_PATH, 'utf8'),
    readFile(STYLES_CSS_PATH, 'utf8'),
    collectSourceFiles(SRC_DIR),
  ]);

  const srcContents = await Promise.all(srcFiles.map((file) => readFile(file, 'utf8')));
  const allSrcText = srcContents.join('\n');

  const errors = [];

  // 1. Token parity check
  const tokensJson = JSON.parse(tokensJsonRaw);
  const expectedTokensCss = generateTokensCss(tokensJson);
  if (tokensCssRaw !== expectedTokensCss) {
    errors.push(
      'Token parity mismatch: branding/tokens.css does not match branding/tokens.json. Run `npm run build:tokens`.',
    );
  }

  const tokenBlocks = parseCssBlocks(tokensCssRaw);
  const styleBlocks = parseCssBlocks(stylesCssRaw);

  const tokenRootVars = new Set();
  const tokenReducedMotionVars = new Set();

  for (const block of tokenBlocks) {
    if (!isRootSelector(block.prelude)) continue;
    const vars = extractCustomProperties(block.body);
    if (isReducedMotionContext(block.context)) {
      for (const v of vars) tokenReducedMotionVars.add(v);
    } else {
      for (const v of vars) tokenRootVars.add(v);
    }
  }

  // 2. Block duplicate / reduced-motion-shadowing :root declarations in styles.css
  const styleDeclaredVars = new Set();
  for (const block of styleBlocks) {
    if (block.prelude.startsWith('@theme')) continue;
    const vars = extractCustomProperties(block.body);
    const isRoot = isRootSelector(block.prelude);
    const inReducedMotion = isReducedMotionContext(block.context);

    for (const v of vars) {
      styleDeclaredVars.add(v);
      if (isRoot && !inReducedMotion && tokenReducedMotionVars.has(v)) {
        errors.push(
          `Reduced-motion override blocked: apps/web-seo/src/styles.css unconditionally redeclares ${v} in :root, which shadows branding/tokens.css @media (prefers-reduced-motion: reduce).`,
        );
      } else if (isRoot && !inReducedMotion && tokenRootVars.has(v)) {
        errors.push(
          `Duplicate token override: apps/web-seo/src/styles.css redeclares ${v} in :root (already defined in branding/tokens.css).`,
        );
      }
    }
  }

  // 3. Unused custom properties in branding/tokens.css and apps/web-seo/src/styles.css
  const combinedCss = `${tokensCssRaw}\n${stylesCssRaw}`;
  for (const v of tokenRootVars) {
    const varRef = new RegExp(`var\\(${escapeRegExp(v)}(?![a-z0-9-])`);
    if (!varRef.test(combinedCss) && !varRef.test(allSrcText)) {
      errors.push(`Unused custom property in branding/tokens.css: ${v}`);
    }
  }
  for (const v of styleDeclaredVars) {
    const varRef = new RegExp(`var\\(${escapeRegExp(v)}(?![a-z0-9-])`);
    if (!varRef.test(stylesCssRaw) && !varRef.test(allSrcText)) {
      errors.push(`Unused custom property in apps/web-seo/src/styles.css: ${v}`);
    }
  }

  // 4. Unreferenced @keyframes in apps/web-seo/src/styles.css
  const cleanStyles = stripCssComments(stylesCssRaw);
  const keyframes = [...cleanStyles.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  for (const kf of keyframes) {
    const withoutDecl = cleanStyles.replace(
      new RegExp(`@keyframes\\s+${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`, 'g'),
      '',
    );
    const refRe = new RegExp(`(?<![a-zA-Z0-9_-])${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`);
    if (!refRe.test(withoutDecl) && !refRe.test(allSrcText)) {
      errors.push(`Unreferenced @keyframes in apps/web-seo/src/styles.css: ${kf}`);
    }
  }

  // 5. Unused CSS classes in apps/web-seo/src/styles.css
  const declaredClasses = new Set();
  for (const block of styleBlocks) {
    for (const cls of extractClassNamesFromSelector(block.prelude)) {
      declaredClasses.add(cls);
    }
  }
  for (const cls of [...declaredClasses].sort()) {
    if (DYNAMIC_CLASS_ALLOWLIST.some((pattern) => pattern.test(cls))) {
      continue;
    }
    const refRe = new RegExp(`(?<![a-zA-Z0-9_-])${escapeRegExp(cls)}(?![a-zA-Z0-9_-])`);
    if (!refRe.test(allSrcText)) {
      errors.push(`Unused CSS class in apps/web-seo/src/styles.css: .${cls}`);
    }
  }

  // 6. Unguarded Tailwind transition-* utilities in Angular templates and component class strings
  let checkedTemplateFiles = 0;
  for (let i = 0; i < srcFiles.length; i += 1) {
    const filePath = srcFiles[i];
    if (filePath.endsWith('.spec.ts') || filePath.endsWith('.svg')) {
      continue;
    }
    checkedTemplateFiles += 1;
    const violations = findUnguardedTailwindTransitions(filePath, srcContents[i]);
    for (const v of violations) {
      errors.push(
        `Unguarded Tailwind transition in ${v.file}:${v.line}: \`${v.utility}\` must be paired with \`motion-reduce:transition-none\`.`,
      );
    }
  }

  if (errors.length > 0) {
    console.error(`\nCSS hygiene check FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `CSS hygiene check PASSED (${tokenRootVars.size} brand tokens, ${styleDeclaredVars.size} app vars, ${keyframes.length} keyframes, ${declaredClasses.size} classes, ${checkedTemplateFiles} component files verified).`,
  );
}

main().catch((err) => {
  console.error('CSS hygiene check crashed:', err);
  process.exit(1);
});
