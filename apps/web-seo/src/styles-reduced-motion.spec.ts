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
      '--duration-press',
      '--duration-exit',
      '--duration-ui',
      '--duration-spring-fast',
      '--duration-spring-default',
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

    expect(standardTokens.get('--duration-press')).toBe('130ms');
    expect(standardTokens.get('--duration-exit')).toBe('140ms');
    expect(standardTokens.get('--duration-ui')).toBe('200ms');
    expect(standardTokens.get('--duration-spring-fast')).toBe('320ms');
    expect(standardTokens.get('--duration-spring-default')).toBe('420ms');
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

    expect(reducedTokens.get('--duration-press')).toBe('0ms');
    expect(reducedTokens.get('--duration-exit')).toBe('0ms');
    expect(reducedTokens.get('--duration-ui')).toBe('0ms');
    expect(reducedTokens.get('--duration-spring-fast')).toBe('0ms');
    expect(reducedTokens.get('--duration-spring-default')).toBe('0ms');
    expect(reducedTokens.get('--scale-press')).toBe('1');
    expect(reducedTokens.get('--scale-press-chip')).toBe('1');
    expect(reducedTokens.get('--scale-press-icon')).toBe('1');
    expect(reducedTokens.get('--scale-active-chip')).toBe('1');
  });

  it('never sets a non-zero duration inside prefers-reduced-motion: reduce blocks in styles.css', () => {
    const reducedTokenMap = collectRootTokens(tokensRoot, true);
    const durationProps = new Set([
      'transition',
      'transition-duration',
      'transition-delay',
      'animation',
      'animation-duration',
      'animation-delay',
    ]);
    const timeLiteralRe = /\b(?:\d+(?:\.\d+)?|\.\d+)(?:ms|s)\b/gi;

    stylesRoot.walkRules((rule) => {
      if (!isInsideReducedMotion(rule)) {
        return;
      }
      rule.walkDecls((decl: Declaration) => {
        if (!durationProps.has(decl.prop)) {
          return;
        }
        const literals = [...decl.value.matchAll(timeLiteralRe)].map((m) => m[0]);
        for (const literal of literals) {
          expect(
            parseFloat(literal),
            `Reduced-motion rule "${rule.selector}" sets non-zero ${decl.prop}: ${decl.value}`,
          ).toBe(0);
        }
        for (const varMatch of decl.value.matchAll(/var\((--duration-[a-z0-9-]+)\)/gi)) {
          const tokenName = varMatch[1] ?? '';
          expect(
            reducedTokenMap.get(tokenName),
            `Reduced-motion token ${tokenName} used by "${rule.selector}" must resolve to 0ms`,
          ).toBe('0ms');
        }
      });
    });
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

  it('never declares a non-zero transition-duration inside prefers-reduced-motion: reduce rules', () => {
    const parseDurationValueMs = (raw: string): number => {
      const cleaned = raw.replace(/!important/gi, '').trim();
      if (cleaned.endsWith('ms')) {
        return Number.parseFloat(cleaned.slice(0, -2));
      }
      if (cleaned.endsWith('s')) {
        return Number.parseFloat(cleaned.slice(0, -1)) * 1000;
      }
      return Number.parseFloat(cleaned);
    };

    const violations: string[] = [];
    stylesRoot.walkRules((rule) => {
      if (!isInsideReducedMotion(rule)) {
        return;
      }
      rule.walkDecls((decl: Declaration) => {
        if (decl.prop === 'transition-duration') {
          for (const part of decl.value.split(',')) {
            const ms = parseDurationValueMs(part);
            if (!Number.isFinite(ms) || ms !== 0) {
              violations.push(`${rule.selector} -> ${decl.prop}: ${decl.value}`);
            }
          }
        } else if (decl.prop === 'transition') {
          const timeMatches = decl.value.matchAll(/(?:^|[\s,])(\d+(?:\.\d+)?)(m?s)(?=$|[\s,!])/gi);
          for (const match of timeMatches) {
            const ms = parseDurationValueMs(`${match[1]}${match[2]}`);
            if (!Number.isFinite(ms) || ms !== 0) {
              violations.push(`${rule.selector} -> ${decl.prop}: ${decl.value}`);
            }
          }
        }
      });
    });

    expect(
      violations,
      `Reduced-motion rules in styles.css must not declare non-zero transition durations:\n${violations.join('\n')}`,
    ).toEqual([]);
  });

  it('preserves open-state transforms on state icons while disabling transitions under reduced motion', () => {
    const stateIconSelectors = [
      '.terraco-m3-burger-line',
      '.terraco-m3-accordion-chevron',
      '.terraco-dropdown-chevron',
    ];

    for (const selector of stateIconSelectors) {
      const reducedDecls = collectSelectorDecls(stylesRoot, selector, true);
      expect(
        reducedDecls.get('animation'),
        `${selector} should disable animation under reduced motion`,
      ).toBe('none');
      expect(
        reducedDecls.get('transition'),
        `${selector} should disable transition under reduced motion`,
      ).toBe('none');
      expect(
        reducedDecls.get('will-change'),
        `${selector} should reset will-change under reduced motion`,
      ).toBe('auto');
      expect(
        reducedDecls.get('transform'),
        `${selector} must not declare transform: none under reduced motion so open-state transforms remain visible`,
      ).toBeUndefined();
    }

    // .terraco-dropdown-option disables transitions and press transforms under reduced motion
    const dropdownOptionReducedDecls = collectSelectorDecls(
      stylesRoot,
      '.terraco-dropdown-option',
      true,
    );
    expect(dropdownOptionReducedDecls.get('transition')).toBe('none');
    expect(dropdownOptionReducedDecls.get('transform')).toBe('none');

    // .terraco-stairs-step--4 must stay hidden under reduced motion
    const fourthStepReducedDecls = collectSelectorDecls(
      stylesRoot,
      '.terraco-stairs-step--4',
      true,
    );
    expect(fourthStepReducedDecls.get('opacity')).toBe('0');
  });
});
