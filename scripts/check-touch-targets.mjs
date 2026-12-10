#!/usr/bin/env node
/**
 * Enforces the 44px minimum touch-target height floor across mobile and tablet
 * breakpoints (`base`, `sm:`, and `md:`) in `apps/web-seo/src/app` templates.
 *
 * Compact heights (< 44px) are only permitted at desktop fine-pointer
 * breakpoints (`lg:`, `xl:`, `2xl:`).
 *
 * Exits 1 on any violation.
 */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR = path.join(ROOT_DIR, 'apps/web-seo/src/app');
const MIN_TOUCH_HEIGHT_PX = 44;

/**
 * Documented non-interactive exceptions whose parent interactive element already
 * exceeds 44px height:
 * - `next-journey.component.ts`: decorative `<span>` action label inside the
 *   tall editorial `<a>` row (editorial variant is intentionally unchanged).
 */
const ALLOWLIST = [
  {
    relativePath: 'apps/web-seo/src/app/components/shared/next-journey.component.ts',
    token: 'min-h-[40px]',
  },
];

const TOUCH_MIN_H_RE =
  /(?:^|[\s"'`])((?:(?:sm|md):)?min-h-(?:\[(\d+(?:\.\d+)?)(px|rem)\]|(\d+(?:\.\d+)?)))(?=$|[\s"'`])/g;

async function collectTemplateFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTemplateFiles(fullPath)));
    } else if (/\.(html|ts)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function toPixels(arbitraryValue, unit, scaleValue) {
  if (arbitraryValue !== undefined) {
    const num = Number.parseFloat(arbitraryValue);
    return unit === 'rem' ? num * 16 : num;
  }
  if (scaleValue !== undefined) {
    return Number.parseFloat(scaleValue) * 4;
  }
  return Number.POSITIVE_INFINITY;
}

function isAllowlisted(relativePath, token) {
  return ALLOWLIST.some((entry) => entry.relativePath === relativePath && entry.token === token);
}

async function main() {
  const files = await collectTemplateFiles(APP_DIR);
  const violations = [];

  for (const fullPath of files) {
    const relativePath = path.relative(ROOT_DIR, fullPath).split(path.sep).join('/');
    const content = await readFile(fullPath, 'utf8');
    const lines = content.split('\n');

    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx];
      for (const match of line.matchAll(TOUCH_MIN_H_RE)) {
        const token = match[1];
        const px = toPixels(match[2], match[3], match[4]);
        if (px < MIN_TOUCH_HEIGHT_PX && !isAllowlisted(relativePath, token)) {
          violations.push(
            `${relativePath}:${idx + 1} — "${token}" (${px}px < ${MIN_TOUCH_HEIGHT_PX}px touch floor). Move compact overrides to lg: or raise to >= 44px.`,
          );
        }
      }
    }
  }

  if (violations.length > 0) {
    console.error(`\nTouch-target floor check FAILED with ${violations.length} violation(s):`);
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `Touch-target floor check PASSED (${files.length} files scanned; zero sub-${MIN_TOUCH_HEIGHT_PX}px min-h overrides at base/sm/md).`,
  );
}

main().catch((err) => {
  console.error('Touch-target floor check crashed:', err);
  process.exit(1);
});
