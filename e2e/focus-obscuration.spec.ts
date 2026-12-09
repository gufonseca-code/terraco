import { expect, test, type Page } from "@playwright/test";

interface ObscurationViolation {
  readonly step: number;
  readonly direction: "forward" | "reverse";
  readonly tag: string;
  readonly text: string;
  readonly overlay: string;
  readonly overlapPx: number;
}

/**
 * Checks whether the currently focused element (if outside overlays and dialogs)
 * is partially or completely obscured by any visible sticky/fixed overlay.
 */
async function measureActiveElementObscuration(
  page: Page
): Promise<Omit<ObscurationViolation, "step" | "direction"> | null> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      active === document.body ||
      active === document.documentElement
    ) {
      return null;
    }

    if (active.closest("dialog[open]")) {
      return null;
    }

    const overlaySelectors: ReadonlyArray<{ name: string; selector: string }> = [
      { name: "navbar", selector: 'header[data-testid="site-header"]' },
      {
        name: "section-nav",
        selector: 'nav[aria-label="Seções do empreendimento"]',
      },
      {
        name: "consent-banner",
        selector: 'section[aria-labelledby="consent-banner-title"]',
      },
      {
        name: "favorites-tray",
        selector: 'aside[aria-label="Lançamentos salvos"]',
      },
    ];

    // If focus is inside one of the overlays itself, skip self-obscuration checks.
    for (const item of overlaySelectors) {
      const overlayEl = document.querySelector<HTMLElement>(item.selector);
      if (overlayEl && overlayEl.contains(active)) {
        return null;
      }
    }

    const rect = active.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }

    for (const item of overlaySelectors) {
      const overlayEl = document.querySelector<HTMLElement>(item.selector);
      if (!overlayEl) {
        continue;
      }
      const style = window.getComputedStyle(overlayEl);
      if (style.display === "none" || style.visibility === "hidden") {
        continue;
      }

      const overlayRect = overlayEl.getBoundingClientRect();
      if (overlayRect.width === 0 || overlayRect.height === 0) {
        continue;
      }

      const horizontalOverlap =
        Math.min(rect.right, overlayRect.right) -
        Math.max(rect.left, overlayRect.left);
      const verticalOverlap =
        Math.min(rect.bottom, overlayRect.bottom) -
        Math.max(rect.top, overlayRect.top);

      // Treat > 1px overlap in both axes as focus obscuration (WCAG 2.4.12 Enhanced).
      if (horizontalOverlap > 1 && verticalOverlap > 1) {
        return {
          tag: active.tagName.toLowerCase(),
          text: (
            active.getAttribute("aria-label") ||
            active.textContent ||
            ""
          )
            .trim()
            .slice(0, 60),
          overlay: item.name,
          overlapPx: Math.round(verticalOverlap),
        };
      }
    }

    return null;
  });
}

async function runKeyboardSweep(
  page: Page,
  direction: "forward" | "reverse",
  maxSteps: number
): Promise<ObscurationViolation[]> {
  const violations: ObscurationViolation[] = [];
  const key = direction === "forward" ? "Tab" : "Shift+Tab";

  for (let step = 1; step <= maxSteps; step++) {
    await page.keyboard.press(key);
    // Wait two animation frames so native focus-scroll and ViewportInsetsService rAF safeguard settle.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    );

    const violation = await measureActiveElementObscuration(page);
    if (violation) {
      violations.push({ step, direction, ...violation });
    }
  }

  return violations;
}

const VIEWPORTS = [
  { label: "desktop 1280x800", width: 1280, height: 800 },
  { label: "mobile 390x844", width: 390, height: 844 },
] as const;

test.describe("Dynamic scroll-padding & focus-not-obscured (WCAG 2.4.11 / 2.4.12)", () => {
  for (const vp of VIEWPORTS) {
    test(`zero obscured controls during Tab and Shift+Tab sweeps on /lancamentos/prime-view (${vp.label})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/lancamentos/prime-view");

      // Wait for consent banner to open on first visit.
      const consentBanner = page.getByRole("region", {
        name: "Seus dados, sua escolha",
      });
      await expect(consentBanner).toBeVisible();

      // Save the launch so FavoritesTrayComponent is ALSO open simultaneously.
      const saveButton = page
        .getByRole("button", { name: /Salvar .* nos favoritos|Salvar/i })
        .first();
      await saveButton.click();

      const favoritesTray = page.locator(
        'aside[aria-label="Lançamentos salvos"]'
      );
      await expect(favoritesTray).toBeVisible();

      // Verify stacked bottom overlays do not overlap each other.
      const [bannerBox, trayBox] = await Promise.all([
        consentBanner.boundingBox(),
        favoritesTray.boundingBox(),
      ]);
      expect(bannerBox).not.toBeNull();
      expect(trayBox).not.toBeNull();
      expect(trayBox!.y + trayBox!.height).toBeLessThanOrEqual(
        bannerBox!.y + 1
      );

      // Start forward Tab sweep from the top of the page.
      await page.evaluate(() => window.scrollTo(0, 0));
      const firstHeaderLink = page
        .locator('header[data-testid="site-header"] a')
        .first();
      await firstHeaderLink.focus();

      const forwardViolations = await runKeyboardSweep(page, "forward", 55);
      expect(
        forwardViolations,
        `Forward Tab violations on ${vp.label}: ${JSON.stringify(forwardViolations)}`
      ).toEqual([]);

      // Start reverse Shift+Tab sweep from the last footer interactive control.
      // Scrolling directly to the footer triggers @defer (on viewport) hydration of the
      // "Continue sua pesquisa" section right above <footer>; wait for it to settle so
      // its expansion does not shift the focused control after focus().
      const footerControls = page.locator("footer a, footer button");
      const lastFooterControl = footerControls.last();
      await lastFooterControl.scrollIntoViewIfNeeded();
      await expect(
        page.getByRole("heading", { name: "Continue sua pesquisa" })
      ).toBeVisible();
      await lastFooterControl.scrollIntoViewIfNeeded();
      await lastFooterControl.focus();
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      );

      const footerStartViolation = await measureActiveElementObscuration(page);
      expect(footerStartViolation).toBeNull();

      const reverseViolations = await runKeyboardSweep(page, "reverse", 55);
      expect(
        reverseViolations,
        `Reverse Shift+Tab violations on ${vp.label}: ${JSON.stringify(reverseViolations)}`
      ).toEqual([]);
    });
  }

  test("footer links remain fully visible above stacked overlays, section chips align cleanly, and dismissing overlays resets bottom inset to 0px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/lancamentos/prime-view");

    const consentBanner = page.getByRole("region", {
      name: "Seus dados, sua escolha",
    });
    await expect(consentBanner).toBeVisible();

    const saveButton = page
      .getByRole("button", { name: /Salvar .* nos favoritos|Salvar/i })
      .first();
    await saveButton.click();

    const favoritesTray = page.locator(
      'aside[aria-label="Lançamentos salvos"]'
    );
    await expect(favoritesTray).toBeVisible();

    // 1. Clicking sticky section chips scrolls target section headings cleanly below stacked top bars.
    const sectionNav = page.locator(
      'nav[aria-label="Seções do empreendimento"]'
    );
    for (const chipName of ["Sobre", "Plantas", "Galeria"]) {
      const chip = sectionNav.getByRole("link", { name: chipName });
      const sectionId = await chip.getAttribute("data-section-id");
      expect(sectionId).toBeTruthy();
      await chip.click();

      await expect
        .poll(async () =>
          page.evaluate((id) => {
            const header = document.querySelector<HTMLElement>(
              'header[data-testid="site-header"]'
            );
            const nav = document.querySelector<HTMLElement>(
              'nav[aria-label="Seções do empreendimento"]'
            );
            const target = document.getElementById(id);
            const topBarBottom = Math.max(
              header?.getBoundingClientRect().bottom ?? 0,
              nav?.getBoundingClientRect().bottom ?? 0
            );
            const targetTop = target?.getBoundingClientRect().top ?? 0;
            return targetTop >= topBarBottom - 1;
          }, sectionId!)
        )
        .toBe(true);
    }

    // 2. Footer links (Privacidade, Termos, Cookies, neighborhood guides) stay visible above overlays.
    for (const label of ["Estoril", "Privacidade", "Termos", "Cookies"]) {
      const control = page
        .locator("footer")
        .locator(`a:has-text("${label}"), button:has-text("${label}")`)
        .first();
      await control.focus();
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      );
      const violation = await measureActiveElementObscuration(page);
      expect(violation, `Footer control "${label}" was obscured`).toBeNull();
    }

    // 3. Dismissing ConsentBannerComponent and clearing FavoritesTrayComponent resets --terraco-bottom-inset to 0px.
    const bottomInsetBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--terraco-bottom-inset")
        .trim()
    );
    expect(Number.parseFloat(bottomInsetBefore)).toBeGreaterThan(100);

    await consentBanner.getByRole("button", { name: "Recusar" }).click();
    await expect(consentBanner).toBeHidden();

    const bottomInsetAfterConsent = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--terraco-bottom-inset")
        .trim()
    );
    expect(Number.parseFloat(bottomInsetAfterConsent)).toBeGreaterThan(0);
    expect(Number.parseFloat(bottomInsetAfterConsent)).toBeLessThan(
      Number.parseFloat(bottomInsetBefore)
    );

    await favoritesTray.getByRole("button", { name: /Limpar/i }).click();
    await expect(favoritesTray).toBeHidden();

    await expect
      .poll(async () =>
        page.evaluate(() => ({
          bottomVar: document.documentElement.style.getPropertyValue(
            "--terraco-bottom-inset"
          ),
          bodyPaddingBottom: getComputedStyle(document.body).paddingBottom,
        }))
      )
      .toEqual({
        bottomVar: "0px",
        bodyPaddingBottom: "0px",
      });
  });
});
