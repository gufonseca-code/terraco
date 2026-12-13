import { expect, test, type Page } from "@playwright/test";

const CANONICAL_IDS = [
  "lancamentos-selecionados",
  "descoberta-guiada",
  "como-funciona",
] as const;

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const declineButton = page.getByRole("button", { name: "Recusar" });
  if (await declineButton.isVisible({ timeout: 1500 }).catch(() => false)) {
    await declineButton.click();
  }
}

test.describe("Home section anchor IDs and handoff navigation", () => {
  test("initial prerendered HTML contains exactly one element for each canonical ID", async ({
    request,
  }) => {
    const response = await request.get("/");
    expect(response.ok()).toBe(true);
    const html = await response.text();

    for (const id of CANONICAL_IDS) {
      const matches = html.match(new RegExp(`\\bid="${id}"`, "g")) ?? [];
      expect(matches, `Expected exactly one id="${id}" in prerendered HTML`).toHaveLength(1);
    }
  });

  test("intra-page handoff links scroll and hydrate deferred sections without duplicate IDs", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    for (const id of CANONICAL_IDS) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }

    // 1. Clicking "Ver lançamentos" scrolls to #lancamentos-selecionados without navigating to /lancamentos
    await page.getByRole("link", { name: "Ver lançamentos" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.locator("#lancamentos-selecionados").getByRole("heading", {
        name: "Lançamentos selecionados em BH",
      })
    ).toBeVisible();
    await expect(page.locator("#lancamentos-selecionados")).toBeInViewport();

    // 2. Clicking "Descubra pelo seu momento" scrolls to #descoberta-guiada and hydrates GuidedDiscoveryComponent
    await page.getByRole("link", { name: "Descubra pelo seu momento" }).click();
    await expect(
      page.locator("#descoberta-guiada").getByRole("heading", {
        name: "Qual momento combina com você?",
      })
    ).toBeVisible();
    await expect(page.locator("#descoberta-guiada")).toBeInViewport();

    // 3. Clicking "Como funciona o atendimento" scrolls to #como-funciona and hydrates TrustConciergeComponent
    await page.getByRole("link", { name: "Como funciona o atendimento" }).click();
    await expect(
      page.locator("#como-funciona").getByRole("heading", {
        name: "Atendimento claro em BH, no seu ritmo",
      })
    ).toBeVisible();
    await expect(page.locator("#como-funciona")).toBeInViewport();

    // After all @defer blocks hydrate, each canonical ID still appears exactly once
    for (const id of CANONICAL_IDS) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
  });

  test("cross-page /#descoberta-guiada links land on and hydrate Guided Discovery", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const sourceRoutes = [
      "/lancamentos",
      "/bairros/estoril",
      "/lancamentos/prime-view",
    ] as const;

    for (const route of sourceRoutes) {
      await page.goto(route, { waitUntil: "networkidle" });
      await dismissConsentIfVisible(page);

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const guidedLink = page.getByRole("link", {
        name: /Usar descoberta guiada/i,
      });
      await expect(guidedLink).toBeVisible();
      await guidedLink.click();

      await expect(page).toHaveURL(/\/#descoberta-guiada$/);
      await expect(
        page.locator("#descoberta-guiada").getByRole("heading", {
          name: "Qual momento combina com você?",
        })
      ).toBeVisible();
      await expect(page.locator("#descoberta-guiada")).toBeInViewport();
      await expect(page.locator("#descoberta-guiada")).toHaveCount(1);
    }
  });

  test("respects prefers-reduced-motion when jumping to sections", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    await page.getByRole("link", { name: "Ver lançamentos" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.locator("#lancamentos-selecionados").getByRole("heading", {
        name: "Lançamentos selecionados em BH",
      })
    ).toBeVisible();
    await expect(page.locator("#lancamentos-selecionados")).toBeInViewport();
  });
});
