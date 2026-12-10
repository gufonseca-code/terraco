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

const DISPLAY_FONT_CLASS_PATTERN = /\b(?:font-display|type-display-[a-z0-9-]+|type-heading-md)\b/;
const FONT_NORMAL_PATTERN = /\bfont-normal\b/;
const HTML_OPENING_TAG_PATTERN = /<[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
const TS_STRING_LITERAL_PATTERN = /(['"])([^'"\n<>]*)\1/g;

const EXPECTED_FRAUNCES_FAMILY = 'Fraunces:opsz,SOFT,WONK,wght@36,100,1,500';
const EXPECTED_PLUS_JAKARTA_FAMILY = 'Plus Jakarta Sans:wght@400;500';

function getLineNumber(content: string, offset: number): number {
  return content.slice(0, offset).split('\n').length;
}

function collectDisplayNormalWeightViolations(content: string, relativePath: string): string[] {
  const violations: string[] = [];
  const seenLines = new Set<number>();

  for (const match of content.matchAll(HTML_OPENING_TAG_PATTERN)) {
    const tag = match[0];
    if (DISPLAY_FONT_CLASS_PATTERN.test(tag) && FONT_NORMAL_PATTERN.test(tag)) {
      const lineNumber = getLineNumber(content, match.index);
      seenLines.add(lineNumber);
      violations.push(
        `${relativePath}:${lineNumber} [display-font-normal] — Fraunces is loaded only at weight 500; remove font-normal from elements using font-display, type-display-*, or type-heading-md.`,
      );
    }
  }

  if (relativePath.endsWith('.ts')) {
    for (const match of content.matchAll(TS_STRING_LITERAL_PATTERN)) {
      const literal = match[2] ?? '';
      if (DISPLAY_FONT_CLASS_PATTERN.test(literal) && FONT_NORMAL_PATTERN.test(literal)) {
        const lineNumber = getLineNumber(content, match.index);
        if (!seenLines.has(lineNumber)) {
          seenLines.add(lineNumber);
          violations.push(
            `${relativePath}:${lineNumber} [display-font-normal] — Fraunces is loaded only at weight 500; remove font-normal from class lists using font-display, type-display-*, or type-heading-md.`,
          );
        }
      }
    }
  }

  return violations;
}

describe('Typography design-system static guard', () => {
  it('requests Fraunces only with static opsz 36 and weight 500 in index.html', () => {
    const indexHtmlPath = path.join(SRC_ROOT, 'index.html');
    const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
    const fontLinkMatch = indexHtml.match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/);

    expect(fontLinkMatch?.[1]).toBeDefined();

    const fontUrl = new URL(fontLinkMatch![1]!);
    const families = fontUrl.searchParams.getAll('family');
    const frauncesFamilies = families.filter((family) => family.startsWith('Fraunces'));

    expect(frauncesFamilies).toEqual([EXPECTED_FRAUNCES_FAMILY]);
    expect(families).toContain(EXPECTED_PLUS_JAKARTA_FAMILY);
    expect(fontUrl.searchParams.get('display')).toBe('swap');
  });

  it('detects font-normal combined with font-display, type-display-*, or type-heading-md', () => {
    expect(
      collectDisplayNormalWeightViolations(
        '<h1 class="type-display-xl font-normal">Title</h1>',
        'sample.html',
      ),
    ).toHaveLength(1);

    expect(
      collectDisplayNormalWeightViolations(
        '<h2 class="type-heading-md\n  font-normal">Title</h2>',
        'sample.html',
      ),
    ).toHaveLength(1);

    expect(
      collectDisplayNormalWeightViolations(
        "const cls = 'font-display font-normal text-ink';",
        'sample.ts',
      ),
    ).toHaveLength(1);

    expect(
      collectDisplayNormalWeightViolations(
        '<h2 class="type-heading-md">Title</h2><p class="font-normal">Body</p>',
        'sample.html',
      ),
    ).toEqual([]);
  });

  it('forbids arbitrary typography utilities, malformed tracking classes, and unloaded font-semibold', () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];

    for (const filePath of files) {
      const relativePath = path.relative(SRC_ROOT, filePath);
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split('\n');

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

      violations.push(...collectDisplayNormalWeightViolations(content, relativePath));
    }

    expect(violations).toEqual([]);
  });
});
