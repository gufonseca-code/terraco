#!/usr/bin/env node
/**
 * Generates `branding/tokens.css` from the canonical `branding/tokens.json`.
 *
 * Usage:
 *   node scripts/sync-tokens.mjs         # Regenerate branding/tokens.css
 *   node scripts/sync-tokens.mjs --check # Exit 1 if branding/tokens.css is out of date
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

export const TOKENS_JSON_PATH = path.join(ROOT_DIR, 'branding/tokens.json');
export const TOKENS_CSS_PATH = path.join(ROOT_DIR, 'branding/tokens.css');

function requireToken(tokens, keyPath) {
  let cursor = tokens;
  for (const segment of keyPath) {
    if (cursor === null || typeof cursor !== 'object' || !(segment in cursor)) {
      throw new Error(`Missing required token in branding/tokens.json: ${keyPath.join('.')}`);
    }
    cursor = cursor[segment];
  }
  if (cursor === null || typeof cursor !== 'object' || typeof cursor.value !== 'string') {
    throw new Error(`Invalid token value at branding/tokens.json: ${keyPath.join('.')}`);
  }
  return cursor;
}

/**
 * Deterministically renders `branding/tokens.css` from parsed `branding/tokens.json`.
 */
export function generateTokensCss(tokens) {
  const sections = [
    {
      comment: 'Escala tonal Material 3 (5 degraus — Bairro Arborizado & Warm Tech)',
      entries: [
        ['--terraco-surface-container-lowest', ['color', 'surfaceContainer', 'lowest']],
        ['--terraco-surface-container-low', ['color', 'surfaceContainer', 'low']],
        ['--terraco-surface-container', ['color', 'surfaceContainer', 'default']],
        ['--terraco-surface-container-high', ['color', 'surfaceContainer', 'high']],
        ['--terraco-surface-container-highest', ['color', 'surfaceContainer', 'highest']],
        ['--terraco-surface-hover-on-tonal', ['color', 'surfaceHoverOnTonal']],
      ],
    },
    {
      comment: 'Paleta base — aliases legados mapeados para a escala tonal M3',
      entries: [
        ['--terraco-canvas', ['color', 'canvas']],
        ['--terraco-surface', ['color', 'surface']],
        ['--terraco-elevated', ['color', 'elevated']],
        ['--terraco-ink', ['color', 'ink', 'primary']],
        ['--terraco-ink-muted', ['color', 'ink', 'muted']],
        ['--terraco-ink-inverse', ['color', 'ink', 'inverse']],
      ],
    },
    {
      comment: 'Ações e semântica',
      entries: [
        ['--terraco-action-primary', ['color', 'action', 'primary']],
        ['--terraco-action-primary-hover', ['color', 'action', 'primaryHover']],
        ['--terraco-action-primary-soft', ['color', 'action', 'primarySoft']],
        ['--terraco-highlight', ['color', 'brand', 'highlight']],
        ['--terraco-highlight-text', ['color', 'brand', 'highlightText']],
        ['--terraco-leaf', ['color', 'brand', 'leaf']],
        ['--terraco-leaf-hover', ['color', 'brand', 'leafHover']],
        ['--terraco-leaf-soft', ['color', 'brand', 'leafSoft']],
        ['--terraco-leaf-deep', ['color', 'brand', 'leafDeep']],
        ['--terraco-solar', ['color', 'brand', 'solar']],
        ['--terraco-solar-soft', ['color', 'brand', 'solarSoft']],
      ],
    },
    {
      comment: 'Bordas e divisórias sutis',
      entries: [
        ['--terraco-border-subtle', ['color', 'border', 'subtle']],
        ['--terraco-border-strong', ['color', 'border', 'strong']],
        ['--terraco-border-brand-subtle', ['color', 'border', 'brandSubtle']],
      ],
    },
    {
      comment: 'Bordas e trilhas de controles interativos (WCAG 1.4.11 >= 3:1)',
      entries: [
        ['--terraco-border-control', ['color', 'border', 'control']],
        ['--terraco-border-control-focus', ['color', 'border', 'controlFocus']],
        ['--terraco-track-bg', ['color', 'border', 'trackBg']],
      ],
    },
    {
      comment: 'Foco acessível (WCAG 2.2 AA — SC 2.4.7 / 1.4.11 / 2.4.13)',
      entries: [
        ['--focus-ring-color', ['focus', 'ringColor']],
        ['--focus-ring-color-inverse', ['focus', 'ringColorInverse']],
        ['--focus-ring-width', ['focus', 'ringWidth']],
        ['--focus-ring-offset', ['focus', 'ringOffset']],
      ],
    },
    {
      comment: 'Tipografia',
      entries: [
        ['--font-display', ['typography', 'fontFamily', 'display']],
        ['--font-sans', ['typography', 'fontFamily', 'sans']],
      ],
    },
    {
      comment: 'Escala tipográfica fluida (DESIGN.md)',
      entries: [
        ['--text-display-xl', ['typography', 'scale', 'display-xl', 'fontSize']],
        ['--text-display-lg', ['typography', 'scale', 'display-lg', 'fontSize']],
        ['--text-heading-md', ['typography', 'scale', 'heading-md', 'fontSize']],
        ['--text-body-md', ['typography', 'scale', 'body-md', 'fontSize']],
        ['--text-ui-label', ['typography', 'scale', 'ui-label', 'fontSize']],
        ['--text-ui-meta', ['typography', 'scale', 'ui-meta', 'fontSize']],
        ['--leading-display-xl', ['typography', 'scale', 'display-xl', 'lineHeight']],
        ['--leading-display-lg', ['typography', 'scale', 'display-lg', 'lineHeight']],
        ['--leading-heading-md', ['typography', 'scale', 'heading-md', 'lineHeight']],
        ['--leading-body-md', ['typography', 'scale', 'body-md', 'lineHeight']],
        ['--leading-ui-label', ['typography', 'scale', 'ui-label', 'lineHeight']],
        ['--leading-ui-meta', ['typography', 'scale', 'ui-meta', 'lineHeight']],
        ['--tracking-display-xl', ['typography', 'scale', 'display-xl', 'letterSpacing']],
        ['--tracking-display-lg', ['typography', 'scale', 'display-lg', 'letterSpacing']],
        ['--tracking-heading-md', ['typography', 'scale', 'heading-md', 'letterSpacing']],
      ],
    },
    {
      comment: 'Raios (menos "caixa pesada", mais orgânico e preciso)',
      entries: [
        ['--radius-sm', ['radius', 'sm']],
        ['--radius-md', ['radius', 'md']],
        ['--radius-lg', ['radius', 'lg']],
        ['--radius-xl', ['radius', 'xl']],
        ['--radius-pill', ['radius', 'pill']],
      ],
    },
    {
      comment: 'Sombras suaves e quentes (nunca cinza frio ou preto puro)',
      entries: [
        ['--shadow-chip', ['shadow', 'chip']],
        ['--shadow-card', ['shadow', 'card']],
        ['--shadow-floating', ['shadow', 'floating']],
      ],
    },
    {
      comment: 'Movimento (M3 Expressive — Spatial & Effects)',
      entries: [
        ['--ease-ui', ['motion', 'easing', 'ui']],
        ['--ease-expressive-return', ['motion', 'easing', 'expressiveReturn']],
        ['--ease-spring-fast', ['motion', 'easing', 'springFast']],
        ['--ease-spring-default', ['motion', 'easing', 'springDefault']],
        ['--duration-ui', ['motion', 'duration', 'ui']],
        ['--duration-spring-fast', ['motion', 'duration', 'springFast']],
        ['--duration-spring-default', ['motion', 'duration', 'springDefault']],
        ['--scale-press', ['motion', 'scale', 'press']],
        ['--scale-press-chip', ['motion', 'scale', 'pressChip']],
        ['--scale-press-icon', ['motion', 'scale', 'pressIcon']],
        ['--scale-active-chip', ['motion', 'scale', 'activeChip']],
      ],
    },
  ];

  const lines = [
    '/* AUTO-GENERATED from branding/tokens.json — do not edit directly. */',
    '/* Run `npm run tokens:sync` after modifying branding/tokens.json. */',
    '',
    ':root {',
  ];

  const linearSpringEntries = [];
  const reducedMotionEntries = [];

  for (let i = 0; i < sections.length; i += 1) {
    const section = sections[i];
    if (i > 0) {
      lines.push('');
    }
    lines.push(`  /* ${section.comment} */`);
    for (const [cssVar, keyPath] of section.entries) {
      const token = requireToken(tokens, keyPath);
      lines.push(`  ${cssVar}: ${token.value};`);
      if (Array.isArray(token.linear) && token.linear.length > 0) {
        linearSpringEntries.push([cssVar, token.linear]);
      }
      if (typeof token.reducedMotion === 'string') {
        reducedMotionEntries.push([cssVar, token.reducedMotion]);
      }
    }
  }

  lines.push('}');

  if (linearSpringEntries.length > 0) {
    lines.push('');
    lines.push('@supports (animation-timing-function: linear(0, 1)) {');
    lines.push('  :root {');
    for (const [cssVar, stops] of linearSpringEntries) {
      lines.push(`    ${cssVar}: linear(`);
      for (let i = 0; i < stops.length; i += 1) {
        const suffix = i < stops.length - 1 ? ',' : '';
        lines.push(`      ${stops[i]}${suffix}`);
      }
      lines.push('    );');
    }
    lines.push('  }');
    lines.push('}');
  }

  if (reducedMotionEntries.length > 0) {
    lines.push('');
    lines.push('@media (prefers-reduced-motion: reduce) {');
    lines.push('  :root {');
    for (const [cssVar, reducedValue] of reducedMotionEntries) {
      lines.push(`    ${cssVar}: ${reducedValue};`);
    }
    lines.push('  }');
    lines.push('}');
  }

  lines.push('');
  return lines.join('\n');
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const tokensRaw = await readFile(TOKENS_JSON_PATH, 'utf8');
  const tokens = JSON.parse(tokensRaw);
  const generated = generateTokensCss(tokens);

  if (checkOnly) {
    let existing = '';
    try {
      existing = await readFile(TOKENS_CSS_PATH, 'utf8');
    } catch {
      console.error('Token parity check FAILED: branding/tokens.css does not exist.');
      console.error('Run `npm run tokens:sync` to generate it.');
      process.exit(1);
    }

    if (existing !== generated) {
      console.error(
        'Token parity check FAILED: branding/tokens.css is out of date with branding/tokens.json.',
      );
      console.error('Run `npm run tokens:sync` and commit the updated branding/tokens.css.');
      process.exit(1);
    }

    console.log('Token parity check PASSED (branding/tokens.css matches branding/tokens.json).');
    return;
  }

  await writeFile(TOKENS_CSS_PATH, generated, 'utf8');
  console.log('Generated branding/tokens.css from branding/tokens.json.');
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  main().catch((err) => {
    console.error('Token sync script crashed:', err);
    process.exit(1);
  });
}
