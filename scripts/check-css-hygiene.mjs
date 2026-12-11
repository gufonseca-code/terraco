#!/usr/bin/env node
/**
 * Enforces design-token parity and CSS hygiene across `branding/tokens.css`,
 * `apps/web-seo/src/generated/theme.css`, `apps/web-seo/src/styles.css`, and
 * inline component styles (`@Component({ styles })` and `*.styles.ts`).
 *
 * Checks:
 *  1. `branding/tokens.css` and `apps/web-seo/src/generated/theme.css` match `branding/tokens.json`.
 *  2. No unconditional `:root` rules in `apps/web-seo/src/styles.css` redeclare
 *     tokens imported from `branding/tokens.css` (preventing reduced-motion overrides
 *     and shadow/easing drift).
 *  3. `@theme` blocks never diverge from `:root` font or motion tokens, and every
 *     `@theme inline` utility mapping is actively used in `apps/web-seo/src/`.
 *  4. Zero unused custom properties in `branding/tokens.css` (excluding `@theme`
 *     self-references; honoring `RESERVED_TOKEN_ALLOWLIST`) and `apps/web-seo/src/styles.css`.
 *  5. Zero unreferenced `@keyframes` rules in `apps/web-seo/src/styles.css` and
 *     inline component styles.
 *  6. Zero unused CSS classes or raw styling regressions (hardcoded non-zero
 *     `border-radius` lengths or raw hex/rgb colors) in `apps/web-seo/src/styles.css`
 *     and inline component styles.
 *  7. Every Tailwind `transition-*` utility (excluding `transition-none`) in Angular
 *     component/page templates or class strings is paired with a `motion-reduce:` guard.
 *  7. Zero hardcoded non-fallback transition/animation durations in `styles.css`
 *     and component styles (with explicit allowlists for `@keyframes terraco-letter-jump`
 *     and `.terraco-skeleton::after` shimmer loop).
 *  8. Zero `--ease-enter` references and zero `ease-out` / `--ease-ui` / raw `cubic-bezier(...)`
 *     curves on spatial `transform` rules.
 *  9. All reduced-motion duration tokens and reduced-motion rules resolve to `0ms`.
 * 10. Zero micro-labels pairing `uppercase` with `tracking-wide`, `tracking-wider`, or `tracking-widest`.
 * 11. Zero light chrome surfaces (`bg-canvas`, `bg-surface`, `bg-elevated`, `bg-surface-container-*`)
 *     pairing `backdrop-blur-*` (preserving dark `bg-ink/*` overlays and `dialog::backdrop`).
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { walkFiles } from './lib/node-utils.mjs';
import {
  RESERVED_TOKEN_ALLOWLIST,
  ROOT_DIR,
  THEME_CSS_PATH,
  TOKENS_CSS_PATH,
  TOKENS_JSON_PATH,
  generateThemeCss,
  generateTokensCss,
} from './build-tokens.mjs';

const STYLES_CSS_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/styles.css');
const SRC_DIR = path.join(ROOT_DIR, 'apps/web-seo/src');

/**
 * Dynamically bound CSS classes that cannot be found as literal strings in templates.
 * - `.terraco-stairs-step--1` through `.terraco-stairs-step--4`:
 *   bound via `'terraco-stairs-step terraco-stairs-step--' + step.id`
 *   in `apps/web-seo/src/app/components/layout/terraco-logo.component.ts`.
 */
const DYNAMIC_CLASS_ALLOWLIST = [/^terraco-stairs-step--[1-4]$/];

const DIVERGENCE_GUARDED_PREFIXES = ['--font-', '--ease-', '--duration-', '--scale-'];

/**
 * Explicit motion hygiene allowlists:
 * - `@keyframes terraco-letter-jump`: custom multi-stop keyframe bounce timing.
 * - `.terraco-skeleton::after` (`terraco-skeleton-shimmer`): infinite skeleton shimmer loop duration.
 */
const KEYFRAME_TIMING_ALLOWLIST = new Set(['terraco-letter-jump']);
const LOOP_DURATION_ALLOWLIST = [
  { selector: '.terraco-skeleton::after', keyframe: 'terraco-skeleton-shimmer' },
];

const MOTION_DURATION_PROPS = new Set([
  'transition',
  'transition-duration',
  'transition-delay',
  'animation',
  'animation-duration',
  'animation-delay',
]);

const TIME_LITERAL_RE = /\b(?:\d+(?:\.\d+)?|\.\d+)(?:ms|s)\b/gi;

function isZeroTimeLiteral(token) {
  return parseFloat(token) === 0;
}

function stripVarFallbacks(value) {
  let result = '';
  let i = 0;
  while (i < value.length) {
    if (value.slice(i, i + 4).toLowerCase() === 'var(') {
      let depth = 1;
      let j = i + 4;
      let commaIdx = -1;
      while (j < value.length && depth > 0) {
        if (value[j] === '(') depth += 1;
        else if (value[j] === ')') depth -= 1;
        else if (value[j] === ',' && depth === 1 && commaIdx === -1) commaIdx = j;
        j += 1;
      }
      if (commaIdx !== -1) {
        result += `${value.slice(i, commaIdx).trim()})`;
      } else {
        result += value.slice(i, j);
      }
      i = j;
    } else {
      result += value[i];
      i += 1;
    }
  }
  return result;
}

function splitTopLevelCommas(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = value.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function extractCssDeclarations(body) {
  const decls = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= body.length; i += 1) {
    const ch = body[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if ((ch === ';' || i === body.length) && depth === 0) {
      const segment = body.slice(start, i).trim();
      if (segment) {
        const colonIdx = segment.indexOf(':');
        if (colonIdx > 0) {
          const prop = segment.slice(0, colonIdx).trim().toLowerCase();
          const value = segment.slice(colonIdx + 1).trim();
          decls.push({ prop, value });
        }
      }
      start = i + 1;
    }
  }
  return decls;
}

function extractComponentCssSnippets(filePath, content) {
  const snippets = [];
  if (filePath.endsWith('.styles.ts')) {
    for (const match of content.matchAll(/export\s+const\s+\w+\s*=\s*`([\s\S]*?)`/g)) {
      snippets.push(match[1]);
    }
  } else if (filePath.endsWith('.ts') && !filePath.endsWith('.spec.ts')) {
    for (const match of content.matchAll(/\bstyles\s*:\s*`([\s\S]*?)`/g)) {
      snippets.push(match[1]);
    }
    for (const match of content.matchAll(/\bstyles\s*:\s*\[([\s\S]*?)\]/g)) {
      for (const tpl of match[1].matchAll(/`([\s\S]*?)`/g)) {
        snippets.push(tpl[1]);
      }
    }
  }
  return snippets;
}

function isAllowlistedKeyframeBlock(prelude) {
  const match = prelude.match(/^@keyframes\s+([a-zA-Z0-9_-]+)/i);
  return Boolean(match && KEYFRAME_TIMING_ALLOWLIST.has(match[1]));
}

function isAllowlistedLoopDuration(prelude, prop, value) {
  if (prop !== 'animation' && prop !== 'animation-duration') return false;
  return LOOP_DURATION_ALLOWLIST.some(
    (entry) => prelude.includes(entry.selector) && value.includes(entry.keyframe),
  );
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripThemeBlocks(css) {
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
      if (css[cursor] === '{') depth += 1;
      else if (css[cursor] === '}') depth -= 1;
      cursor += 1;
    }

    index = cursor;
  }

  return result.join('');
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

function extractDeclarations(body) {
  const decls = [];
  for (const part of body.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    if (prop) {
      decls.push({ prop, value });
    }
  }
  return decls;
}

function extractCustomProperties(body) {
  return extractDeclarations(body)
    .filter((d) => d.prop.startsWith('--'))
    .map((d) => d.prop);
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

/**
 * Builds a regex that matches Tailwind v4 utility classes generated for a
 * `@theme inline` custom property key.
 */
function buildThemeUtilityRegex(themeVar) {
  if (themeVar.startsWith('--color-')) {
    const name = escapeRegExp(themeVar.slice('--color-'.length));
    return new RegExp(
      `(?<![a-zA-Z0-9_-])(?:bg|text|border(?:-[trblxyse])?|divide|ring(?:-offset)?|outline|fill|stroke|from|via|to|decoration|accent|caret|placeholder|shadow)-${name}(?![a-zA-Z0-9_-])`,
    );
  }
  if (themeVar.startsWith('--font-')) {
    const name = escapeRegExp(themeVar.slice('--font-'.length));
    return new RegExp(`(?<![a-zA-Z0-9_-])font-${name}(?![a-zA-Z0-9_-])`);
  }
  if (themeVar.startsWith('--text-')) {
    const name = escapeRegExp(themeVar.slice('--text-'.length));
    return new RegExp(`(?<![a-zA-Z0-9_-])text-${name}(?![a-zA-Z0-9_-])`);
  }
  if (themeVar.startsWith('--leading-')) {
    const name = escapeRegExp(themeVar.slice('--leading-'.length));
    return new RegExp(`(?<![a-zA-Z0-9_-])leading-${name}(?![a-zA-Z0-9_-])`);
  }
  if (themeVar.startsWith('--tracking-')) {
    const name = escapeRegExp(themeVar.slice('--tracking-'.length));
    return new RegExp(`(?<![a-zA-Z0-9_-])tracking-${name}(?![a-zA-Z0-9_-])`);
  }
  if (themeVar.startsWith('--radius-')) {
    const name = escapeRegExp(themeVar.slice('--radius-'.length));
    return new RegExp(
      `(?<![a-zA-Z0-9_-])rounded(?:-(?:t|r|b|l|tl|tr|bl|br|s|e|ss|se|es|ee))?-${name}(?![a-zA-Z0-9_-])`,
    );
  }
  if (themeVar.startsWith('--shadow-')) {
    const name = escapeRegExp(themeVar.slice('--shadow-'.length));
    return new RegExp(`(?<![a-zA-Z0-9_-])shadow-${name}(?![a-zA-Z0-9_-])`);
  }
  return null;
}

/**
 * Extracts inline CSS template literals from:
 *   1. `*.styles.ts` files (`export const ... = \`...\`;`)
 *   2. Angular `@Component({ ... styles: \`...\` })` or `styles: [\`...\`]`
 */
function extractInlineStyleBlocks(filePath, content) {
  const results = [];
  const relPath = path.relative(ROOT_DIR, filePath);

  if (filePath.endsWith('.styles.ts')) {
    for (const match of content.matchAll(/export\s+const\s+[A-Z0-9_]+\s*=\s*`([\s\S]*?)`;/g)) {
      results.push({
        relPath,
        css: match[1],
        start: match.index,
        end: match.index + match[0].length,
      });
    }
    return results;
  }

  // Component inline string: styles: `...`
  for (const match of content.matchAll(/\bstyles\s*:\s*`([\s\S]*?)`/g)) {
    results.push({
      relPath,
      css: match[1],
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  // Component inline array: styles: [`...`, `...`]
  for (const arrayMatch of content.matchAll(/\bstyles\s*:\s*\[([\s\S]*?)\]/g)) {
    const arrayBody = arrayMatch[1];
    const arrayOffset = arrayMatch.index + arrayMatch[0].indexOf('[') + 1;
    for (const tplMatch of arrayBody.matchAll(/`([\s\S]*?)`/g)) {
      results.push({
        relPath,
        css: tplMatch[1],
        start: arrayOffset + tplMatch.index,
        end: arrayOffset + tplMatch.index + tplMatch[0].length,
      });
    }
  }

  return results;
}

function checkRawStylingRegressions(relPath, blocks, errors) {
  for (const block of blocks) {
    if (block.prelude.startsWith('@keyframes')) continue;
    for (const { prop, value } of extractDeclarations(block.body)) {
      // Check hardcoded non-zero border-radius lengths (must use var(--radius-*))
      if (/^border(?:-(?:top|bottom)-(?:left|right))?-radius$/i.test(prop)) {
        const isZeroOrKeyword = /^(?:0(?:px|rem|em|%)?|none|inherit|initial|unset)$/i.test(value);
        if (!isZeroOrKeyword && !value.includes('var(--') && /\d/.test(value)) {
          errors.push(
            `Raw border-radius regression in ${relPath} (${block.prelude}): "${prop}: ${value}" — use a radius token (e.g. var(--radius-sm)).`,
          );
        }
      }

      // Check raw hex or rgb/rgba colors (must use var(--terraco-*) / color-mix)
      if (!prop.startsWith('--')) {
        if (/#[0-9a-f]{3,8}\b/i.test(value) || /\brgba?\s*\(/i.test(value)) {
          errors.push(
            `Raw color regression in ${relPath} (${block.prelude}): "${prop}: ${value}" — use a design token variable instead.`,
          );
        }
      }
    }
  }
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

// Match Tailwind `transition-*` utilities while excluding `transition-none` and
// standard CSS property names (e.g. `CSS.supports('transition-behavior', ...)`).
const TAILWIND_TRANSITION_RE =
  /(?<![a-zA-Z0-9_:-])transition-(?!(?:none|behavior|delay|duration|property|timing-function)(?![a-zA-Z0-9_-]))(?:[a-z]+|\[[^\]]+\])/;
const MOTION_REDUCE_TRANSITION_GUARD_RE =
  /(?<![a-zA-Z0-9_-])motion-reduce:(?:transition-none|duration-0)(?![a-zA-Z0-9_-])/;

// Match all-caps wide-tracked micro-labels that conflict with Terraço's calm sentence-case editorial voice.
const UPPERCASE_UTILITY_RE = /(?<![a-zA-Z0-9_-])uppercase(?![a-zA-Z0-9_-])/;
const WIDE_TRACKING_UTILITY_RE =
  /(?<![a-zA-Z0-9_-])tracking-(?:wide|wider|widest)(?![a-zA-Z0-9_-])/;

// Match `backdrop-blur*` (excluding `backdrop-blur-none`) paired with light paper/white chrome surfaces.
const BACKDROP_BLUR_UTILITY_RE =
  /(?<![a-zA-Z0-9_-])backdrop-blur(?!-none(?![a-zA-Z0-9_-]))(?:-(?:[a-z0-9]+|\[[^\]]+\]))?(?![a-zA-Z0-9_-])/;
const LIGHT_SURFACE_BG_RE =
  /(?<![a-zA-Z0-9_-])bg-(?:canvas|surface|elevated|surface-container-[a-z0-9-]+)(?:\/(?:\d+|\[[^\]]+\]))?(?![a-zA-Z0-9_-])/;

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function forEachClassCandidate(filePath, content, callback) {
  // 1. Static HTML/SVG class attributes (works for both .html files and inline TS templates)
  for (const match of content.matchAll(/(?<!\[)\b(?:class|svgClass|styleClass)\s*=\s*"([^"]*)"/g)) {
    const valueOffset = match[0].indexOf('"') + 1;
    callback(match[1], match.index + valueOffset);
  }

  // 2. Single-quoted string literals (bound [class] ternaries, host bindings, and TS class constants)
  for (const match of content.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
    callback(match[1], match.index + 1);
  }

  // 3. Non-HTML template literals in TS files (computed class strings)
  if (filePath.endsWith('.ts')) {
    for (const match of content.matchAll(/`([^`\\]*(?:\\.[^`\\]*)*)`/g)) {
      const body = match[1];
      // Skip Angular inline HTML templates (their individual class attributes were checked above)
      if (body.includes('<') && /\b(?:class|svgClass|styleClass)\s*=/.test(body)) {
        continue;
      }
      callback(body, match.index + 1);
    }
  }
}

/**
 * Finds Tailwind `transition-*` utilities in Angular templates and component class
 * strings that are missing a `motion-reduce:transition-none` (or `motion-reduce:duration-0`) guard.
 */
export function findUnguardedTailwindTransitions(filePath, content) {
  const violations = [];
  const seenKeys = new Set();

  forEachClassCandidate(filePath, content, (snippet, matchIndex) => {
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
  });

  return violations;
}

/**
 * Finds class strings pairing `uppercase` with wide tracking (`tracking-wide`,
 * `tracking-wider`, or `tracking-widest`), which breaks Terraço's sentence-case editorial voice.
 */
export function findWideTrackedUppercaseLabels(filePath, content) {
  const violations = [];
  const seenKeys = new Set();

  forEachClassCandidate(filePath, content, (snippet, matchIndex) => {
    const uppercaseMatch = UPPERCASE_UTILITY_RE.exec(snippet);
    if (!uppercaseMatch) return;
    const trackingMatch = WIDE_TRACKING_UTILITY_RE.exec(snippet);
    if (!trackingMatch) return;

    const line = lineNumberAt(
      content,
      matchIndex + Math.min(uppercaseMatch.index, trackingMatch.index),
    );
    const key = `${line}:${trackingMatch[0]}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    violations.push({
      file: path.relative(ROOT_DIR, filePath),
      line,
      tracking: trackingMatch[0],
    });
  });

  return violations;
}

/**
 * Finds light paper/white chrome surfaces (`bg-canvas`, `bg-surface`, `bg-elevated`,
 * `bg-surface-container-*`) paired with `backdrop-blur-*`. Dark overlays (`bg-ink/*`)
 * over photography or map tiles remain allowed.
 */
export function findLightSurfaceBackdropBlurs(filePath, content) {
  const violations = [];
  const seenKeys = new Set();

  forEachClassCandidate(filePath, content, (snippet, matchIndex) => {
    const blurMatch = BACKDROP_BLUR_UTILITY_RE.exec(snippet);
    if (!blurMatch) return;
    const surfaceMatch = LIGHT_SURFACE_BG_RE.exec(snippet);
    if (!surfaceMatch) return;

    const line = lineNumberAt(content, matchIndex + Math.min(blurMatch.index, surfaceMatch.index));
    const key = `${line}:${surfaceMatch[0]}:${blurMatch[0]}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    violations.push({
      file: path.relative(ROOT_DIR, filePath),
      line,
      surface: surfaceMatch[0],
      blur: blurMatch[0],
    });
  });

  return violations;
}

async function main() {
  const [tokensJsonRaw, tokensCssRaw, themeCssRaw, stylesCssRaw, srcFiles] = await Promise.all([
    readFile(TOKENS_JSON_PATH, 'utf8'),
    readFile(TOKENS_CSS_PATH, 'utf8'),
    readOptionalFile(THEME_CSS_PATH),
    readFile(STYLES_CSS_PATH, 'utf8'),
    walkFiles(SRC_DIR, { filter: (filePath) => /\.(ts|html|svg)$/.test(filePath) }),
  ]);

  const nonSpecSrcFiles = srcFiles.filter((file) => !file.endsWith('.spec.ts'));
  const srcFileEntries = await Promise.all(
    nonSpecSrcFiles.map(async (file) => ({
      filePath: file,
      content: await readFile(file, 'utf8'),
    })),
  );

  // Extract inline component styles and build search text excluding style bodies
  const inlineStyles = [];
  const srcWithoutInlineStyles = [];
  for (const entry of srcFileEntries) {
    const blocks = extractInlineStyleBlocks(entry.filePath, entry.content);
    if (blocks.length === 0) {
      srcWithoutInlineStyles.push(entry.content);
      continue;
    }
    inlineStyles.push(...blocks);
    // Replace extracted inline style spans with spaces so class selectors in inline
    // styles cannot satisfy their own usage check.
    let stripped = entry.content;
    for (const block of [...blocks].sort((a, b) => b.start - a.start)) {
      stripped = stripped.slice(0, block.start) + ' ' + stripped.slice(block.end);
    }
    srcWithoutInlineStyles.push(stripped);
  }

  const allSrcText = srcWithoutInlineStyles.join('\n');
  const allInlineCss = inlineStyles.map((item) => item.css).join('\n');

  const errors = [];

  // 1. Token parity check (both branding/tokens.css and apps/web-seo/src/generated/theme.css)
  const tokensJson = JSON.parse(tokensJsonRaw);
  const expectedTokensCss = normalizeLineEndings(generateTokensCss(tokensJson));
  if (normalizeLineEndings(tokensCssRaw) !== expectedTokensCss) {
    errors.push(
      'Token parity mismatch: branding/tokens.css does not match branding/tokens.json. Run `npm run build:tokens`.',
    );
  }
  const expectedThemeCss = normalizeLineEndings(generateThemeCss(tokensJson));
  if (themeCssRaw === null) {
    errors.push(
      'Missing generated theme bridge: apps/web-seo/src/generated/theme.css. Run `npm run build:tokens`.',
    );
  } else if (normalizeLineEndings(themeCssRaw) !== expectedThemeCss) {
    errors.push(
      'Theme bridge parity mismatch: apps/web-seo/src/generated/theme.css does not match branding/tokens.json. Run `npm run build:tokens`.',
    );
  }

  const tokenBlocks = parseCssBlocks(tokensCssRaw);
  const themeBlocks = themeCssRaw ? parseCssBlocks(themeCssRaw) : [];
  const styleBlocks = parseCssBlocks(stylesCssRaw);

  const tokenRootVars = new Set();
  const tokenReducedMotionVars = new Set();
  const tokenReducedMotionValues = new Map();

  for (const block of tokenBlocks) {
    if (!isRootSelector(block.prelude)) continue;
    const vars = extractCustomProperties(block.body);
    if (isReducedMotionContext(block.context)) {
      for (const v of vars) tokenReducedMotionVars.add(v);
      for (const decl of extractCssDeclarations(block.body)) {
        if (decl.prop.startsWith('--')) {
          tokenReducedMotionValues.set(decl.prop, decl.value);
        }
      }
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

  // 3. Inspect `@theme` blocks in generated/theme.css and styles.css:
  //    - Block divergent font/motion overrides
  //    - Block unused `@theme inline` utility mappings
  //    - Collect active underlying `:root` token targets
  const activeThemeTargetVars = new Set();
  let checkedThemeMappings = 0;

  const allThemeSources = [
    ...themeBlocks.map((block) => ({ source: 'apps/web-seo/src/generated/theme.css', block })),
    ...styleBlocks
      .filter((block) => block.prelude.startsWith('@theme'))
      .map((block) => ({ source: 'apps/web-seo/src/styles.css', block })),
  ];

  for (const { source, block } of allThemeSources) {
    if (!block.prelude.startsWith('@theme')) continue;
    for (const { prop, value } of extractDeclarations(block.body)) {
      if (!prop.startsWith('--')) continue;
      checkedThemeMappings += 1;

      // Guard font & motion tokens against diverging from :root
      const isGuarded = DIVERGENCE_GUARDED_PREFIXES.some((prefix) => prop.startsWith(prefix));
      if (isGuarded && tokenRootVars.has(prop)) {
        const expectedSelfRef = `var(${prop})`;
        if (value !== expectedSelfRef) {
          errors.push(
            `Divergent @theme mapping in ${source}: "${prop}: ${value}" diverges from :root token ${prop} (expected "${expectedSelfRef}").`,
          );
        }
      }

      // Check whether this @theme inline utility is actually used in templates/TS
      const utilityRe = buildThemeUtilityRegex(prop);
      if (utilityRe) {
        if (!utilityRe.test(allSrcText)) {
          errors.push(`Unused @theme inline utility in ${source}: ${prop}`);
        } else {
          for (const varMatch of value.matchAll(/var\((--[a-z0-9-]+)\b/gi)) {
            activeThemeTargetVars.add(varMatch[1]);
          }
        }
      }
    }
  }

  // 4. Unused custom properties in branding/tokens.css and apps/web-seo/src/styles.css
  //    (strictly excluding `@theme` blocks from var(--...) usage scans)
  const stylesWithoutTheme = stripThemeBlocks(stripCssComments(stylesCssRaw));
  const nonThemeCss = `${stripCssComments(tokensCssRaw)}\n${stylesWithoutTheme}\n${stripCssComments(allInlineCss)}`;

  for (const v of tokenRootVars) {
    if (RESERVED_TOKEN_ALLOWLIST.has(v) || activeThemeTargetVars.has(v)) {
      continue;
    }
    const varRef = new RegExp(`var\\(${escapeRegExp(v)}(?![a-z0-9-])`);
    if (!varRef.test(nonThemeCss) && !varRef.test(allSrcText)) {
      errors.push(`Unused custom property in branding/tokens.css: ${v}`);
    }
  }

  for (const v of styleDeclaredVars) {
    const varRef = new RegExp(`var\\(${escapeRegExp(v)}(?![a-z0-9-])`);
    if (
      !varRef.test(stylesWithoutTheme) &&
      !varRef.test(allInlineCss) &&
      !varRef.test(allSrcText)
    ) {
      errors.push(`Unused custom property in apps/web-seo/src/styles.css: ${v}`);
    }
  }

  // 5. Unreferenced @keyframes in apps/web-seo/src/styles.css
  const cleanStyles = stripCssComments(stylesCssRaw);
  const keyframes = [...cleanStyles.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  for (const kf of keyframes) {
    const withoutDecl = cleanStyles.replace(
      new RegExp(`@keyframes\\s+${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`, 'g'),
      '',
    );
    const refRe = new RegExp(`(?<![a-zA-Z0-9_-])${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`);
    if (!refRe.test(withoutDecl) && !refRe.test(allInlineCss) && !refRe.test(allSrcText)) {
      errors.push(`Unreferenced @keyframes in apps/web-seo/src/styles.css: ${kf}`);
    }
  }

  // 6. Unused CSS classes in apps/web-seo/src/styles.css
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

  // 7. Inline component styles hygiene (`@Component({ styles })` & `*.styles.ts`)
  let inlineClassCount = 0;
  for (const item of inlineStyles) {
    const blocks = parseCssBlocks(item.css);
    const inlineClasses = new Set();

    for (const block of blocks) {
      if (isRootSelector(block.prelude)) {
        for (const v of extractCustomProperties(block.body)) {
          if (tokenRootVars.has(v)) {
            errors.push(
              `Duplicate token override in ${item.relPath}: inline styles redeclare ${v} in :root.`,
            );
          }
        }
      }
      for (const cls of extractClassNamesFromSelector(block.prelude)) {
        inlineClasses.add(cls);
      }
    }

    inlineClassCount += inlineClasses.size;
    for (const cls of [...inlineClasses].sort()) {
      if (DYNAMIC_CLASS_ALLOWLIST.some((pattern) => pattern.test(cls))) {
        continue;
      }
      const refRe = new RegExp(`(?<![a-zA-Z0-9_-])${escapeRegExp(cls)}(?![a-zA-Z0-9_-])`);
      if (!refRe.test(allSrcText)) {
        errors.push(`Unused CSS class in inline component style (${item.relPath}): .${cls}`);
      }
    }

    const cleanInline = stripCssComments(item.css);
    const inlineKeyframes = [...cleanInline.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map(
      (m) => m[1],
    );
    for (const kf of inlineKeyframes) {
      const withoutDecl = cleanInline.replace(
        new RegExp(`@keyframes\\s+${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`, 'g'),
        '',
      );
      const refRe = new RegExp(`(?<![a-zA-Z0-9_-])${escapeRegExp(kf)}(?![a-zA-Z0-9_-])`);
      if (!refRe.test(withoutDecl) && !refRe.test(allSrcText)) {
        errors.push(`Unreferenced @keyframes in inline component style (${item.relPath}): ${kf}`);
      }
    }

    checkRawStylingRegressions(item.relPath, blocks, errors);
  }

  // 8. Template & class-string hygiene checks (unguarded transitions, wide-tracked uppercase, light-surface blur)
  let checkedTemplateFiles = 0;
  for (const { filePath, content } of srcFileEntries) {
    if (filePath.endsWith('.svg')) {
      continue;
    }
    checkedTemplateFiles += 1;
    const transitionViolations = findUnguardedTailwindTransitions(filePath, content);
    for (const v of transitionViolations) {
      errors.push(
        `Unguarded Tailwind transition in ${v.file}:${v.line}: \`${v.utility}\` must be paired with \`motion-reduce:transition-none\`.`,
      );
    }

    const uppercaseViolations = findWideTrackedUppercaseLabels(filePath, content);
    for (const v of uppercaseViolations) {
      errors.push(
        `Wide-tracked uppercase label in ${v.file}:${v.line}: avoid pairing \`uppercase\` with \`${v.tracking}\` — use calm sentence-case typography per branding/DESIGN.md.`,
      );
    }

    const lightBlurViolations = findLightSurfaceBackdropBlurs(filePath, content);
    for (const v of lightBlurViolations) {
      errors.push(
        `Blurred light chrome surface in ${v.file}:${v.line}: avoid pairing \`${v.blur}\` with \`${v.surface}\` — use a solid opaque paper surface with hairline border per branding/DESIGN.md.`,
      );
    }
  }

  // 7, 8 & 9. Motion duration, spatial easing, and reduced-motion hygiene checks
  for (const v of tokenRootVars) {
    if (!v.startsWith('--duration-')) continue;
    const reducedVal = tokenReducedMotionValues.get(v);
    if (reducedVal !== '0ms') {
      errors.push(
        `Reduced-motion token mismatch: ${v} in branding/tokens.css must resolve to 0ms under prefers-reduced-motion: reduce (found "${reducedVal ?? 'missing'}").`,
      );
    }
  }

  const cssSourcesToAudit = [{ relPath: 'apps/web-seo/src/styles.css', blocks: styleBlocks }];

  for (const { filePath, content } of srcFileEntries) {
    const relPath = path.relative(ROOT_DIR, filePath);

    if (/--ease-enter\b/.test(content)) {
      errors.push(
        `Disallowed --ease-enter reference in ${relPath}. Use canonical M3 spring tokens.`,
      );
    }
    if (
      /\btransition-transform\b[^"'`\n]*\bease-out\b|\bease-out\b[^"'`\n]*\btransition-transform\b/.test(
        content,
      )
    ) {
      errors.push(
        `Disallowed ease-out on spatial transition-transform in ${relPath}. Use .terraco-media-zoom or canonical M3 spring easing.`,
      );
    }

    const snippets = extractComponentCssSnippets(filePath, content);
    for (const snippet of snippets) {
      cssSourcesToAudit.push({ relPath, blocks: parseCssBlocks(snippet) });
    }
  }

  for (const { relPath, blocks } of cssSourcesToAudit) {
    for (const block of blocks) {
      if (block.prelude.startsWith('@theme') || isAllowlistedKeyframeBlock(block.prelude)) {
        continue;
      }

      const inReducedMotion = isReducedMotionContext(block.context);
      const decls = extractCssDeclarations(block.body);

      for (const { prop, value } of decls) {
        if (/--ease-enter\b/.test(value) || prop === '--ease-enter') {
          errors.push(
            `Disallowed --ease-enter in ${relPath} (${block.prelude}): ${prop}: ${value}`,
          );
        }

        const withoutFallbacks = stripVarFallbacks(value);

        // Check 7: Reject hardcoded non-fallback transition/animation durations
        if (
          MOTION_DURATION_PROPS.has(prop) &&
          !isAllowlistedLoopDuration(block.prelude, prop, value)
        ) {
          const timeMatches = [...withoutFallbacks.matchAll(TIME_LITERAL_RE)].map((m) => m[0]);
          for (const literal of timeMatches) {
            if (!isZeroTimeLiteral(literal)) {
              errors.push(
                `Hardcoded motion duration in ${relPath} (${block.prelude}): ${prop} uses "${literal}". Use a canonical --duration-* token.`,
              );
            }
          }
        }

        // Check 8: Reject ease-out, --ease-ui, or raw cubic-bezier on spatial transform transitions
        if (prop === 'transition') {
          for (const item of splitTopLevelCommas(withoutFallbacks)) {
            if (!/^(?:transform|all)\b/i.test(item)) continue;
            if (
              /\bease-out\b/i.test(item) ||
              /var\(--ease-ui\)/i.test(item) ||
              /cubic-bezier\(/i.test(item)
            ) {
              errors.push(
                `Non-spring spatial easing in ${relPath} (${block.prelude}): "${item}". Use var(--ease-spring-fast) or var(--ease-spring-default).`,
              );
            }
          }
        }

        // Check 9: Verify reduced-motion durations resolve to 0ms
        if (inReducedMotion && MOTION_DURATION_PROPS.has(prop)) {
          const cleanVal = withoutFallbacks.replace(/!important/gi, '').trim();
          const literalMatches = [...cleanVal.matchAll(TIME_LITERAL_RE)].map((m) => m[0]);
          for (const literal of literalMatches) {
            if (!isZeroTimeLiteral(literal)) {
              errors.push(
                `Non-zero reduced-motion duration in ${relPath} (${block.prelude}): ${prop} sets "${literal}" instead of 0ms.`,
              );
            }
          }
          for (const varMatch of cleanVal.matchAll(/var\((--duration-[a-z0-9-]+)\)/gi)) {
            const varName = varMatch[1];
            if (tokenReducedMotionValues.get(varName) !== '0ms') {
              errors.push(
                `Unresolved reduced-motion duration token in ${relPath} (${block.prelude}): ${varName} does not resolve to 0ms.`,
              );
            }
          }
        }
      }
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
    `CSS hygiene check PASSED (${tokenRootVars.size} brand tokens, ${checkedThemeMappings} @theme mappings, ${styleDeclaredVars.size} app vars, ${keyframes.length} keyframes, ${declaredClasses.size} global classes, ${inlineStyles.length} inline style blocks / ${inlineClassCount} inline classes, ${checkedTemplateFiles} component files verified).`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('CSS hygiene check crashed:', err);
    process.exit(1);
  });
}
