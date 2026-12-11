import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STYLES_CSS_PATH = path.join(SRC_ROOT, 'styles.css');

interface CssRuleBlock {
  readonly selector: string;
  readonly body: string;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function findRuleBlocksByBodyPattern(css: string, bodyPattern: RegExp): CssRuleBlock[] {
  const cleaned = stripCssComments(css);
  const matches: CssRuleBlock[] = [];
  const rulePattern = /([^{}@]+)\{([^{}]+)\}/g;

  for (const match of cleaned.matchAll(rulePattern)) {
    const selector = match[1]?.trim() ?? '';
    const body = match[2]?.trim() ?? '';
    if (selector && bodyPattern.test(body)) {
      matches.push({ selector, body });
    }
  }

  return matches;
}

function findRuleBlockBySelector(css: string, selectorPattern: RegExp): string | undefined {
  const cleaned = stripCssComments(css);
  const rulePattern = /([^{}@]+)\{([^{}]+)\}/g;

  for (const match of cleaned.matchAll(rulePattern)) {
    const selector = match[1]?.trim() ?? '';
    const body = match[2]?.trim() ?? '';
    if (selectorPattern.test(selector)) {
      return body;
    }
  }

  return undefined;
}

describe('Focus ring static guard', () => {
  const stylesCss = fs.readFileSync(STYLES_CSS_PATH, 'utf8');

  it('excludes .terraco-cobogo-surface from rules applying --focus-ring-color-inverse', () => {
    const inverseFocusRules = findRuleBlocksByBodyPattern(stylesCss, /--focus-ring-color-inverse/);

    expect(inverseFocusRules.length).toBeGreaterThan(0);

    for (const rule of inverseFocusRules) {
      expect(rule.selector).not.toContain('.terraco-cobogo-surface');
    }

    const darkSurfaceRule = inverseFocusRules.find((rule) => rule.selector.includes('.bg-ink'));
    expect(darkSurfaceRule).toBeDefined();
    expect(darkSurfaceRule?.selector).toContain('.bg-brand');
    expect(darkSurfaceRule?.selector).toContain('.terraco-lightbox-dialog');
    expect(darkSurfaceRule?.selector).toContain("[data-surface='dark']");
  });

  it('gives .terraco-cobogo-surface a light canvas fallback background', () => {
    const cobogoSurfaceBody = findRuleBlockBySelector(stylesCss, /^\.terraco-cobogo-surface$/);

    expect(cobogoSurfaceBody).toBeDefined();
    expect(cobogoSurfaceBody).toMatch(/background-color\s*:\s*var\(--terraco-canvas\)/);
    expect(cobogoSurfaceBody).not.toContain('--terraco-leaf-deep');
    expect(cobogoSurfaceBody).not.toContain('--color-brand-leaf-deep');
  });

  it('rejects focus-visible:outline-highlight overrides in source templates so dark surfaces inherit --focus-ring-color-inverse', () => {
    const collectSourceFiles = (dir: string): string[] => {
      const files: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...collectSourceFiles(fullPath));
        } else if (/\.(html|ts)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
          files.push(fullPath);
        }
      }
      return files;
    };

    const offendingFiles = collectSourceFiles(SRC_ROOT)
      .filter((filePath) =>
        fs.readFileSync(filePath, 'utf8').includes('focus-visible:outline-highlight'),
      )
      .map((filePath) => path.relative(SRC_ROOT, filePath));

    expect(offendingFiles).toEqual([]);
  });
});
