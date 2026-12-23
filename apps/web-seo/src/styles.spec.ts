import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss, { type AtRule, type Declaration, type Rule } from 'postcss';

function resolveRepoPaths(): {
  indexHtmlPath: string;
  stylesPath: string;
  themePath: string;
  tokensPath: string;
  tokensJsonPath: string;
} {
  const cwd = process.cwd();
  const inWebSeo = existsSync(resolve(cwd, 'src/styles.css'));
  const webSeoRoot = inWebSeo ? cwd : resolve(cwd, 'apps/web-seo');
  const repoRoot = inWebSeo ? resolve(cwd, '../..') : cwd;

  return {
    indexHtmlPath: resolve(webSeoRoot, 'src/index.html'),
    stylesPath: resolve(webSeoRoot, 'src/styles.css'),
    themePath: resolve(webSeoRoot, 'src/theme.generated.css'),
    tokensPath: resolve(repoRoot, 'branding/tokens.css'),
    tokensJsonPath: resolve(repoRoot, 'branding/tokens.json'),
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

  it('applies Material 3 Expressive spring tokens to ::view-transition-group(*) and disables view-transition animations under reduced motion', () => {
    let vtGroupRule: Rule | undefined;
    let reducedVtRule: Rule | undefined;

    stylesRoot.walkRules((rule) => {
      if (rule.selector === '::view-transition-group(*)') {
        vtGroupRule = rule;
      }
      if (
        rule.selectors.includes('::view-transition-group(*)') &&
        rule.parent?.type === 'atrule' &&
        rule.parent.name === 'media' &&
        rule.parent.params.includes('prefers-reduced-motion: reduce')
      ) {
        reducedVtRule = rule;
      }
    });

    expect(vtGroupRule).toBeDefined();
    const vtDecls = getDeclarations(vtGroupRule!);
    expect(vtDecls.get('animation-duration')?.value).toBe('var(--duration-spring-default)');
    expect(vtDecls.get('animation-timing-function')?.value).toBe('var(--ease-spring-default)');

    expect(reducedVtRule).toBeDefined();
    const reducedDecls = getDeclarations(reducedVtRule!);
    expect(reducedDecls.get('animation')?.value).toBe('none');
    expect(reducedDecls.get('animation')?.important).toBe(true);
  });

  it('preserves semantic open-state icon transforms under prefers-reduced-motion: reduce while suppressing decorative motion', () => {
    const semanticIcons = [
      '.terraco-dropdown-chevron',
      '.terraco-m3-burger-line',
      '.terraco-m3-accordion-chevron',
    ];
    const decorativeSelectors = [
      '.terraco-btn',
      '.terraco-journey-card',
      '.terraco-m3-chip',
      '.terraco-m3-connected-group',
      '.terraco-m3-connected-item',
    ];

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

  it('defines .terraco-m3-select-card morphing from --radius-md to --radius-morph-pill with reduced-motion support', () => {
    let baseRule: Rule | undefined;
    let selectedRule: Rule | undefined;
    let reducedMotionMatched = false;

    stylesRoot.walkRules((rule) => {
      if (rule.selector === '.terraco-m3-select-card') {
        baseRule = rule;
      }
      if (rule.selector === ".terraco-m3-select-card[aria-selected='true']") {
        selectedRule = rule;
      }
      if (rule.selectors.includes('.terraco-m3-select-card')) {
        const parent = rule.parent;
        if (
          parent?.type === 'atrule' &&
          parent.name === 'media' &&
          parent.params.includes('prefers-reduced-motion: reduce')
        ) {
          reducedMotionMatched = true;
        }
      }
    });

    expect(baseRule).toBeDefined();
    expect(getDeclarations(baseRule!).get('border-radius')?.value).toBe('var(--radius-md)');
    expect(selectedRule).toBeDefined();
    expect(getDeclarations(selectedRule!).get('border-radius')?.value).toBe(
      'var(--radius-morph-pill)',
    );
    expect(reducedMotionMatched).toBe(true);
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

    const connectedGroupRule = componentLayerRules.get('.terraco-m3-connected-group');
    const connectedItemRule = componentLayerRules.get('.terraco-m3-connected-item');
    expect(connectedGroupRule).toBeDefined();
    expect(connectedItemRule).toBeDefined();
    expect(getDeclarations(connectedGroupRule!).get('gap')?.value).toBe('3px');
    expect(getDeclarations(connectedItemRule!).get('border-radius')?.value).toBe(
      'var(--radius-sm)',
    );

    let activeChipScale: string | undefined;
    tokensRoot.each((node) => {
      if (node.type === 'rule' && node.selector === ':root') {
        node.walkDecls('--scale-active-chip', (decl) => {
          activeChipScale = decl.value;
        });
      }
    });
    expect(activeChipScale).toBe('1');
  });

  it('omits unreferenced typography and spacing tokens and dead mobile sheet animations while keeping native dialog animations', () => {
    const removedTokens = [
      '--text-display-xl',
      '--text-display-lg',
      '--text-heading-md',
      '--text-body-md',
      '--text-ui-label',
      '--text-ui-meta',
      '--leading-display-xl',
      '--leading-display-lg',
      '--leading-heading-md',
      '--leading-body-md',
      '--leading-ui-label',
      '--leading-ui-meta',
      '--tracking-display-xl',
      '--tracking-display-lg',
      '--space-xs',
      '--space-sm',
      '--space-md',
      '--space-lg',
      '--space-xl',
      '--space-2xl',
      '--space-3xl',
    ];

    const declaredProps = new Set<string>();
    stylesRoot.walkDecls((decl) => {
      declaredProps.add(decl.prop);
    });

    for (const token of removedTokens) {
      expect(declaredProps.has(token)).toBe(false);
    }

    const deadSheetClasses = ['.terraco-m3-sheet-enter', '.terraco-m3-sheet-leave'];
    let mobileSheetOpenRule: Rule | undefined;
    let reducedMotionMobileSheetRule: Rule | undefined;

    stylesRoot.walkRules((rule) => {
      for (const deadSelector of deadSheetClasses) {
        expect(rule.selectors.includes(deadSelector)).toBe(false);
      }

      if (rule.selectors.includes('.terraco-mobile-sheet-dialog[open]')) {
        const parent = rule.parent;
        if (
          parent?.type === 'atrule' &&
          parent.name === 'media' &&
          parent.params.includes('prefers-reduced-motion: reduce')
        ) {
          reducedMotionMobileSheetRule = rule;
        } else {
          mobileSheetOpenRule = rule;
        }
      }
    });

    const keyframeNames = new Set<string>();
    stylesRoot.walkAtRules('keyframes', (atRule) => {
      keyframeNames.add(atRule.params.trim());
    });

    expect(keyframeNames.has('terraco-m3-sheet-out')).toBe(false);
    expect(keyframeNames.has('terraco-m3-sheet-in')).toBe(true);

    expect(mobileSheetOpenRule).toBeDefined();
    expect(getDeclarations(mobileSheetOpenRule!).get('animation')?.value).toContain(
      'terraco-m3-sheet-in',
    );

    expect(reducedMotionMobileSheetRule).toBeDefined();
    const reducedDecls = getDeclarations(reducedMotionMobileSheetRule!);
    expect(reducedDecls.get('animation')?.value).toBe('none');
    expect(reducedDecls.get('animation')?.important).toBe(true);
  });

  it('defines a semantic non-overlapping z-index scale in :root and native ::backdrop styling for the mobile navigation dialog', () => {
    const rootDecls = new Map<string, string>();
    stylesRoot.each((node) => {
      if (node.type === 'rule' && node.selector === ':root') {
        node.walkDecls((decl) => {
          rootDecls.set(decl.prop, decl.value);
        });
      }
    });

    const scale = [
      Number(rootDecls.get('--z-in-page-control')),
      Number(rootDecls.get('--z-in-page-dropdown')),
      Number(rootDecls.get('--z-sticky-header')),
      Number(rootDecls.get('--z-floating-tray')),
      Number(rootDecls.get('--z-floating-banner')),
      Number(rootDecls.get('--z-floating-alert')),
    ];
    expect(scale).toEqual([20, 30, 40, 45, 50, 60]);
    for (let i = 1; i < scale.length; i++) {
      expect(scale[i]).toBeGreaterThan(scale[i - 1]);
    }

    let nativeBackdropRule: Rule | undefined;
    let legacyBackdropRule: Rule | undefined;
    stylesRoot.walkRules((rule) => {
      if (rule.selectors.includes('.terraco-mobile-sheet-dialog::backdrop')) {
        nativeBackdropRule = rule;
      }
      if (rule.selectors.includes('.terraco-mobile-sheet-backdrop')) {
        legacyBackdropRule = rule;
      }
    });

    expect(legacyBackdropRule).toBeUndefined();
    expect(nativeBackdropRule).toBeDefined();
    expect(getDeclarations(nativeBackdropRule!).get('background-color')?.value).toBe(
      'rgba(28, 27, 25, 0.28)',
    );
    expect(getDeclarations(nativeBackdropRule!).get('backdrop-filter')?.value).toBe('blur(2px)');
  });
});

describe('semantic focus and non-text contrast token system', () => {
  const { stylesPath, tokensPath, tokensJsonPath } = resolveRepoPaths();
  const stylesRoot = postcss.parse(readFileSync(stylesPath, 'utf8'));
  const tokensRoot = postcss.parse(readFileSync(tokensPath, 'utf8'));
  const tokensJson = JSON.parse(readFileSync(tokensJsonPath, 'utf8')) as {
    color: {
      focus: Record<string, { value: string }>;
      control: Record<string, { value: string }>;
    };
  };

  it('defines semantic focus and control tokens in branding/tokens.json, branding/tokens.css, and styles.css', () => {
    expect(tokensJson.color.focus['light']?.value).toBe('#1C1B19');
    expect(tokensJson.color.focus['dark']?.value).toBe('#F7C957');
    expect(tokensJson.color.focus['halo']?.value).toBe('#FAF8F4');
    expect(tokensJson.color.control['border']?.value).toBe('#767067');
    expect(tokensJson.color.control['borderHover']?.value).toBe('#5C5852');
    expect(tokensJson.color.control['borderActive']?.value).toBe('#C84B1B');
    expect(tokensJson.color.control['track']?.value).toBe('#767067');

    const brandingRootDecls = new Map<string, string>();
    tokensRoot.each((node) => {
      if (node.type === 'rule' && node.selector === ':root') {
        node.walkDecls((decl) => {
          brandingRootDecls.set(decl.prop, decl.value);
        });
      }
    });

    expect(brandingRootDecls.get('--terraco-focus-light')).toBe('#1C1B19');
    expect(brandingRootDecls.get('--terraco-focus-dark')).toBe('#F7C957');
    expect(brandingRootDecls.get('--terraco-focus-halo')).toBe('#FAF8F4');
    expect(brandingRootDecls.get('--terraco-control-border')).toBe('#767067');
    expect(brandingRootDecls.get('--terraco-control-border-hover')).toBe('#5C5852');
    expect(brandingRootDecls.get('--terraco-control-border-active')).toBe('#C84B1B');
    expect(brandingRootDecls.get('--terraco-control-track')).toBe('#767067');

    const stylesRootDecls = new Map<string, string>();
    stylesRoot.each((node) => {
      if (node.type === 'rule' && node.selector === ':root') {
        node.walkDecls((decl) => {
          stylesRootDecls.set(decl.prop, decl.value);
        });
      }
    });

    expect(stylesRootDecls.get('--color-focus-light')).toBe('var(--terraco-focus-light)');
    expect(stylesRootDecls.get('--color-focus-dark')).toBe('var(--terraco-focus-dark)');
    expect(stylesRootDecls.get('--color-focus-halo')).toBe('var(--terraco-focus-halo)');
    expect(stylesRootDecls.get('--color-focus-ring')).toBe('var(--color-focus-light)');
    expect(stylesRootDecls.get('--color-control-border')).toBe('var(--terraco-control-border)');
    expect(stylesRootDecls.get('--color-control-border-hover')).toBe(
      'var(--terraco-control-border-hover)',
    );
    expect(stylesRootDecls.get('--color-control-border-active')).toBe(
      'var(--terraco-control-border-active)',
    );
    expect(stylesRootDecls.get('--color-control-track')).toBe('var(--terraco-control-track)');

    const { themePath } = resolveRepoPaths();
    const themeRoot = postcss.parse(readFileSync(themePath, 'utf8'));
    const importsTheme = stylesRoot.some(
      (node) =>
        node.type === 'atrule' &&
        node.name === 'import' &&
        node.params.includes('./theme.generated.css'),
    );
    expect(importsTheme).toBe(true);

    const themeInlineDecls = new Map<string, string>();
    themeRoot.walkAtRules('theme', (atRule) => {
      if (atRule.params.trim() !== 'inline') {
        return;
      }
      atRule.walkDecls((decl) => {
        themeInlineDecls.set(decl.prop, decl.value);
      });
    });

    expect(themeInlineDecls.get('--color-control-border')).toBe('var(--terraco-control-border)');
    expect(themeInlineDecls.get('--color-control-border-hover')).toBe(
      'var(--terraco-control-border-hover)',
    );
  });

  it('switches --color-focus-ring to --color-focus-dark inside dark focus surfaces', () => {
    let darkSurfaceRule: Rule | undefined;
    let baseFocusRule: Rule | undefined;

    stylesRoot.walkAtRules('layer', (atRule) => {
      if (atRule.params.trim() !== 'base') {
        return;
      }
      atRule.walkRules((rule) => {
        if (rule.selector.includes(':focus-visible') && !rule.selector.includes('dark')) {
          baseFocusRule = rule;
        }
        if (
          rule.selectors.includes('.bg-ink') &&
          rule.selectors.includes('.terraco-lightbox-dialog') &&
          rule.selectors.includes("[data-focus-surface='dark']")
        ) {
          darkSurfaceRule = rule;
        }
      });
    });

    expect(baseFocusRule).toBeDefined();
    expect(getDeclarations(baseFocusRule!).get('outline')?.value).toBe(
      '2px solid var(--color-focus-ring)',
    );
    expect(darkSurfaceRule).toBeDefined();
    expect(getDeclarations(darkSurfaceRule!).get('--color-focus-ring')?.value).toBe(
      'var(--color-focus-dark)',
    );
  });

  it('defines .terraco-focus-inset in @layer components for unclipped two-color media focus', () => {
    let insetRule: Rule | undefined;
    let insetAfterRule: Rule | undefined;

    stylesRoot.walkAtRules('layer', (atRule) => {
      if (atRule.params.trim() !== 'components') {
        return;
      }
      atRule.walkRules((rule) => {
        if (rule.selector === '.terraco-focus-inset:focus-visible') {
          insetRule = rule;
        }
        if (rule.selector === '.terraco-focus-inset:focus-visible::after') {
          insetAfterRule = rule;
        }
      });
    });

    expect(insetRule).toBeDefined();
    expect(getDeclarations(insetRule!).get('outline')?.value).toBe(
      '2px solid var(--color-focus-ring)',
    );
    expect(getDeclarations(insetRule!).get('outline-offset')?.value).toBe('-4px');

    expect(insetAfterRule).toBeDefined();
    const insetAfterShadow = getDeclarations(insetAfterRule!).get('box-shadow')?.value ?? '';
    expect(insetAfterShadow).toContain('inset 0 0 0 2px var(--color-focus-halo)');
    expect(insetAfterShadow).toContain('inset 0 0 0 5px var(--color-focus-ring)');
  });

  it('preserves high-contrast outline on .terraco-m3-search:focus-within and Forced Colors outline on search input', () => {
    let searchFocusWithinRule: Rule | undefined;
    let searchInputRule: Rule | undefined;

    stylesRoot.walkRules((rule) => {
      if (rule.selector === '.terraco-m3-search:focus-within') {
        searchFocusWithinRule = rule;
      }
      if (rule.selectors.includes('.terraco-m3-search input:focus-visible')) {
        searchInputRule = rule;
      }
    });

    expect(searchFocusWithinRule).toBeDefined();
    expect(getDeclarations(searchFocusWithinRule!).get('outline')?.value).toBe(
      '2px solid var(--color-control-border-active)',
    );

    expect(searchInputRule).toBeDefined();
    expect(getDeclarations(searchInputRule!).get('outline')?.value).toBe('2px solid transparent');
  });

  it('sets root scroll-padding-bottom and body padding-bottom from --terraco-bottom-banner-height', () => {
    let htmlRule: Rule | undefined;
    let bodyRule: Rule | undefined;

    stylesRoot.each((node) => {
      if (node.type !== 'rule') {
        return;
      }
      if (node.selector === 'html') {
        htmlRule = node;
      }
      if (node.selector === 'body') {
        bodyRule = node;
      }
    });

    expect(htmlRule).toBeDefined();
    expect(getDeclarations(htmlRule!).get('scroll-padding-bottom')?.value).toBe(
      'calc(var(--terraco-bottom-banner-height, 0px) + 1rem)',
    );

    expect(bodyRule).toBeDefined();
    expect(getDeclarations(bodyRule!).get('padding-bottom')?.value).toBe(
      'var(--terraco-bottom-banner-height, 0px)',
    );
  });

  it('does not strip focus outline on .terraco-dropdown-trigger:focus-visible so it inherits @layer base outline', () => {
    const offendingRules: Rule[] = [];

    stylesRoot.walkRules((rule) => {
      if (!rule.selectors.some((sel) => sel.includes('.terraco-dropdown-trigger:focus-visible'))) {
        return;
      }
      const decls = getDeclarations(rule);
      if (decls.get('outline')?.value === 'none') {
        offendingRules.push(rule);
      }
    });

    expect(offendingRules).toHaveLength(0);
  });
});

describe('Google Fonts axis configuration in index.html', () => {
  const { indexHtmlPath } = resolveRepoPaths();
  const indexHtml = readFileSync(indexHtmlPath, 'utf8');

  it('pins Fraunces to weight 500 with variable opsz and excludes weight range 400..500', () => {
    const googleFontsMatch = indexHtml.match(
      /href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/,
    );
    expect(googleFontsMatch).not.toBeNull();

    const fontUrl = googleFontsMatch![1];
    expect(fontUrl).toContain('family=Fraunces:opsz,SOFT,WONK,wght@9..144,100,1,500');
    expect(fontUrl).not.toContain('400..500');
    expect(fontUrl).toContain('family=Plus+Jakarta+Sans:wght@400;500');
    expect(fontUrl).toContain('display=swap');
  });
});
