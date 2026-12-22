import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { dismissConsentIfVisible } from './helpers/consent';

function parseRgb(color: string): [number, number, number] {
  const match = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!match) {
    throw new Error(`Unable to parse RGB color: ${color}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [R, G, B] = [r, g, b].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(colorA: string, colorB: string): number {
  const l1 = relativeLuminance(parseRgb(colorA));
  const l2 = relativeLuminance(parseRgb(colorB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test.describe('Semantic focus and non-text contrast accessibility', () => {
  test('search bar displays high-contrast focus ring and active listbox option/pin contrast', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await dismissConsentIfVisible(page);

    const searchInput = page.locator('app-m3-search-bar input[role="combobox"]').first();
    await expect(searchInput).toBeVisible();
    await searchInput.focus();

    const searchForm = page.locator('app-m3-search-bar form.terraco-m3-search').first();
    const formStyles = await searchForm.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
        borderColor: style.borderTopColor,
      };
    });

    expect(formStyles.outlineStyle).toBe('solid');
    expect(formStyles.outlineWidth).toBeGreaterThanOrEqual(2);
    expect(contrastRatio(formStyles.outlineColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);

    await searchInput.fill('Estoril');
    await page.keyboard.press('ArrowDown');

    const activeOption = page
      .locator('app-m3-search-bar [role="option"][aria-selected="true"]')
      .first();
    await expect(activeOption).toBeVisible();

    // Wait for the active option's 150ms transition-colors animation to settle from transparent.
    await expect
      .poll(async () => {
        return activeOption.evaluate((el) => {
          const style = getComputedStyle(el);
          const runningTransitions = el
            .getAnimations({ subtree: true })
            .some((anim) => anim.playState === 'running');
          return (
            !runningTransitions &&
            !style.borderTopColor.startsWith('rgba(') &&
            !style.backgroundColor.startsWith('rgba(')
          );
        });
      })
      .toBe(true);

    const optionStyles = await activeOption.evaluate((el) => {
      const style = getComputedStyle(el);
      const iconBox = el.querySelector("span[aria-hidden='true']");
      const iconStyle = iconBox ? getComputedStyle(iconBox) : null;
      return {
        borderColor: style.borderTopColor,
        borderWidth: parseFloat(style.borderTopWidth),
        bgColor: style.backgroundColor,
        iconColor: iconStyle?.color ?? '',
        iconBg: iconStyle?.backgroundColor ?? '',
      };
    });

    expect(optionStyles.borderWidth).toBeGreaterThanOrEqual(1);
    expect(contrastRatio(optionStyles.borderColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(optionStyles.borderColor, optionStyles.bgColor)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(optionStyles.iconColor, optionStyles.iconBg)).toBeGreaterThanOrEqual(3);
  });

  test('search bar exposes valid ARIA listbox hierarchy and conditional aria-controls on / and /lancamentos', async ({
    page,
  }) => {
    for (const route of ['/', '/lancamentos']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await dismissConsentIfVisible(page);

      const searchBar = page.locator('app-m3-search-bar').first();
      const searchInput = searchBar.locator('input[role="combobox"]');
      await expect(searchInput).toBeVisible();

      // Closed state: aria-controls must not reference an unmounted listbox
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');
      expect(await searchInput.getAttribute('aria-controls')).toBeNull();

      // Open autocomplete dropdown with query "e"
      await searchInput.focus();
      await searchInput.fill('e');
      await expect(searchInput).toHaveAttribute('aria-expanded', 'true');

      const listboxId = await searchInput.getAttribute('aria-controls');
      expect(listboxId).toBeTruthy();

      const listbox = page.locator(`#${listboxId}[role="listbox"]`);
      await expect(listbox).toBeVisible();

      const hierarchy = await listbox.evaluate((el) => {
        const listWrappers = el.querySelectorAll('ul, li').length;
        const groups = Array.from(el.querySelectorAll('[role="group"]'));
        const options = Array.from(el.querySelectorAll('[role="option"]'));
        return {
          listWrappers,
          groupCount: groups.length,
          optionCount: options.length,
          allGroupsDirectChildren: groups.every((group) => group.parentElement === el),
          allOptionsDirectGroupChildren: options.every(
            (option) =>
              option.parentElement?.getAttribute('role') === 'group' &&
              option.parentElement?.parentElement === el,
          ),
        };
      });

      expect(hierarchy.listWrappers).toBe(0);
      expect(hierarchy.groupCount).toBeGreaterThan(0);
      expect(hierarchy.optionCount).toBeGreaterThan(0);
      expect(hierarchy.allGroupsDirectChildren).toBe(true);
      expect(hierarchy.allOptionsDirectGroupChildren).toBe(true);

      const axeResults = await new AxeBuilder({ page })
        .include('app-m3-search-bar')
        .withRules(['aria-required-children', 'aria-required-parent', 'list'])
        .analyze();
      expect(axeResults.violations).toEqual([]);

      // Escape dismisses dropdown and removes aria-controls
      await page.keyboard.press('Escape');
      await expect(searchInput).toHaveAttribute('aria-expanded', 'false');
      expect(await searchInput.getAttribute('aria-controls')).toBeNull();
    }
  });

  test('launch cards expose three tab stops with high-contrast heading link focus and non-navigating favorite toggle on / and /lancamentos', async ({
    page,
  }) => {
    for (const route of ['/', '/lancamentos']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await dismissConsentIfVisible(page);

      if (route === '/') {
        const launchesSection = page.locator('#lancamentos-selecionados');
        await launchesSection.scrollIntoViewIfNeeded();
      }

      const card = page.locator('app-launch-card:visible').first();
      await expect(card).toBeVisible();
      await card.scrollIntoViewIfNeeded();

      // Exactly 3 tab stops per card: 1 heading link + 1 share button + 1 favorite button
      await expect(card.locator('a')).toHaveCount(1);
      await expect(card.locator('button')).toHaveCount(2);
      await expect(card.locator('app-share-button button')).toHaveCount(1);
      await expect(card.locator('app-favorite-button button')).toHaveCount(1);

      const headingLink = card.locator('a').first();
      await headingLink.focus();

      // Trigger :focus-visible via keyboard navigation (Tab away then Shift+Tab back)
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(headingLink).toBeFocused();

      const focusStyles = await headingLink.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor,
        };
      });

      expect(focusStyles.outlineStyle).toBe('solid');
      expect(focusStyles.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(focusStyles.outlineColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(
        3,
      );

      // Clicking the favorite button above the stretched link must not navigate away
      const favoriteBtn = card.locator('app-favorite-button button').first();
      const beforeUrl = page.url();
      await favoriteBtn.click();
      await expect(favoriteBtn).toHaveAttribute('aria-pressed', 'true');
      expect(page.url()).toBe(beforeUrl);
      await favoriteBtn.click();
      await expect(favoriteBtn).toHaveAttribute('aria-pressed', 'false');
    }
  });

  test('image lightbox renders high-contrast dark-surface focus rings on close, previous, and next buttons', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/lancamentos/prime-view', { waitUntil: 'networkidle' });
    await dismissConsentIfVisible(page);

    const heroBtn = page.getByRole('button', {
      name: 'Abrir galeria de imagens de Prime View',
    });
    await heroBtn.click();

    const dialog = page.locator('dialog.terraco-lightbox-dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('data-focus-surface', 'dark');

    const buttons = [
      dialog.getByRole('button', { name: 'Fechar galeria' }),
      dialog.getByRole('button', { name: 'Imagem anterior' }).first(),
      dialog.getByRole('button', { name: 'Próxima imagem' }).first(),
    ];

    for (const btn of buttons) {
      await btn.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(btn).toBeFocused();

      await expect
        .poll(async () => {
          return btn.evaluate((el) => getComputedStyle(el).boxShadow);
        })
        .toContain('rgb(28, 27, 25)');

      const styles = await btn.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor,
        };
      });

      expect(styles.outlineStyle).toBe('solid');
      expect(styles.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(styles.outlineColor, 'rgb(28, 27, 25)')).toBeGreaterThanOrEqual(3);
    }
  });

  test('resting search bar achieves >= 3:1 border contrast and >= 4.5:1 text contrast on / and /lancamentos', async ({
    page,
  }) => {
    for (const route of ['/', '/lancamentos']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await dismissConsentIfVisible(page);

      const searchForm = page.locator('app-m3-search-bar form.terraco-m3-search').first();
      const searchInput = searchForm.locator('input[role="combobox"]');
      await expect(searchForm).toBeVisible();

      const styles = await searchForm.evaluate((el) => {
        const formStyle = getComputedStyle(el);
        const input = el.querySelector('input[role="combobox"]');
        const inputStyle = input ? getComputedStyle(input) : null;
        return {
          borderColor: formStyle.borderTopColor,
          borderWidth: parseFloat(formStyle.borderTopWidth),
          bgColor: formStyle.backgroundColor,
          textColor: inputStyle?.color ?? '',
        };
      });

      expect(styles.borderWidth).toBeGreaterThanOrEqual(1);
      expect(contrastRatio(styles.borderColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(styles.textColor, styles.bgColor)).toBeGreaterThanOrEqual(4.5);
      await expect(searchInput).toBeVisible();
    }
  });

  test('all five catalog dropdown triggers achieve >= 3:1 resting border contrast, >= 4.5:1 text contrast, and visible keyboard focus outlines', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/lancamentos', { waitUntil: 'networkidle' });
    await dismissConsentIfVisible(page);

    const triggers = page.locator('button.terraco-dropdown-trigger');
    await expect(triggers).toHaveCount(5);

    const count = await triggers.count();
    for (let i = 0; i < count; i++) {
      const trigger = triggers.nth(i);
      await expect(trigger).toBeVisible();

      const resting = await trigger.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          borderColor: style.borderTopColor,
          borderWidth: parseFloat(style.borderTopWidth),
          bgColor: style.backgroundColor,
          textColor: style.color,
        };
      });

      expect(resting.borderWidth).toBeGreaterThanOrEqual(1);
      expect(contrastRatio(resting.borderColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(resting.borderColor, resting.bgColor)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(resting.textColor, resting.bgColor)).toBeGreaterThanOrEqual(4.5);

      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(trigger).toBeFocused();

      const focused = await trigger.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor,
        };
      });

      expect(focused.outlineStyle).toBe('solid');
      expect(focused.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(focused.outlineColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
    }
  });

  test('cookie consent Recusar and Aceitar buttons achieve >= 3:1 boundary contrast, >= 4.5:1 text contrast, and visible keyboard focus outlines', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const declineButton = page.getByRole('button', { name: 'Recusar' });
    const acceptButton = page.getByRole('button', { name: 'Aceitar' });
    await expect(declineButton).toBeVisible();
    await expect(acceptButton).toBeVisible();

    for (const { button, kind } of [
      { button: declineButton, kind: 'outline' as const },
      { button: acceptButton, kind: 'filled' as const },
    ]) {
      const resting = await button.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          borderColor: style.borderTopColor,
          borderWidth: parseFloat(style.borderTopWidth),
          bgColor: style.backgroundColor,
          textColor: style.color,
        };
      });

      if (kind === 'outline') {
        expect(resting.borderWidth).toBeGreaterThanOrEqual(1);
        expect(contrastRatio(resting.borderColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(resting.borderColor, resting.bgColor)).toBeGreaterThanOrEqual(3);
      } else {
        expect(contrastRatio(resting.bgColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(resting.textColor, resting.bgColor)).toBeGreaterThanOrEqual(4.5);

      await button.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(button).toBeFocused();

      const focused = await button.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor,
        };
      });

      expect(focused.outlineStyle).toBe('solid');
      expect(focused.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(focused.outlineColor, 'rgb(250, 248, 244)')).toBeGreaterThanOrEqual(3);
    }
  });
});
