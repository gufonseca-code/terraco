import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss, { type AtRule, type Declaration, type Rule } from 'postcss';

function resolveRepoPaths(): { stylesPath: string; tokensPath: string } {
  const cwd = process.cwd();
  const inWebSeo = existsSync(resolve(cwd, 'src/styles.css'));
  const webSeoRoot = inWebSeo ? cwd : resolve(cwd, 'apps/web-seo');
  const repoRoot = inWebSeo ? resolve(cwd, '../..') : cwd;

  return {
    stylesPath: resolve(webSeoRoot, 'src/styles.css'),
    tokensPath: resolve(repoRoot, 'branding/tokens.css'),
  };
}

function getDeclarations(rule: Rule): Map<string, Declaration> {
  const decls = new Map<string, Declaration>();
  rule.walkDecls((decl) => {
    decls.set(decl.prop, decl);
  });
  return decls;
}

describe('global CSS skeleton layers, motion tokens, and reduced-motion icon transforms', () => {
  const { stylesPath, tokensPath } = resolveRepoPaths();
  const stylesRoot = postcss.parse(readFileSync(stylesPath, 'utf8'));
  const tokensRoot = postcss.parse(readFileSync(tokensPath, 'utf8'));

  it('wraps .terraco-skeleton and .terraco-skeleton::after inside @layer components with shimmer animation', () => {
    const topLevelSkeletonRules: Rule[] = [];
    const componentLayerSkeletonRules = new Map<string, Rule>();

    stylesRoot.each((node) => {
      if (
        node.type === 'rule' &&
        (node.selector === '.terraco-skeleton' || node.selector === '.terraco-skeleton::after')
      ) {
        topLevelSkeletonRules.push(node);
      }
      if (node.type === 'atrule' && node.name === 'layer' && node.params.trim() === 'components') {
        node.walkRules((rule) => {
          if (
            rule.selector === '.terraco-skeleton' ||
            rule.selector === '.terraco-skeleton::after'
          ) {
            componentLayerSkeletonRules.set(rule.selector, rule);
          }
        });
      }
    });

    expect(topLevelSkeletonRules).toHaveLength(0);

    const skeletonRule = componentLayerSkeletonRules.get('.terraco-skeleton');
    const shimmerRule = componentLayerSkeletonRules.get('.terraco-skeleton::after');
    expect(skeletonRule).toBeDefined();
    expect(shimmerRule).toBeDefined();

    const skeletonDecls = getDeclarations(skeletonRule!);
    expect(skeletonDecls.get('background-color')?.value).toBe('var(--color-bg-surface)');

    const shimmerDecls = getDeclarations(shimmerRule!);
    expect(shimmerDecls.get('animation')?.value).toBe(
      'terraco-skeleton-shimmer 1.6s linear infinite',
    );
  });

  it('stops skeleton shimmer animation under prefers-reduced-motion: reduce', () => {
    let reducedMotionShimmerRule: Rule | undefined;

    stylesRoot.walkAtRules('media', (atRule) => {
      if (!atRule.params.includes('prefers-reduced-motion: reduce')) {
        return;
      }
      atRule.walkRules((rule) => {
        if (rule.selectors.includes('.terraco-skeleton::after')) {
          reducedMotionShimmerRule = rule;
        }
      });
    });

    expect(reducedMotionShimmerRule).toBeDefined();
    const decls = getDeclarations(reducedMotionShimmerRule!);
    expect(decls.get('animation')?.value).toBe('none');
    expect(decls.get('animation')?.important).toBe(true);
  });

  it('does not unconditionally redeclare shared branding motion tokens in styles.css :root', () => {
    const sharedMotionTokens = [
      '--duration-spring-fast',
      '--scale-press',
      '--scale-press-chip',
      '--scale-press-icon',
      '--scale-active-chip',
    ];

    const topLevelRootDecls = new Set<string>();
    stylesRoot.each((node) => {
      if (node.type === 'rule' && node.selector === ':root') {
        node.walkDecls((decl) => {
          topLevelRootDecls.add(decl.prop);
        });
      }
    });

    for (const token of sharedMotionTokens) {
      expect(topLevelRootDecls.has(token)).toBe(false);
    }

    const brandingReducedMotionTokens = new Map<string, string>();
    tokensRoot.walkAtRules('media', (atRule) => {
      if (!atRule.params.includes('prefers-reduced-motion: reduce')) {
        return;
      }
      atRule.walkRules(':root', (rule) => {
        rule.walkDecls((decl) => {
          brandingReducedMotionTokens.set(decl.prop, decl.value);
        });
      });
    });

    expect(brandingReducedMotionTokens.get('--duration-spring-fast')).toBe('0ms');
    expect(brandingReducedMotionTokens.get('--scale-press')).toBe('1');
    expect(brandingReducedMotionTokens.get('--scale-press-chip')).toBe('1');
    expect(brandingReducedMotionTokens.get('--scale-press-icon')).toBe('1');
    expect(brandingReducedMotionTokens.get('--scale-active-chip')).toBe('1');
  });

  it('resets styles.css-only duration tokens to 0ms under prefers-reduced-motion: reduce', () => {
    const reducedRootDecls = new Map<string, string>();

    stylesRoot.walkAtRules('media', (atRule) => {
      if (!atRule.params.includes('prefers-reduced-motion: reduce')) {
        return;
      }
      atRule.walkRules(':root', (rule) => {
        rule.walkDecls((decl) => {
          reducedRootDecls.set(decl.prop, decl.value);
        });
      });
    });

    expect(reducedRootDecls.get('--duration-ui')).toBe('0ms');
    expect(reducedRootDecls.get('--duration-spring-default')).toBe('0ms');
    expect(reducedRootDecls.get('--resize-dur')).toBe('0ms');
  });

  it('preserves semantic open-state icon transforms under prefers-reduced-motion: reduce while suppressing decorative motion', () => {
    const semanticIcons = [
      '.terraco-dropdown-chevron',
      '.terraco-m3-burger-line',
      '.terraco-m3-accordion-chevron',
    ];
    const decorativeSelectors = ['.terraco-btn', '.terraco-journey-card', '.terraco-m3-chip'];

    const reducedMotionBlocks: AtRule[] = [];
    stylesRoot.walkAtRules('media', (atRule) => {
      if (atRule.params.includes('prefers-reduced-motion: reduce')) {
        reducedMotionBlocks.push(atRule);
      }
    });
    expect(reducedMotionBlocks.length).toBeGreaterThan(0);

    for (const iconSelector of semanticIcons) {
      let matchedRule: Rule | undefined;
      let strippedTransform = false;

      for (const block of reducedMotionBlocks) {
        block.walkRules((rule) => {
          if (!rule.selectors.includes(iconSelector)) {
            return;
          }
          const decls = getDeclarations(rule);
          if (decls.get('transform')?.value === 'none') {
            strippedTransform = true;
          }
          if (decls.get('transition')?.value === 'none') {
            matchedRule = rule;
          }
        });
      }

      expect(strippedTransform).toBe(false);
      expect(matchedRule).toBeDefined();
      const decls = getDeclarations(matchedRule!);
      expect(decls.get('animation')?.value).toBe('none');
      expect(decls.get('animation')?.important).toBe(true);
      expect(decls.get('transition')?.value).toBe('none');
      expect(decls.get('transition')?.important).toBe(true);
    }

    for (const decorativeSelector of decorativeSelectors) {
      let hasTransformNone = false;
      for (const block of reducedMotionBlocks) {
        block.walkRules((rule) => {
          if (!rule.selectors.includes(decorativeSelector)) {
            return;
          }
          const decls = getDeclarations(rule);
          if (decls.get('transform')?.value === 'none' && decls.get('transform')?.important) {
            hasTransformNone = true;
          }
        });
      }
      expect(hasTransformNone).toBe(true);
    }
  });

  it('defines shared reflow and fluid text primitives in @layer components', () => {
    const componentLayerRules = new Map<string, Rule>();

    stylesRoot.each((node) => {
      if (node.type === 'atrule' && node.name === 'layer' && node.params.trim() === 'components') {
        node.walkRules((rule) => {
          if (rule.parent?.type === 'atrule' && rule.parent.name === 'layer') {
            componentLayerRules.set(rule.selector, rule);
          }
        });
      }
    });

    const barRule = componentLayerRules.get('.terraco-reflow-bar');
    const chipsRule = componentLayerRules.get('.terraco-reflow-chips');
    const gridRule = componentLayerRules.get('.terraco-reflow-grid');
    const wrapTextRule = componentLayerRules.get('.terraco-wrap-text');

    expect(barRule).toBeDefined();
    expect(chipsRule).toBeDefined();
    expect(gridRule).toBeDefined();
    expect(wrapTextRule).toBeDefined();

    expect(getDeclarations(barRule!).get('flex-wrap')?.value).toBe('wrap');
    expect(getDeclarations(chipsRule!).get('flex-wrap')?.value).toBe('wrap');
    expect(getDeclarations(gridRule!).get('display')?.value).toBe('grid');
    expect(getDeclarations(wrapTextRule!).get('white-space')?.value).toBe('normal');
    expect(getDeclarations(wrapTextRule!).get('overflow-wrap')?.value).toBe('anywhere');
    expect(getDeclarations(wrapTextRule!).get('min-width')?.value).toBe('0');
  });
});
