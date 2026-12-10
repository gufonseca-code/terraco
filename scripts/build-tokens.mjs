#!/usr/bin/env node
/**
 * Compiles `branding/tokens.json` into:
 *   1. `branding/tokens.css` (`@font-face` fallbacks + `:root` tokens + `@supports` + reduced-motion)
 *   2. `apps/web-seo/src/generated/theme.css` (Tailwind v4 `@theme inline` utility bridge)
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Run: `node scripts/build-tokens.mjs` or `npm run build:tokens`
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const TOKENS_JSON_PATH = path.join(ROOT_DIR, 'branding/tokens.json');
export const TOKENS_CSS_PATH = path.join(ROOT_DIR, 'branding/tokens.css');
export const THEME_CSS_PATH = path.join(ROOT_DIR, 'apps/web-seo/src/generated/theme.css');

/**
 * Intentionally reserved design tokens retained in `branding/tokens.css`
 * for system completeness even when not currently referenced by a template utility.
 */
export const RESERVED_TOKEN_ALLOWLIST = new Set([
  '--terraco-surface-container-highest',
  '--shadow-card-hover',
]);

const FONT_FALLBACK_KEYS = ['display', 'sans'];

const ROOT_TOKEN_SECTIONS = [
  {
    comment: 'Escala tonal Material 3 (5 degraus — Bairro Arborizado & Warm Tech)',
    entries: [
      ['--terraco-surface-container-lowest', 'color.surfaceContainer.lowest'],
      ['--terraco-surface-container-low', 'color.surfaceContainer.low'],
      ['--terraco-surface-container', 'color.surfaceContainer.default'],
      ['--terraco-surface-container-high', 'color.surfaceContainer.high'],
      ['--terraco-surface-container-highest', 'color.surfaceContainer.highest'],
      ['--terraco-surface-hover-on-tonal', 'color.surfaceHoverOnTonal'],
    ],
  },
  {
    comment: 'Paleta base — aliases legados mapeados para a escala tonal M3',
    entries: [
      ['--terraco-canvas', 'color.canvas'],
      ['--terraco-surface', 'color.surface'],
      ['--terraco-elevated', 'color.elevated'],
      ['--terraco-ink', 'color.ink.primary'],
      ['--terraco-ink-muted', 'color.ink.muted'],
      ['--terraco-ink-inverse', 'color.ink.inverse'],
    ],
  },
  {
    comment: 'Ações e semântica',
    entries: [
      ['--terraco-action-primary', 'color.action.primary'],
      ['--terraco-action-primary-hover', 'color.action.primaryHover'],
      ['--terraco-action-primary-soft', 'color.action.primarySoft'],
      ['--terraco-action-on-primary', 'color.action.onPrimary'],
      ['--terraco-highlight', 'color.brand.highlight'],
      ['--terraco-highlight-text', 'color.brand.highlightText'],
      ['--terraco-leaf', 'color.brand.leaf'],
      ['--terraco-leaf-hover', 'color.brand.leafHover'],
      ['--terraco-leaf-soft', 'color.brand.leafSoft'],
      ['--terraco-solar', 'color.brand.solar'],
      ['--terraco-solar-soft', 'color.brand.solarSoft'],
      ['--terraco-error-fg', 'color.status.errorFg'],
    ],
  },
  {
    comment: 'Bordas e divisórias sutis',
    entries: [
      ['--terraco-border-subtle', 'color.border.subtle'],
      ['--terraco-border-strong', 'color.border.strong'],
      ['--terraco-border-brand-subtle', 'color.border.brandSubtle'],
    ],
  },
  {
    comment: 'Bordas e trilhas de controles interativos (WCAG 1.4.11 >= 3:1)',
    entries: [
      ['--terraco-border-control', 'color.border.control'],
      ['--terraco-border-control-focus', 'color.border.controlFocus'],
    ],
  },
  {
    comment: 'Foco acessível (WCAG 2.2 AA — SC 2.4.7 / 1.4.11 / 2.4.13)',
    entries: [
      ['--focus-ring-color', 'focus.ring.color'],
      ['--focus-ring-color-inverse', 'focus.ring.colorInverse'],
      ['--focus-ring-width', 'focus.ring.width'],
      ['--focus-ring-offset', 'focus.ring.offset'],
    ],
  },
  {
    comment: 'Tipografia',
    entries: [
      ['--font-display', 'typography.fontFamily.display'],
      ['--font-sans', 'typography.fontFamily.sans'],
    ],
  },
  {
    comment: 'Escala tipográfica fluida (DESIGN.md)',
    entries: [
      ['--text-display-xl', 'typography.scale.display-xl.fontSize'],
      ['--text-display-lg', 'typography.scale.display-lg.fontSize'],
      ['--text-heading-md', 'typography.scale.heading-md.fontSize'],
      ['--text-heading-sm', 'typography.scale.heading-sm.fontSize'],
      ['--text-body-md', 'typography.scale.body-md.fontSize'],
      ['--text-ui-label', 'typography.scale.ui-label.fontSize'],
      ['--text-ui-meta', 'typography.scale.ui-meta.fontSize'],
      ['--text-ui-micro', 'typography.scale.ui-micro.fontSize'],
      ['--leading-display-xl', 'typography.scale.display-xl.lineHeight'],
      ['--leading-display-lg', 'typography.scale.display-lg.lineHeight'],
      ['--leading-heading-md', 'typography.scale.heading-md.lineHeight'],
      ['--leading-heading-sm', 'typography.scale.heading-sm.lineHeight'],
      ['--leading-body-md', 'typography.scale.body-md.lineHeight'],
      ['--leading-ui-label', 'typography.scale.ui-label.lineHeight'],
      ['--leading-ui-meta', 'typography.scale.ui-meta.lineHeight'],
      ['--leading-ui-micro', 'typography.scale.ui-micro.lineHeight'],
      ['--tracking-display-xl', 'typography.scale.display-xl.letterSpacing'],
      ['--tracking-display-lg', 'typography.scale.display-lg.letterSpacing'],
      ['--tracking-heading-md', 'typography.scale.heading-md.letterSpacing'],
      ['--tracking-heading-sm', 'typography.scale.heading-sm.letterSpacing'],
    ],
  },
  {
    comment: 'Raios (menos "caixa pesada", mais orgânico e preciso)',
    entries: [
      ['--radius-sm', 'radius.sm'],
      ['--radius-m3-md', 'radius.m3Md'],
      ['--radius-morph-active', 'radius.morphActive'],
      ['--radius-md', 'radius.md'],
      ['--radius-lg', 'radius.lg'],
      ['--radius-morph-pill', 'radius.morphPill'],
      ['--radius-xl', 'radius.xl'],
      ['--radius-pill', 'radius.pill'],
    ],
  },
  {
    comment: 'Sombras suaves e quentes',
    entries: [
      ['--shadow-chip', 'shadow.chip'],
      ['--shadow-card', 'shadow.card'],
      ['--shadow-card-hover', 'shadow.cardHover'],
      ['--shadow-floating', 'shadow.floating'],
      ['--shadow-moss', 'shadow.moss'],
    ],
  },
  {
    comment: 'Movimento (M3 Expressive — Spatial & Effects)',
    entries: [
      ['--ease-ui', 'motion.easing.ui'],
      ['--ease-expressive-return', 'motion.easing.expressiveReturn'],
      ['--ease-spring-fast', 'motion.easing.springFast'],
      ['--ease-spring-default', 'motion.easing.springDefault'],
      ['--duration-press', 'motion.duration.press'],
      ['--duration-exit', 'motion.duration.exit'],
      ['--duration-ui', 'motion.duration.ui'],
      ['--duration-spring-fast', 'motion.duration.springFast'],
      ['--duration-spring-default', 'motion.duration.springDefault'],
      ['--scale-press', 'motion.scale.press'],
      ['--scale-press-chip', 'motion.scale.pressChip'],
      ['--scale-press-icon', 'motion.scale.pressIcon'],
      ['--scale-active-chip', 'motion.scale.activeChip'],
    ],
  },
];

const LINEAR_EASING_ENTRIES = [
  ['--ease-spring-fast', 'motion.linearEasing.springFast'],
  ['--ease-spring-default', 'motion.linearEasing.springDefault'],
];

const REDUCED_MOTION_ENTRIES = [
  ['--duration-press', 'motion.reducedMotion.duration.press'],
  ['--duration-exit', 'motion.reducedMotion.duration.exit'],
  ['--duration-ui', 'motion.reducedMotion.duration.ui'],
  ['--duration-spring-fast', 'motion.reducedMotion.duration.springFast'],
  ['--duration-spring-default', 'motion.reducedMotion.duration.springDefault'],
  ['--scale-press', 'motion.reducedMotion.scale.press'],
  ['--scale-press-chip', 'motion.reducedMotion.scale.pressChip'],
  ['--scale-press-icon', 'motion.reducedMotion.scale.pressIcon'],
  ['--scale-active-chip', 'motion.reducedMotion.scale.activeChip'],
];

/**
 * Active Tailwind v4 `@theme inline` utility mappings derived from canonical
 * `branding/tokens.json` paths. Unused utilities are intentionally omitted and
 * enforced by `scripts/check-css-hygiene.mjs`.
 */
const THEME_INLINE_SECTIONS = [
  [
    ['--color-surface-container-lowest', 'color.surfaceContainer.lowest'],
    ['--color-surface-container-low', 'color.surfaceContainer.low'],
    ['--color-surface-container', 'color.surfaceContainer.default'],
    ['--color-surface-container-high', 'color.surfaceContainer.high'],
  ],
  [
    ['--color-canvas', 'color.canvas'],
    ['--color-surface', 'color.surface'],
    ['--color-elevated', 'color.elevated'],
  ],
  [
    ['--color-ink', 'color.ink.primary'],
    ['--color-ink-muted', 'color.ink.muted'],
    ['--color-ink-inverse', 'color.ink.inverse'],
  ],
  [
    ['--color-brand', 'color.brand.leaf'],
    ['--color-brand-hover', 'color.brand.leafHover'],
    ['--color-brand-soft', 'color.brand.leafSoft'],
    ['--color-accent', 'color.brand.solar'],
    ['--color-highlight', 'color.brand.highlight'],
    ['--color-highlight-text', 'color.brand.highlightText'],
    ['--color-action', 'color.action.primary'],
    ['--color-action-hover', 'color.action.primaryHover'],
    ['--color-action-soft', 'color.action.primarySoft'],
    ['--color-on-action', 'color.action.onPrimary'],
    ['--color-border-subtle', 'color.border.subtle'],
    ['--color-border-strong', 'color.border.strong'],
    ['--color-border-control', 'color.border.control'],
    ['--color-border-control-focus', 'color.border.controlFocus'],
  ],
  [
    ['--color-success-fg', 'color.brand.leaf'],
    ['--color-success-bg', 'color.brand.leafSoft'],
    ['--color-error-fg', 'color.status.errorFg'],
  ],
  [['--font-sans', 'typography.fontFamily.sans']],
  [
    ['--text-body-md', 'typography.scale.body-md.fontSize'],
    ['--text-ui-label', 'typography.scale.ui-label.fontSize'],
    ['--text-ui-meta', 'typography.scale.ui-meta.fontSize'],
  ],
  [
    ['--leading-ui-label', 'typography.scale.ui-label.lineHeight'],
    ['--leading-ui-meta', 'typography.scale.ui-meta.lineHeight'],
  ],
  [
    ['--radius-sm', 'radius.sm'],
    ['--radius-m3-md', 'radius.m3Md'],
    ['--radius-md', 'radius.md'],
    ['--radius-lg', 'radius.lg'],
    ['--radius-xl', 'radius.xl'],
    ['--radius-pill', 'radius.pill'],
  ],
  [
    ['--shadow-chip', 'shadow.chip'],
    ['--shadow-card', 'shadow.card'],
    ['--shadow-floating', 'shadow.floating'],
  ],
];

const PATH_TO_CSS_VAR = new Map(
  ROOT_TOKEN_SECTIONS.flatMap((section) =>
    section.entries.map(([cssVar, tokenPath]) => [tokenPath, cssVar]),
  ),
);

function getTokenValue(tokens, tokenPath) {
  const parts = tokenPath.split('.');
  let current = tokens;
  for (const part of parts) {
    if (current == null || typeof current !== 'object' || !(part in current)) {
      throw new Error(`Missing token path "${tokenPath}" in branding/tokens.json`);
    }
    current = current[part];
  }
  if (current == null || typeof current !== 'object' || typeof current.value !== 'string') {
    throw new Error(`Token "${tokenPath}" must be an object with a string "value" property`);
  }
  return current.value;
}

export function resolveTokenPrimitiveValue(tokens, tokenPath, visited = new Set()) {
  if (visited.has(tokenPath)) {
    throw new Error(`Circular token alias detected involving "${tokenPath}"`);
  }
  visited.add(tokenPath);
  const rawValue = getTokenValue(tokens, tokenPath);
  const aliasMatch = rawValue.match(/^\{([a-zA-Z0-9_.-]+)\}$/);
  if (!aliasMatch) {
    return rawValue;
  }
  return resolveTokenPrimitiveValue(tokens, aliasMatch[1], visited);
}

function resolveCssValue(rawValue, tokenPath) {
  return rawValue.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (_match, targetPath) => {
    const targetCssVar = PATH_TO_CSS_VAR.get(targetPath);
    if (!targetCssVar) {
      throw new Error(
        `Token "${tokenPath}" references unknown alias "${targetPath}" with no CSS variable mapping`,
      );
    }
    return `var(${targetCssVar})`;
  });
}

function formatLinearEasing(cssVar, cssValue) {
  const match = cssValue.match(/^linear\((.+)\)$/);
  if (!match) {
    return [`    ${cssVar}: ${cssValue};`];
  }
  const stops = match[1]
    .split(',')
    .map((stop) => stop.trim())
    .filter(Boolean);
  return [
    `    ${cssVar}: linear(`,
    ...stops.map((stop, index) => `      ${stop}${index < stops.length - 1 ? ',' : ''}`),
    '    );',
  ];
}

function formatFontFallbackFaces(tokens) {
  const fallbacks = tokens?.typography?.fontFallback;
  if (!fallbacks || typeof fallbacks !== 'object') {
    throw new Error('Missing "typography.fontFallback" definitions in branding/tokens.json');
  }

  const lines = [];
  for (const key of FONT_FALLBACK_KEYS) {
    const face = fallbacks[key];
    if (
      !face ||
      typeof face.fontFamily !== 'string' ||
      !Array.isArray(face.src) ||
      face.src.length === 0
    ) {
      throw new Error(
        `Invalid "typography.fontFallback.${key}" definition in branding/tokens.json`,
      );
    }
    const srcList = face.src.map((localName) => `local('${localName}')`).join(', ');
    lines.push('@font-face {');
    lines.push(`  font-family: '${face.fontFamily}';`);
    lines.push(`  src: ${srcList};`);
    lines.push(`  size-adjust: ${face.sizeAdjust};`);
    lines.push(`  ascent-override: ${face.ascentOverride};`);
    lines.push(`  descent-override: ${face.descentOverride};`);
    lines.push(`  line-gap-override: ${face.lineGapOverride};`);
    lines.push('}');
    lines.push('');
  }
  return lines;
}

export function generateTokensCss(tokens) {
  const lines = [
    '/*',
    ' * AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.',
    ' * Source: branding/tokens.json',
    ' * Run `npm run build:tokens` (or `node scripts/build-tokens.mjs`) to regenerate.',
    ' */',
    '',
    ...formatFontFallbackFaces(tokens),
    ':root {',
  ];

  ROOT_TOKEN_SECTIONS.forEach((section, index) => {
    if (index > 0) {
      lines.push('');
    }
    lines.push(`  /* ${section.comment} */`);
    for (const [cssVar, tokenPath] of section.entries) {
      const rawValue = getTokenValue(tokens, tokenPath);
      const cssValue = resolveCssValue(rawValue, tokenPath);
      lines.push(`  ${cssVar}: ${cssValue};`);
    }
  });

  lines.push('}');
  lines.push('');
  lines.push('@supports (animation-timing-function: linear(0, 1)) {');
  lines.push('  :root {');
  for (const [cssVar, tokenPath] of LINEAR_EASING_ENTRIES) {
    const rawValue = getTokenValue(tokens, tokenPath);
    const cssValue = resolveCssValue(rawValue, tokenPath);
    lines.push(...formatLinearEasing(cssVar, cssValue));
  }
  lines.push('  }');
  lines.push('}');
  lines.push('');
  lines.push('@media (prefers-reduced-motion: reduce) {');
  lines.push('  :root {');
  for (const [cssVar, tokenPath] of REDUCED_MOTION_ENTRIES) {
    const rawValue = getTokenValue(tokens, tokenPath);
    const cssValue = resolveCssValue(rawValue, tokenPath);
    lines.push(`    ${cssVar}: ${cssValue};`);
  }
  lines.push('  }');
  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function generateThemeCss(tokens) {
  const lines = [
    '/*',
    ' * AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.',
    ' * Source: branding/tokens.json',
    ' * Run `npm run build:tokens` (or `node scripts/build-tokens.mjs`) to regenerate.',
    ' */',
    '',
    '@theme inline {',
  ];

  THEME_INLINE_SECTIONS.forEach((section, index) => {
    if (index > 0) {
      lines.push('');
    }
    for (const [themeVar, tokenPath] of section) {
      // Validate token path exists in branding/tokens.json
      getTokenValue(tokens, tokenPath);
      const rootCssVar = PATH_TO_CSS_VAR.get(tokenPath);
      if (!rootCssVar) {
        throw new Error(
          `Theme mapping "${themeVar}" references "${tokenPath}" with no :root CSS variable`,
        );
      }
      lines.push(`  ${themeVar}: var(${rootCssVar});`);
    }
  });

  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function getOwnedTokenCssVars() {
  return ROOT_TOKEN_SECTIONS.flatMap((section) => section.entries.map(([cssVar]) => cssVar));
}

export function getThemeInlineMappings() {
  return THEME_INLINE_SECTIONS.flatMap((section) =>
    section.map(([themeVar, tokenPath]) => [themeVar, PATH_TO_CSS_VAR.get(tokenPath)]),
  );
}

async function main() {
  const rawJson = await readFile(TOKENS_JSON_PATH, 'utf8');
  const tokens = JSON.parse(rawJson);
  const generatedTokensCss = generateTokensCss(tokens);
  const generatedThemeCss = generateThemeCss(tokens);

  await writeFile(TOKENS_CSS_PATH, generatedTokensCss, 'utf8');
  await mkdir(path.dirname(THEME_CSS_PATH), { recursive: true });
  await writeFile(THEME_CSS_PATH, generatedThemeCss, 'utf8');

  console.log(
    `Generated branding/tokens.css (${getOwnedTokenCssVars().length} root tokens, ${REDUCED_MOTION_ENTRIES.length} reduced-motion overrides) and apps/web-seo/src/generated/theme.css (${getThemeInlineMappings().length} @theme inline mappings).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('Failed to build tokens:', err);
    process.exit(1);
  });
}
