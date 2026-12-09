import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss, { type AtRule, type Declaration, type Node, type Root, type Rule } from 'postcss';

const currentDir = dirname(fileURLToPath(import.meta.url));
const stylesPath = resolve(currentDir, 'styles.css');
const tokensPath = resolve(currentDir, '../../../branding/tokens.css');

function isInsideReducedMotion(rule: Rule): boolean {
  let parent: Node | undefined = rule.parent;
  while (parent) {
    if (
      parent.type === 'atrule' &&
      (parent as AtRule).name === 'media' &&
      (parent as AtRule).params.includes('prefers-reduced-motion: reduce')
    ) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

function collectRootTokens(root: Root, reducedMotion: boolean): Map<string, string> {
  const tokens = new Map<string, string>();
  root.walkRules((rule) => {
    if (!rule.selectors.includes(':root')) {
      return;
    }
    if (isInsideReducedMotion(rule) !== reducedMotion) {
      return;
    }
    rule.walkDecls((decl: Declaration) => {
      if (decl.prop.startsWith('--')) {
        tokens.set(decl.prop, decl.value);
      }
    });
  });
  return tokens;
}

function collectSelectorDecls(
  root: Root,
  selector: string,
  reducedMotion: boolean,
): Map<string, string> {
  const decls = new Map<string, string>();
  root.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) {
      return;
    }
    if (isInsideReducedMotion(rule) !== reducedMotion) {
      return;
    }
    rule.walkDecls((decl: Declaration) => {
      decls.set(decl.prop, decl.value);
    });
  });
  return decls;
}

describe('Reduced-motion CSS cascade and skeleton shimmer', () => {
  const tokensCss = readFileSync(tokensPath, 'utf-8');
  const stylesCss = readFileSync(stylesPath, 'utf-8');
  const tokensRoot = postcss.parse(tokensCss);
  const stylesRoot = postcss.parse(stylesCss);

  it('imports branding/tokens.css before :root declarations and does not redeclare shared reduced-motion tokens', () => {
    const sharedReducedMotionTokens = collectRootTokens(tokensRoot, true);
    expect(Array.from(sharedReducedMotionTokens.keys())).toEqual([
      '--duration-fast',
      '--duration-normal',
      '--duration-slow',
      '--duration-spring-fast',
      '--scale-press',
      '--scale-press-chip',
      '--scale-press-icon',
      '--scale-active-chip',
    ]);

    const stylesDefaultRootTokens = collectRootTokens(stylesRoot, false);
    for (const token of sharedReducedMotionTokens.keys()) {
      expect(
        stylesDefaultRootTokens.has(token),
        `styles.css :root must not redeclare ${token} and cancel branding/tokens.css reduced-motion reset`,
      ).toBe(false);
    }
  });

  it('computes expected standard and reduced-motion values across branding/tokens.css + styles.css cascade', () => {
    const standardTokens = new Map<string, string>([
      ...collectRootTokens(tokensRoot, false),
      ...collectRootTokens(stylesRoot, false),
    ]);

    expect(standardTokens.get('--duration-fast')).toBe('150ms');
    expect(standardTokens.get('--duration-normal')).toBe('250ms');
    expect(standardTokens.get('--duration-slow')).toBe('400ms');
    expect(standardTokens.get('--duration-spring-fast')).toBe('320ms');
    expect(standardTokens.get('--duration-ui')).toBe('200ms');
    expect(standardTokens.get('--duration-spring-default')).toBe('420ms');
    expect(standardTokens.get('--resize-dur')).toBe('300ms');
    expect(standardTokens.get('--scale-press')).toBe('0.95');
    expect(standardTokens.get('--scale-press-chip')).toBe('0.94');
    expect(standardTokens.get('--scale-press-icon')).toBe('0.94');
    expect(standardTokens.get('--scale-active-chip')).toBe('1.02');

    // Simulate cascade order when prefers-reduced-motion: reduce matches:
    // branding/tokens.css (:root -> @media reduce) followed by styles.css (:root -> @media reduce)
    const reducedTokens = new Map<string, string>([
      ...collectRootTokens(tokensRoot, false),
      ...collectRootTokens(tokensRoot, true),
      ...collectRootTokens(stylesRoot, false),
      ...collectRootTokens(stylesRoot, true),
    ]);

    expect(reducedTokens.get('--duration-fast')).toBe('0ms');
    expect(reducedTokens.get('--duration-normal')).toBe('0ms');
    expect(reducedTokens.get('--duration-slow')).toBe('0ms');
    expect(reducedTokens.get('--duration-spring-fast')).toBe('0ms');
    expect(reducedTokens.get('--duration-ui')).toBe('0ms');
    expect(reducedTokens.get('--duration-spring-default')).toBe('0ms');
    expect(reducedTokens.get('--resize-dur')).toBe('0ms');
    expect(reducedTokens.get('--scale-press')).toBe('1');
    expect(reducedTokens.get('--scale-press-chip')).toBe('1');
    expect(reducedTokens.get('--scale-press-icon')).toBe('1');
    expect(reducedTokens.get('--scale-active-chip')).toBe('1');
  });

  it('wires terraco-skeleton-shimmer on .terraco-skeleton::after and disables/hides it under reduced motion', () => {
    const standardDecls = collectSelectorDecls(stylesRoot, '.terraco-skeleton::after', false);
    const animation = standardDecls.get('animation') ?? '';
    expect(animation).toContain('terraco-skeleton-shimmer');
    expect(animation).toContain('infinite');

    const reducedDecls = collectSelectorDecls(stylesRoot, '.terraco-skeleton::after', true);
    expect(reducedDecls.get('animation')).toBe('none');
    expect(reducedDecls.get('display')).toBe('none');
  });
});
