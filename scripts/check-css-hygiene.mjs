#!/usr/bin/env node
/**
 * Enforces Terraço template & component class-string CSS hygiene across
 * `apps/web-seo/src/` (non-spec `.ts` and `.html` files):
 *
 *  1. Zero micro-labels pairing `uppercase` with `tracking-wide`, `tracking-wider`,
 *     or `tracking-widest` (use calm sentence-case typography per `branding/DESIGN.md`).
 *  2. Zero light chrome surfaces (`bg-canvas`, `bg-surface`, `bg-elevated`,
 *     `bg-surface-container-*`) pairing `backdrop-blur-*` (preserving dark `bg-ink/*`
 *     overlays over photography/maps and `dialog::backdrop`).
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT_DIR, 'apps/web-seo/src');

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

async function walkSrcFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkSrcFiles(fullPath)));
    } else if (
      entry.isFile() &&
      /\.(?:ts|html)$/.test(entry.name) &&
      !entry.name.endsWith('.spec.ts')
    ) {
      files.push(fullPath);
    }
  }
  return files;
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
  const srcFiles = await walkSrcFiles(SRC_DIR);
  const srcFileEntries = await Promise.all(
    srcFiles.map(async (filePath) => ({
      filePath,
      content: await readFile(filePath, 'utf8'),
    })),
  );

  const errors = [];
  for (const { filePath, content } of srcFileEntries) {
    for (const v of findWideTrackedUppercaseLabels(filePath, content)) {
      errors.push(
        `Wide-tracked uppercase label in ${v.file}:${v.line}: avoid pairing \`uppercase\` with \`${v.tracking}\` — use calm sentence-case typography per branding/DESIGN.md.`,
      );
    }

    for (const v of findLightSurfaceBackdropBlurs(filePath, content)) {
      errors.push(
        `Blurred light chrome surface in ${v.file}:${v.line}: avoid pairing \`${v.blur}\` with \`${v.surface}\` — use a solid opaque paper surface with hairline border per branding/DESIGN.md.`,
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

  console.log(`CSS hygiene check PASSED (${srcFileEntries.length} component files verified).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('CSS hygiene check crashed:', err);
    process.exit(1);
  });
}
