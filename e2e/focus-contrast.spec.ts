import { expect, test, type Page } from "@playwright/test";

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
    return normalized <= 0.04045
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(colorA: string, colorB: string): number {
  const l1 = relativeLuminance(parseRgb(colorA));
  const l2 = relativeLuminance(parseRgb(colorB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const rejectButton = page.getByRole("button", { name: "Recusar" });
  if (await rejectButton.isVisible().catch(() => false)) {
    await rejectButton.click();
  }
}

test.describe("Semantic focus and non-text contrast accessibility", () => {
  test("search bar displays high-contrast focus ring and active listbox option/pin contrast", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    const searchInput = page.locator('app-m3-search-bar input[role="combobox"]').first();
    await expect(searchInput).toBeVisible();
    await searchInput.focus();

    const searchForm = page.locator("app-m3-search-bar form.terraco-m3-search").first();
    const formStyles = await searchForm.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
        borderColor: style.borderTopColor,
      };
    });

    expect(formStyles.outlineStyle).toBe("solid");
    expect(formStyles.outlineWidth).toBeGreaterThanOrEqual(2);
    expect(contrastRatio(formStyles.outlineColor, "rgb(250, 248, 244)")).toBeGreaterThanOrEqual(3);

    await searchInput.fill("Estoril");
    await page.keyboard.press("ArrowDown");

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
            .some((anim) => anim.playState === "running");
          return (
            !runningTransitions &&
            !style.borderTopColor.startsWith("rgba(") &&
            !style.backgroundColor.startsWith("rgba(")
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
        iconColor: iconStyle?.color ?? "",
        iconBg: iconStyle?.backgroundColor ?? "",
      };
    });

    expect(optionStyles.borderWidth).toBeGreaterThanOrEqual(1);
    expect(contrastRatio(optionStyles.borderColor, "rgb(250, 248, 244)")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(optionStyles.borderColor, optionStyles.bgColor)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(optionStyles.iconColor, optionStyles.iconBg)).toBeGreaterThanOrEqual(3);
  });

  test("launch card cover link displays unclipped inset two-color focus indicator on / and /lancamentos", async ({
    page,
  }) => {
    for (const route of ["/", "/lancamentos"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await dismissConsentIfVisible(page);

      if (route === "/") {
        const launchesSection = page.locator("#lancamentos-selecionados");
        await launchesSection.scrollIntoViewIfNeeded();
      }

      const coverLink = page.locator("app-launch-card a.terraco-focus-inset:visible").first();
      await expect(coverLink).toBeVisible();
      await coverLink.scrollIntoViewIfNeeded();
      await coverLink.focus();

      // Trigger :focus-visible via keyboard navigation (Tab away then Shift+Tab back)
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(coverLink).toBeFocused();

      const focusStyles = await coverLink.evaluate((el) => {
        const style = getComputedStyle(el);
        const afterStyle = getComputedStyle(el, "::after");
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineOffset: parseFloat(style.outlineOffset),
          outlineColor: style.outlineColor,
          afterBoxShadow: afterStyle.boxShadow,
        };
      });

      expect(focusStyles.outlineStyle).toBe("solid");
      expect(focusStyles.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(focusStyles.outlineOffset).toBeLessThan(0);
      expect(contrastRatio(focusStyles.outlineColor, "rgb(250, 248, 244)")).toBeGreaterThanOrEqual(
        3
      );
      expect(focusStyles.afterBoxShadow).toContain("rgb(250, 248, 244)");
      expect(focusStyles.afterBoxShadow).toContain("rgb(28, 27, 25)");
    }
  });

  test("image lightbox renders high-contrast dark-surface focus rings on close, previous, and next buttons", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/lancamentos/prime-view", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    const heroBtn = page.getByRole("button", {
      name: "Abrir galeria de imagens de Prime View",
    });
    await heroBtn.click();

    const dialog = page.locator("dialog.terraco-lightbox-dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("data-focus-surface", "dark");

    const buttons = [
      dialog.getByRole("button", { name: "Fechar galeria" }),
      dialog.getByRole("button", { name: "Imagem anterior" }).first(),
      dialog.getByRole("button", { name: "Próxima imagem" }).first(),
    ];

    for (const btn of buttons) {
      await btn.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(btn).toBeFocused();

      await expect
        .poll(async () => {
          return btn.evaluate((el) => getComputedStyle(el).boxShadow);
        })
        .toContain("rgb(28, 27, 25)");

      const styles = await btn.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor,
        };
      });

      expect(styles.outlineStyle).toBe("solid");
      expect(styles.outlineWidth).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(styles.outlineColor, "rgb(28, 27, 25)")).toBeGreaterThanOrEqual(3);
    }
  });

  test("launch simulator range tracks meet 3:1 non-text contrast against #F3EFE6 surface", async ({
    page,
  }) => {
    await page.goto("/lancamentos/prime-view", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    const simulatorAnchor = page.locator("#simulador").first();
    await simulatorAnchor.scrollIntoViewIfNeeded();

    const simulator = page.locator('[data-testid="launch-simulator"]');
    await expect(simulator).toBeVisible();
    await simulator.scrollIntoViewIfNeeded();

    const directRange = simulator.locator("#simulator-direct-value");
    await expect(directRange).toBeVisible();
    const directBg = await directRange.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(contrastRatio(directBg, "rgb(243, 239, 230)")).toBeGreaterThanOrEqual(3);

    await simulator.locator('[data-testid="simulator-mode-financing"]').click();

    const financingRange = simulator.locator("#simulator-property-value");
    await expect(financingRange).toBeVisible();
    const financingBg = await financingRange.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(contrastRatio(financingBg, "rgb(243, 239, 230)")).toBeGreaterThanOrEqual(3);

    // Verify existing passing focus outline is preserved
    await financingRange.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(financingRange).toBeFocused();
    const rangeOutline = await financingRange.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
      };
    });
    expect(rangeOutline.outlineStyle).toBe("solid");
    expect(rangeOutline.outlineWidth).toBeGreaterThanOrEqual(2);
    expect(contrastRatio(rangeOutline.outlineColor, "rgb(243, 239, 230)")).toBeGreaterThanOrEqual(
      3
    );
  });
});
