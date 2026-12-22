import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(SCRIPT_DIR, '..');
export const TOKENS_JSON_PATH = resolve(REPO_ROOT, 'branding/tokens.json');
export const TOKENS_CSS_PATH = resolve(REPO_ROOT, 'branding/tokens.css');
export const THEME_CSS_PATH = resolve(REPO_ROOT, 'apps/web-seo/src/theme.generated.css');

const GENERATED_HEADER =
  '/* AUTO-GENERATED FROM branding/tokens.json — DO NOT EDIT DIRECTLY. Run `npm run build:tokens`. */';

function toKebab(key) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([a-z])(2xs)\b/g, '$1-$2')
    .toLowerCase();
}

function cssVar(name, value) {
  return `  --${name}: ${value};`;
}

export function generateTokensCss(tokens) {
  const { color, typography, spacing, radius, shadow, motion } = tokens;

  const lines = [
    GENERATED_HEADER,
    ':root {',
    '  /* Paleta base — Bairro Arborizado & Warm Tech */',
    cssVar('terraco-canvas', color.canvas.value),
    cssVar('terraco-surface', color.surface.value),
    cssVar('terraco-surface-hover', color.surfaceHover.value),
    cssVar('terraco-elevated', color.elevated.value),
    cssVar('terraco-ink', color.ink.primary.value),
    cssVar('terraco-ink-hover', color.ink.hover.value),
    cssVar('terraco-ink-secondary', color.ink.secondary.value),
    cssVar('terraco-ink-muted', color.ink.muted.value),
    cssVar('terraco-ink-inverse', color.ink.inverse.value),
    '',
    '  /* Ações e semântica */',
    cssVar('terraco-action-primary', color.action.primary.value),
    cssVar('terraco-action-primary-hover', color.action.primaryHover.value),
    cssVar('terraco-action-primary-soft', color.action.primarySoft.value),
    cssVar('terraco-highlight', color.brand.highlight.value),
    '',
    cssVar('terraco-leaf', color.brand.leaf.value),
    cssVar('terraco-leaf-hover', color.brand.leafHover.value),
    cssVar('terraco-leaf-soft', color.brand.leafSoft.value),
    cssVar('terraco-leaf-deep', color.brand.leafDeep.value),
    '',
    cssVar('terraco-solar', color.brand.solar.value),
    cssVar('terraco-solar-soft', color.brand.solarSoft.value),
    '',
    '  /* Estados semânticos */',
    cssVar('terraco-success-fg', color.semantic.successFg.value),
    cssVar('terraco-success-bg', color.semantic.successBg.value),
    cssVar('terraco-warning-fg', color.semantic.warningFg.value),
    cssVar('terraco-warning-bg', color.semantic.warningBg.value),
    cssVar('terraco-warning-surface', color.semantic.warningSurface.value),
    cssVar('terraco-warning-border', color.semantic.warningBorder.value),
    cssVar('terraco-warning-text', color.semantic.warningText.value),
    cssVar('terraco-warning-text-hover', color.semantic.warningTextHover.value),
    cssVar('terraco-warning-icon', color.semantic.warningIcon.value),
    cssVar('terraco-error-fg', color.semantic.errorFg.value),
    cssVar('terraco-error-bg', color.semantic.errorBg.value),
    '',
    '  /* Bordas e divisórias sutis */',
    cssVar('terraco-border-subtle', color.border.subtle.value),
    cssVar('terraco-border-strong', color.border.strong.value),
    '',
    '  /* Foco semântico e contraste não-textual (WCAG 2.2 SC 2.4.7 & 1.4.11) */',
    cssVar('terraco-focus-light', color.focus.light.value),
    cssVar('terraco-focus-dark', color.focus.dark.value),
    cssVar('terraco-focus-halo', color.focus.halo.value),
    cssVar('terraco-control-border', color.control.border.value),
    cssVar('terraco-control-border-hover', color.control.borderHover.value),
    cssVar('terraco-control-border-active', color.control.borderActive.value),
    cssVar('terraco-control-track', color.control.track.value),
    '',
    '  /* Tipografia */',
    cssVar('font-display', typography.fontFamily.display.value),
    cssVar('font-sans', typography.fontFamily.sans.value),
    '',
    '  /* Espaçamento e layout */',
    ...Object.entries(spacing).map(([key, token]) =>
      key === 'containerMax'
        ? cssVar('container-max', token.value)
        : cssVar(`space-${toKebab(key)}`, token.value),
    ),
    '',
    '  /* Raios (Escala M3 Expressive) */',
    ...Object.entries(radius).map(([key, token]) => cssVar(`radius-${toKebab(key)}`, token.value)),
    '',
    '  /* Sombras suaves e quentes (#1C1B19 & Urban Leaf Green #1F6F50) */',
    ...Object.entries(shadow).map(([key, token]) => cssVar(`shadow-${toKebab(key)}`, token.value)),
    '',
    '  /* Movimento (M3 Expressive Spatial & Effects) */',
    ...Object.entries(motion.easing).map(([key, token]) =>
      cssVar(`ease-${toKebab(key)}`, token.value),
    ),
    ...Object.entries(motion.duration).map(([key, token]) =>
      cssVar(`duration-${toKebab(key)}`, token.value),
    ),
    ...Object.entries(motion.scale).map(([key, token]) =>
      cssVar(`scale-${toKebab(key)}`, token.value),
    ),
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    '  :root {',
    ...Object.keys(motion.duration).map((key) => cssVar(`duration-${toKebab(key)}`, '0ms')),
    ...Object.keys(motion.scale).map((key) => cssVar(`scale-${toKebab(key)}`, '1')),
    '  }',
    '}',
    '',
  ];

  return lines.join('\n');
}

export function generateThemeCss(tokens) {
  const { typography, radius, shadow } = tokens;

  const typographyScaleLines = [];
  for (const [key, entry] of Object.entries(typography.scale)) {
    const name = toKebab(key);
    typographyScaleLines.push(cssVar(`text-${name}`, entry.size));
    if (entry.lineHeight) {
      typographyScaleLines.push(cssVar(`text-${name}--line-height`, entry.lineHeight));
    }
    if (entry.letterSpacing) {
      typographyScaleLines.push(cssVar(`text-${name}--letter-spacing`, entry.letterSpacing));
    }
  }

  const lines = [
    GENERATED_HEADER,
    '@theme inline {',
    '  /* Surfaces & Ink */',
    '  --color-canvas: var(--terraco-canvas);',
    '  --color-surface: var(--terraco-surface);',
    '  --color-surface-hover: var(--terraco-surface-hover);',
    '  --color-elevated: var(--terraco-elevated);',
    '',
    '  --color-ink: var(--terraco-ink);',
    '  --color-ink-hover: var(--terraco-ink-hover);',
    '  --color-ink-secondary: var(--terraco-ink-secondary);',
    '  --color-ink-muted: var(--terraco-ink-muted);',
    '  --color-ink-inverse: var(--terraco-ink-inverse);',
    '',
    '  /* Brand & Action */',
    '  --color-brand: var(--terraco-leaf);',
    '  --color-brand-hover: var(--terraco-leaf-hover);',
    '  --color-leaf-soft: var(--terraco-leaf-soft);',
    '  --color-leaf-deep: var(--terraco-leaf-deep);',
    '  --color-accent: var(--terraco-solar);',
    '  --color-solar-soft: var(--terraco-solar-soft);',
    '  --color-highlight: var(--terraco-highlight);',
    '  --color-action: var(--terraco-action-primary);',
    '  --color-action-hover: var(--terraco-action-primary-hover);',
    '  --color-action-soft: var(--terraco-action-primary-soft);',
    '',
    '  /* Borders & Focus */',
    '  --color-border: var(--terraco-border-subtle);',
    '  --color-border-subtle: var(--terraco-border-subtle);',
    '  --color-border-strong: var(--terraco-border-strong);',
    '  --color-focus-light: var(--terraco-focus-light);',
    '  --color-focus-dark: var(--terraco-focus-dark);',
    '  --color-focus-halo: var(--terraco-focus-halo);',
    '  --color-focus-ring: var(--color-focus-ring);',
    '  --color-control-border: var(--terraco-control-border);',
    '  --color-control-border-hover: var(--terraco-control-border-hover);',
    '  --color-control-border-active: var(--terraco-control-border-active);',
    '  --color-control-track: var(--terraco-control-track);',
    '',
    '  /* Semantic States */',
    '  --color-success-fg: var(--terraco-success-fg);',
    '  --color-success-bg: var(--terraco-success-bg);',
    '  --color-warning-fg: var(--terraco-warning-fg);',
    '  --color-warning-bg: var(--terraco-warning-bg);',
    '  --color-warning-surface: var(--terraco-warning-surface);',
    '  --color-warning-border: var(--terraco-warning-border);',
    '  --color-warning-text: var(--terraco-warning-text);',
    '  --color-warning-text-hover: var(--terraco-warning-text-hover);',
    '  --color-warning-icon: var(--terraco-warning-icon);',
    '  --color-error-fg: var(--terraco-error-fg);',
    '  --color-error-bg: var(--terraco-error-bg);',
    '',
    '  /* Typography */',
    '  --font-display: var(--font-fraunces);',
    '  --font-sans: var(--font-plus-jakarta);',
    '',
    ...typographyScaleLines,
    '',
    ...Object.entries(typography.lineHeight).map(([key, token]) =>
      cssVar(`leading-${toKebab(key)}`, token.value),
    ),
    '',
    ...Object.entries(typography.letterSpacing).map(([key, token]) =>
      cssVar(`tracking-${toKebab(key)}`, token.value),
    ),
    '',
    '  /* Radius */',
    ...Object.keys(radius).map((key) => {
      const name = toKebab(key);
      return cssVar(`radius-${name}`, `var(--radius-${name})`);
    }),
    '',
    '  /* Shadows */',
    ...Object.keys(shadow).map((key) => {
      const name = toKebab(key);
      return cssVar(`shadow-${name}`, `var(--shadow-${name})`);
    }),
    '}',
    '',
  ];

  return lines.join('\n');
}

export function generateDesignTokenOutputs(tokensJsonPath = TOKENS_JSON_PATH) {
  const raw = readFileSync(tokensJsonPath, 'utf8');
  const tokens = JSON.parse(raw);
  return {
    tokensCss: generateTokensCss(tokens),
    themeCss: generateThemeCss(tokens),
  };
}

export function buildDesignTokens({
  tokensJsonPath = TOKENS_JSON_PATH,
  tokensCssPath = TOKENS_CSS_PATH,
  themeCssPath = THEME_CSS_PATH,
} = {}) {
  const { tokensCss, themeCss } = generateDesignTokenOutputs(tokensJsonPath);
  writeFileSync(tokensCssPath, tokensCss, 'utf8');
  writeFileSync(themeCssPath, themeCss, 'utf8');
  return { tokensCssPath, themeCssPath };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { tokensCssPath, themeCssPath } = buildDesignTokens();
  console.log(`Generated:\n  - ${tokensCssPath}\n  - ${themeCssPath}`);
}
