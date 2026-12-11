import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

const stylesPath = resolve(import.meta.dirname, 'styles.css');

const GUARDED_TACTILE_PRIMITIVES = [
  '.terraco-m3-tonal-btn',
  '.terraco-m3-chip',
  '.terraco-m3-icon-toggle',
  '.terraco-m3-accordion-trigger',
  '.terraco-dropdown-trigger',
] as const;

describe('M3 tactile CSS disabled selector guards', () => {
  const stylesCss = readFileSync(stylesPath, 'utf-8');
  const stylesRoot = postcss.parse(stylesCss);

  it("guards every :hover and :active rule on the five M3 tactile primitives with :not(:disabled):not([aria-disabled='true'])", () => {
    const matchedCounts = new Map<string, number>(
      GUARDED_TACTILE_PRIMITIVES.map((primitive) => [primitive, 0]),
    );
    const unguardedSelectors: string[] = [];

    stylesRoot.walkRules((rule) => {
      for (const rawSelector of rule.selectors) {
        const selector = rawSelector.trim();
        if (!/:(hover|active)\b/.test(selector)) {
          continue;
        }

        for (const primitive of GUARDED_TACTILE_PRIMITIVES) {
          const primitiveRe = new RegExp(
            `${primitive.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`,
          );
          if (!primitiveRe.test(selector)) {
            continue;
          }

          matchedCounts.set(primitive, (matchedCounts.get(primitive) ?? 0) + 1);

          const hasDisabledGuard = selector.includes(':not(:disabled)');
          const hasAriaDisabledGuard =
            selector.includes(":not([aria-disabled='true'])") ||
            selector.includes(':not([aria-disabled="true"])');

          if (!hasDisabledGuard || !hasAriaDisabledGuard) {
            unguardedSelectors.push(selector);
          }
        }
      }
    });

    for (const primitive of GUARDED_TACTILE_PRIMITIVES) {
      expect(
        matchedCounts.get(primitive) ?? 0,
        `Expected at least one :hover or :active rule for ${primitive} in styles.css`,
      ).toBeGreaterThan(0);
    }

    expect(
      unguardedSelectors,
      `Every :hover/:active rule on guarded M3 tactile primitives must include :not(:disabled) and :not([aria-disabled='true']):\n${unguardedSelectors.join('\n')}`,
    ).toEqual([]);
  });
});
