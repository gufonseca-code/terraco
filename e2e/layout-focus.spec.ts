import { expect, test } from "@playwright/test";

const SKIP_LINK_ROUTES = [
  "/",
  "/lancamentos",
  "/lancamentos/prime-view",
  "/bairros",
  "/bairros/estoril",
  "/privacidade",
  "/termos",
  "/not-found",
] as const;

test.describe("Main landmark IDs and layout focus management", () => {
  test("first-load consent banner stays visible without stealing focus from document.body", async ({
    page,
  }) => {
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    const activeTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(activeTag).toBe("BODY");

    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(skipLink).toBeFocused();
  });

  test("skip-link moves focus to main#main-content across all routes", async ({
    page,
  }) => {
    for (const route of SKIP_LINK_ROUTES) {
      await page.goto(route);

      const main = page.locator("main#main-content");
      await expect(main).toHaveCount(1);
      await expect(main).toHaveAttribute("tabindex", "-1");

      await page.keyboard.press("Tab");
      const skipLink = page.getByRole("link", { name: "Pular para o conteúdo" });
      await expect(skipLink).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(main).toBeFocused();
      expect(new URL(page.url()).pathname).toBe(route);
    }
  });

  test("footer Cookies button focuses reopened consent banner and restores focus on Accept, Decline, X, and Escape", async ({
    page,
  }) => {
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Recusar" }).click();
    await expect(banner).toBeHidden();

    const cookiesButton = page
      .locator("footer")
      .getByRole("button", { name: "Cookies" });
    await cookiesButton.scrollIntoViewIfNeeded();

    const reopenedBanner = page.getByRole("region", {
      name: "Preferências de cookies",
    });

    // 1. Accept
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner.getByRole("button", { name: "Aceitar" }).click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 2. Decline
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner.getByRole("button", { name: "Recusar" }).click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 3. Dismiss via X
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner
      .getByRole("button", { name: "Fechar preferências de cookies" })
      .click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 4. Dismiss via Escape
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();
  });

  test("mobile navigation drawer focuses first link, wraps Tab traversal, and restores focus on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/bairros");

    const menuToggle = page.getByRole("button", {
      name: "Abrir menu de navegação",
    });
    await expect(menuToggle).toBeVisible();
    await menuToggle.click();

    const dialog = page.locator("#navbar-mobile-sheet");
    await expect(dialog).toBeVisible();

    const inicioLink = dialog.getByRole("link", { name: "Início" });
    const lancamentosLink = dialog.getByRole("link", { name: "Lançamentos" });
    const bairrosLink = dialog.getByRole("link", { name: "Bairros" });
    const contatoLink = dialog.getByRole("link", { name: "Contato" });

    await expect(inicioLink).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(lancamentosLink).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(bairrosLink).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(contatoLink).toBeFocused();

    // Tab wraps back to first link
    await page.keyboard.press("Tab");
    await expect(inicioLink).toBeFocused();

    // Shift+Tab wraps back to last link
    await page.keyboard.press("Shift+Tab");
    await expect(contatoLink).toBeFocused();

    // Escape closes drawer and restores focus to menu toggle button
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Abrir menu de navegação" })
    ).toBeFocused();
  });
});
