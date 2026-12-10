import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface ForbiddenRule {
  readonly name: string;
  readonly pattern: RegExp;
  readonly message: string;
}

const FORBIDDEN_TYPOGRAPHY_RULES: readonly ForbiddenRule[] = [
  {
    name: 'arbitrary-text-size',
    pattern: /\btext-\[(?:\d|clamp\()[^\]]*\]/g,
    message:
      'Use a semantic @utility type-* role or registered text-* token instead of arbitrary text-[...].',
  },
  {
    name: 'arbitrary-leading',
    pattern: /\bleading-\[[^\]]*\]/g,
    message:
      'Use a semantic @utility type-* role or registered leading-* token instead of arbitrary leading-[...].',
  },
  {
    name: 'arbitrary-tracking',
    pattern: /\btracking-\[[^\]]*\]/g,
    message:
      'Use a semantic @utility type-* role or registered tracking-* token instead of arbitrary tracking-[...].',
  },
  {
    name: 'malformed-tracking',
    pattern: /\btracking\[[^\]]*\]/g,
    message: 'Malformed tracking[...] class missing a hyphen is not valid Tailwind syntax.',
  },
  {
    name: 'unloaded-font-semibold',
    pattern: /\bfont-semibold\b/g,
    message:
      'Weight 600 is not loaded in Google Fonts; use font-medium (500) with tonal surface/ink contrast.',
  },
];

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Typography design-system static guard', () => {
  it('forbids arbitrary typography utilities, malformed tracking classes, and unloaded font-semibold', () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];

    for (const filePath of files) {
      const relativePath = path.relative(SRC_ROOT, filePath);
      const lines = fs.readFileSync(filePath, 'utf8').split('\n');

      lines.forEach((line, index) => {
        for (const rule of FORBIDDEN_TYPOGRAPHY_RULES) {
          const matches = line.match(rule.pattern);
          if (matches) {
            violations.push(
              `${relativePath}:${index + 1} [${rule.name}] ${matches.join(', ')} — ${rule.message}`,
            );
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
