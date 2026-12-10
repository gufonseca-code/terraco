import { expect, test } from '@playwright/test';

const REDUCED_MOTION_EXPECTED = {
  '--duration-spring-fast': '0ms',
  '--scale-press': '1',
  '--scale-press-chip': '1',
  '--scale-press-icon': '1',
  '--scale-active-chip': '1',
  '--duration-ui': '0ms',
  '--duration-spring-default': '0ms',
} as const;

const DEFAULT_DURATION_MS_EXPECTED = {
  '--duration-spring-fast': 320,
  '--duration-ui': 200,
  '--duration-spring-default': 420,
} as const;

const DEFAULT_SCALE_EXPECTED = {
  '--scale-press': '0.95',
  '--scale-press-chip': '0.94',
  '--scale-press-icon': '0.94',
  '--scale-active-chip': '1.02',
} as const;

const TOKEN_NAMES = Object.keys(
  REDUCED_MOTION_EXPECTED,
) as (keyof typeof REDUCED_MOTION_EXPECTED)[];

/** Parses a CSS time value (e.g. "320ms", ".32s", "0ms") into milliseconds. */
function parseDurationMs(value: string): number {
  const trimmed = value.trim();
  if (trimmed.endsWith('ms')) {
    return Number.parseFloat(trimmed.slice(0, -2));
  }
  if (trimmed.endsWith('s')) {
    return Math.round(Number.parseFloat(trimmed.slice(0, -1)) * 1000);
  }
  return Number.NaN;
}

test.describe('Reduced-motion root custom properties', () => {
  test('resolves reduced-motion durations to 0ms and press scales to 1 under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const computed = await page.evaluate((names) => {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const result: Record<string, string> = {};
      for (const name of names) {
        result[name] = rootStyle.getPropertyValue(name).trim();
      }
      return result;
    }, TOKEN_NAMES);

    for (const [token, expected] of Object.entries(REDUCED_MOTION_EXPECTED)) {
      expect(
        computed[token],
        `Expected ${token} to resolve to ${expected} under prefers-reduced-motion: reduce`,
      ).toBe(expected);
    }
  });

  test('preserves canonical motion durations and press scales under default motion preferences', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const computed = await page.evaluate((names) => {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const result: Record<string, string> = {};
      for (const name of names) {
        result[name] = rootStyle.getPropertyValue(name).trim();
      }
      return result;
    }, TOKEN_NAMES);

    for (const [token, expectedMs] of Object.entries(DEFAULT_DURATION_MS_EXPECTED)) {
      expect(
        parseDurationMs(computed[token] ?? ''),
        `Expected ${token} (${computed[token]}) to equal ${expectedMs}ms under default motion`,
      ).toBe(expectedMs);
    }

    for (const [token, expected] of Object.entries(DEFAULT_SCALE_EXPECTED)) {
      expect(
        Number.parseFloat(computed[token] ?? ''),
        `Expected ${token} to equal ${expected} under default motion`,
      ).toBeCloseTo(Number.parseFloat(expected), 4);
    }
  });
});

test.describe('Reduced-motion state icons and interactive controls', () => {
  test('renders mobile menu X transform immediately with 0s transition under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const trigger = page.locator('.terraco-nav-menu-trigger');
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const lines = await page.evaluate(() => {
      const top = document.querySelector('.terraco-m3-burger-line--top');
      const bottom = document.querySelector('.terraco-m3-burger-line--bottom');
      if (!top || !bottom) {
        return null;
      }
      const topStyle = window.getComputedStyle(top);
      const bottomStyle = window.getComputedStyle(bottom);
      return {
        topTransform: topStyle.transform,
        topDuration: topStyle.transitionDuration,
        bottomTransform: bottomStyle.transform,
        bottomDuration: bottomStyle.transitionDuration,
      };
    });

    expect(lines).not.toBeNull();
    expect(lines!.topTransform).not.toBe('none');
    expect(lines!.bottomTransform).not.toBe('none');
    expect(lines!.topDuration).toBe('0s');
    expect(lines!.bottomDuration).toBe('0s');
  });

  test('rotates FAQ accordion chevron immediately with 0s transition under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/lancamentos/prime-view', { waitUntil: 'networkidle' });

    const faqTrigger = page.locator('app-faq-accordion button[aria-expanded]').nth(1);
    await faqTrigger.scrollIntoViewIfNeeded();
    await expect(faqTrigger).toHaveAttribute('aria-expanded', 'false');
    await faqTrigger.click();
    await expect(faqTrigger).toHaveAttribute('aria-expanded', 'true');

    const chevron = await faqTrigger.locator('.terraco-m3-accordion-chevron').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        transform: style.transform,
        transitionDuration: style.transitionDuration,
      };
    });

    expect(chevron.transform).not.toBe('none');
    expect(chevron.transitionDuration).toBe('0s');
  });

  test('rotates filter dropdown chevron and disables transitions on options under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/lancamentos', { waitUntil: 'networkidle' });

    const trigger = page.locator('.terraco-dropdown-trigger').first();
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const chevron = await trigger.locator('.terraco-dropdown-chevron').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        transform: style.transform,
        transitionDuration: style.transitionDuration,
      };
    });

    expect(chevron.transform).not.toBe('none');
    expect(chevron.transitionDuration).toBe('0s');

    const option = page.locator('.terraco-dropdown-option').first();
    await expect(option).toBeVisible();
    const optionTransitionProperty = await option.evaluate(
      (el) => window.getComputedStyle(el).transitionProperty,
    );
    expect(optionTransitionProperty).toBe('none');
  });

  test('disables transitions on guarded Tailwind controls under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    const controls = await page.evaluate(() => {
      const selectors = [
        'nav[aria-label="Atalhos de busca em BH"] a',
        '.terraco-logo svg',
        'app-m3-search-bar form > span[aria-hidden="true"]',
        'app-launch-card h2 a, app-launch-card h3 a, app-launch-card h4 a',
      ];
      return selectors.map((selector) => {
        const el = document.querySelector(selector);
        return {
          selector,
          found: Boolean(el),
          transitionProperty: el ? window.getComputedStyle(el).transitionProperty : null,
        };
      });
    });

    for (const item of controls) {
      expect(item.found, `Expected element matching ${item.selector} to exist`).toBe(true);
      expect(
        item.transitionProperty,
        `Expected ${item.selector} to have transitionProperty: none under reduced motion`,
      ).toBe('none');
    }
  });
});
