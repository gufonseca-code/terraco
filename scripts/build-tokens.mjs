#!/usr/bin/env node
/**
 * Compiles `branding/tokens.json` into `branding/tokens.css`.
 *
 * Uses only Node.js built-in ESM modules (zero external dependencies).
 * Run: `node scripts/build-tokens.mjs` or `npm run build:tokens`
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
export const TOKENS_JSON_PATH = path.join(ROOT_DIR, 'branding/tokens.json');
export const TOKENS_CSS_PATH = path.join(ROOT_DIR, 'branding/tokens.css');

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
      ['--terraco-highlight', 'color.brand.highlight'],
      ['--terraco-highlight-text', 'color.brand.highlightText'],
      ['--terraco-leaf', 'color.brand.leaf'],
      ['--terraco-leaf-hover', 'color.brand.leafHover'],
      ['--terraco-leaf-soft', 'color.brand.leafSoft'],
      ['--terraco-solar', 'color.brand.solar'],
      ['--terraco-solar-soft', 'color.brand.solarSoft'],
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
      ['--terraco-track-bg', 'color.control.trackBg'],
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
      ['--radius-md', 'radius.md'],
      ['--radius-lg', 'radius.lg'],
      ['--radius-xl', 'radius.xl'],
      ['--radius-pill', 'radius.pill'],
    ],
  },
  {
    comment: 'Sombras suaves e quentes',
    entries: [
      ['--shadow-chip', 'shadow.chip'],
      ['--shadow-card', 'shadow.card'],
      ['--shadow-floating', 'shadow.floating'],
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
  const aliasMatch = rawValue.match(/^\{([a-zA-Z0-9_.]+)\}$/);
  if (!aliasMatch) {
    return rawValue;
  }
  return resolveTokenPrimitiveValue(tokens, aliasMatch[1], visited);
}

function resolveCssValue(rawValue, tokenPath) {
  const aliasMatch = rawValue.match(/^\{([a-zA-Z0-9_.]+)\}$/);
  if (!aliasMatch) {
    return rawValue;
  }
  const targetPath = aliasMatch[1];
  const targetCssVar = PATH_TO_CSS_VAR.get(targetPath);
  if (!targetCssVar) {
    throw new Error(
      `Token "${tokenPath}" references unknown alias "${targetPath}" with no CSS variable mapping`,
    );
  }
  return `var(${targetCssVar})`;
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

export function generateTokensCss(tokens) {
  const lines = [
    '/*',
    ' * AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.',
    ' * Source: branding/tokens.json',
    ' * Run `npm run build:tokens` (or `node scripts/build-tokens.mjs`) to regenerate.',
    ' */',
    '',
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

export function getOwnedTokenCssVars() {
  return ROOT_TOKEN_SECTIONS.flatMap((section) => section.entries.map(([cssVar]) => cssVar));
}

async function main() {
  const rawJson = await readFile(TOKENS_JSON_PATH, 'utf8');
  const tokens = JSON.parse(rawJson);
  const generatedCss = generateTokensCss(tokens);
  await writeFile(TOKENS_CSS_PATH, generatedCss, 'utf8');
  console.log(
    `Generated branding/tokens.css (${getOwnedTokenCssVars().length} root tokens, ${REDUCED_MOTION_ENTRIES.length} reduced-motion overrides).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('Failed to build tokens:', err);
    process.exit(1);
  });
}
