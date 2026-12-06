import { expect, test } from "@playwright/test";

const BLOCKED_MEASUREMENT_PATTERNS = [
  "google-analytics.com",
  "googletagmanager.com",
  "facebook.com/tr",
  "connect.facebook.net",
];

test.describe("LGPD consent banner & privacy policy", () => {
  test("shows banner on first visit and makes no third-party measurement requests before consent", async ({
    page,
  }) => {
    const measurementRequests: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (BLOCKED_MEASUREMENT_PATTERNS.some((pattern) => url.includes(pattern))) {
        measurementRequests.push(url);
      }
    });

    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();
    await expect(
      banner.getByRole("heading", { name: "Seus dados, sua escolha" })
    ).toBeVisible();
    await expect(
      banner.getByRole("link", { name: "Política de Privacidade" })
    ).toHaveAttribute("href", "/privacidade");
    await expect(banner.getByRole("button", { name: "Aceitar" })).toBeVisible();
    await expect(banner.getByRole("button", { name: "Recusar" })).toBeVisible();

    expect(measurementRequests).toEqual([]);
  });

  test("Accept persists consent in localStorage and hides banner on reload", async ({
    page,
  }) => {
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    await banner.getByRole("button", { name: "Aceitar" }).click();
    await expect(banner).toBeHidden();

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem("terraco-consent");
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: "accepted" });
    expect(typeof stored?.timestamp).toBe("string");

    await page.reload();
    await expect(banner).toBeHidden();
  });

  test("Refuse persists consent in localStorage and hides banner on reload", async ({
    page,
  }) => {
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    await banner.getByRole("button", { name: "Recusar" }).click();
    await expect(banner).toBeHidden();

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem("terraco-consent");
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: "declined" });
    expect(typeof stored?.timestamp).toBe("string");

    await page.reload();
    await expect(banner).toBeHidden();
  });

  test("Closing with X or Escape dismisses for the session without persisting", async ({
    page,
  }) => {
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    await banner
      .getByRole("button", { name: "Fechar aviso de cookies" })
      .click();
    await expect(banner).toBeHidden();

    const storedAfterClose = await page.evaluate(() =>
      window.localStorage.getItem("terraco-consent")
    );
    expect(storedAfterClose).toBeNull();

    await page.reload();
    await expect(banner).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(banner).toBeHidden();

    const storedAfterEsc = await page.evaluate(() =>
      window.localStorage.getItem("terraco-consent")
    );
    expect(storedAfterEsc).toBeNull();
  });

  test("Footer Cookies link reopens the banner after a choice was made", async ({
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
    await cookiesButton.click();

    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Aceitar" }).click();
    await expect(banner).toBeHidden();

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem("terraco-consent");
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: "accepted" });
  });

  test("Privacy policy page displays updated LGPD content", async ({ page }) => {
    await page.goto("/privacidade");

    await expect(
      page.getByRole("heading", { name: "Política de Privacidade", level: 1 })
    ).toBeVisible();
    await expect(page.getByText("Atualizada em dezembro de 2026")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "1. O que coletamos e para quê" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "5. Seus direitos (LGPD, art. 18)" })
    ).toBeVisible();
  });
});
