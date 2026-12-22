import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateDesignTokenOutputs,
  REPO_ROOT,
  THEME_CSS_PATH,
  TOKENS_CSS_PATH,
  TOKENS_JSON_PATH,
} from './build-design-tokens.mjs';

const ALLOWLIST_MARKER = /design-token-allow:\s*\S+/;

const OVERRIDE_RULES = [
  {
    id: 'arbitrary-hex',
    label: 'arbitrary hex color class',
    pattern:
      /(?:^|[\s"'`])(?:[a-z0-9[\]()="'/_:-]+:)?(?:bg|text|border|ring|outline|fill|stroke|from|to|via|divide|decoration|accent|caret|shadow|placeholder)-\[#[0-9a-fA-F]{3,8}\](?:\/[0-9]+)?/g,
  },
  {
    id: 'pixel-radius',
    label: 'pixel radius override',
    pattern: /\brounded(?:-[trblse]{1,2})?-\[[0-9.]+px\]/g,
  },
  {
    id: 'pixel-font-size',
    label: 'pixel font-size override',
    pattern: /\btext-\[[0-9.]+px\]/g,
  },
];

const LEGACY_STYLES_RULES = [
  {
    id: 'legacy-neutral-shadow',
    label: 'legacy rgba(30, 29, 27, ...) shadow override (use warm #1C1B19 rgba(28, 27, 25, ...))',
    pattern: /rgba\(\s*30\s*,\s*29\s*,\s*27\b/g,
  },
  {
    id: 'legacy-moss-green',
    label: 'legacy moss green rgba(46, 91, 70, ...) (use Urban Leaf Green rgba(31, 111, 80, ...))',
    pattern: /rgba\(\s*46\s*,\s*91\s*,\s*70\b/g,
  },
];

function walkFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

export function scanSourceForTokenOverrides(source, filePath) {
  const violations = [];
  const lines = source.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prevLine = i > 0 ? lines[i - 1] : '';
    if (ALLOWLIST_MARKER.test(line) || ALLOWLIST_MARKER.test(prevLine)) {
      continue;
    }

    for (const rule of OVERRIDE_RULES) {
      rule.pattern.lastIndex = 0;
      let match;
      while ((match = rule.pattern.exec(line)) !== null) {
        violations.push({
          file: filePath,
          line: i + 1,
          rule: rule.id,
          label: rule.label,
          match: match[0].trim(),
        });
      }
    }
  }

  return violations;
}

export function checkGeneratedTokenParity({
  tokensJsonPath = TOKENS_JSON_PATH,
  tokensCssPath = TOKENS_CSS_PATH,
  themeCssPath = THEME_CSS_PATH,
} = {}) {
  const expected = generateDesignTokenOutputs(tokensJsonPath);
  const errors = [];

  const checks = [
    { path: tokensCssPath, expected: expected.tokensCss },
    { path: themeCssPath, expected: expected.themeCss },
  ];

  for (const { path, expected: expectedContent } of checks) {
    let actualContent;
    try {
      actualContent = readFileSync(path, 'utf8');
    } catch {
      errors.push(`Missing generated token file: ${relative(REPO_ROOT, path)}`);
      continue;
    }

    if (actualContent !== expectedContent) {
      errors.push(
        `Generated token file is out of date: ${relative(REPO_ROOT, path)} (run \`npm run build:tokens\`)`,
      );
    }
  }

  return errors;
}

export function checkLegacyStylesCss(
  stylesCssPath = resolve(REPO_ROOT, 'apps/web-seo/src/styles.css'),
) {
  const source = readFileSync(stylesCssPath, 'utf8');
  const lines = source.split('\n');
  const violations = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of LEGACY_STYLES_RULES) {
      rule.pattern.lastIndex = 0;
      let match;
      while ((match = rule.pattern.exec(line)) !== null) {
        violations.push({
          file: relative(REPO_ROOT, stylesCssPath),
          line: i + 1,
          rule: rule.id,
          label: rule.label,
          match: match[0],
        });
      }
    }
  }

  return violations;
}

export function checkUiTokenOverrides(appDir = resolve(REPO_ROOT, 'apps/web-seo/src/app')) {
  const files = walkFiles(appDir).filter(
    (file) => /\.(ts|html)$/.test(file) && !file.endsWith('.spec.ts'),
  );
  const violations = [];

  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const relPath = relative(REPO_ROOT, file);
    violations.push(...scanSourceForTokenOverrides(source, relPath));
  }

  return violations;
}

export function runAllDesignTokenChecks() {
  const parityErrors = checkGeneratedTokenParity();
  const stylesViolations = checkLegacyStylesCss();
  const uiViolations = checkUiTokenOverrides();

  return {
    ok: parityErrors.length === 0 && stylesViolations.length === 0 && uiViolations.length === 0,
    parityErrors,
    stylesViolations,
    uiViolations,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = runAllDesignTokenChecks();
  if (!result.ok) {
    if (result.parityErrors.length > 0) {
      console.error('Design token parity errors:');
      for (const err of result.parityErrors) {
        console.error(`  - ${err}`);
      }
    }
    if (result.stylesViolations.length > 0) {
      console.error('Legacy styles.css token violations:');
      for (const v of result.stylesViolations) {
        console.error(`  - ${v.file}:${v.line} [${v.rule}] ${v.match} (${v.label})`);
      }
    }
    if (result.uiViolations.length > 0) {
      console.error(`Found ${result.uiViolations.length} raw design token override(s):`);
      for (const v of result.uiViolations) {
        console.error(`  - ${v.file}:${v.line} [${v.rule}] ${v.match} (${v.label})`);
      }
    }
    process.exit(1);
  }
  console.log('Design tokens parity and semantic utility checks passed.');
}
