import { expect, test, type Page } from "@playwright/test";

interface LaunchCrossNavSnapshot {
  heroNeighborhoodHref: string | null;
  hasCompararPill: boolean;
  otherLaunchHrefs: string[];
  nextDestinationTitles: string[];
}

interface BairroCrossNavSnapshot {
  otherBairroHrefs: string[];
  nextDestinationTitles: string[];
}

async function collectLaunchCrossNav(page: Page): Promise<LaunchCrossNavSnapshot> {
  const heroLink = page.locator('main a[href="/bairros/estoril"]').first();
  await expect(heroLink).toBeVisible();
  const heroNeighborhoodHref = await heroLink.getAttribute("href");

  const compararPill = page
    .getByRole("navigation", { name: "Seções do empreendimento" })
    .getByRole("link", { name: "Comparar em BH" });
  const hasCompararPill = await compararPill.isVisible();

  const otherSection = page.locator("#outros-lancamentos");
  await otherSection.scrollIntoViewIfNeeded();
  await expect(
    otherSection.getByRole("heading", {
      level: 2,
      name: "Outros lançamentos em BH para comparar",
    })
  ).toBeVisible();
  const otherLaunchHrefs = await otherSection
    .locator('a[href^="/lancamentos/"]')
    .evaluateAll((links) =>
      Array.from(
        new Set(links.map((el) => el.getAttribute("href") ?? "").filter(Boolean))
      ).sort()
    );

  // Scroll to footer to trigger @defer (on viewport) for <app-next-journey>.
  await page.locator("footer").scrollIntoViewIfNeeded();
  const nextJourney = page.locator("app-next-journey");
  await expect(nextJourney).toBeVisible();
  const nextDestinationTitles = await nextJourney
    .locator("h3")
    .allTextContents()
    .then((titles) => titles.map((t) => t.trim()));

  return {
    heroNeighborhoodHref,
    hasCompararPill,
    otherLaunchHrefs,
    nextDestinationTitles,
  };
}

async function collectBairroCrossNav(page: Page): Promise<BairroCrossNavSnapshot> {
  const otherBairrosHeading = page.getByRole("heading", {
    level: 2,
    name: "Explorar outros bairros em Belo Horizonte",
  });
  await otherBairrosHeading.scrollIntoViewIfNeeded();
  await expect(otherBairrosHeading).toBeVisible();

  const otherBairroHrefs = await page
    .locator('#outros-bairros-heading ~ div a[href^="/bairros/"]')
    .or(page.locator('section a.terraco-m3-chip[href^="/bairros/"]'))
    .evaluateAll((links) =>
      Array.from(
        new Set(links.map((el) => el.getAttribute("href") ?? "").filter(Boolean))
      ).sort()
    );

  const nextJourney = page.locator("app-next-journey");
  await nextJourney.scrollIntoViewIfNeeded();
  await expect(nextJourney).toBeVisible();
  const nextDestinationTitles = await nextJourney
    .locator("h3")
    .allTextContents()
    .then((titles) => titles.map((t) => t.trim()));

  return {
    otherBairroHrefs,
    nextDestinationTitles,
  };
}

test.describe("Detail route companion list resolvers & cross-navigation parity", () => {
  test("direct landing on /lancamentos/prime-view matches catalog-driven navigation with zero hydration warnings", async ({
    page,
  }) => {
    const consoleWarnings: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "warning" || msg.type() === "error") {
        consoleWarnings.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    // 1. Direct landing
    await page.goto("/lancamentos/prime-view");
    await expect(
      page.getByRole("heading", { level: 1, name: "Prime View" })
    ).toBeVisible();
    const directSnapshot = await collectLaunchCrossNav(page);

    expect(directSnapshot.heroNeighborhoodHref).toBe("/bairros/estoril");
    expect(directSnapshot.hasCompararPill).toBe(true);
    expect(directSnapshot.otherLaunchHrefs).toHaveLength(3);
    expect(directSnapshot.nextDestinationTitles).toEqual([
      "Guia do bairro Estoril",
      "Todos os lançamentos em BH",
      "Descobrir pelo seu momento",
    ]);

    const hydrationWarnings = consoleWarnings.filter((text) =>
      /NG050|hydration/i.test(text)
    );
    expect(hydrationWarnings).toEqual([]);
    expect(pageErrors).toEqual([]);

    // 2. Catalog-driven navigation
    await page.goto("/lancamentos");
    await expect(
      page.getByRole("heading", { level: 1, name: "Lançamentos" })
    ).toBeVisible();
    await page.getByRole("link", { name: "Prime View", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/lancamentos/prime-view");
    await expect(
      page.getByRole("heading", { level: 1, name: "Prime View" })
    ).toBeVisible();

    const catalogSnapshot = await collectLaunchCrossNav(page);
    expect(directSnapshot).toEqual(catalogSnapshot);
  });

  test("direct landing on /bairros/estoril matches catalog-driven navigation with zero hydration warnings", async ({
    page,
  }) => {
    const consoleWarnings: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "warning" || msg.type() === "error") {
        consoleWarnings.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    // 1. Direct landing
    await page.goto("/bairros/estoril");
    await expect(
      page.getByRole("heading", { level: 1, name: /Estoril/i })
    ).toBeVisible();
    const directSnapshot = await collectBairroCrossNav(page);

    expect(directSnapshot.otherBairroHrefs.length).toBeGreaterThan(0);
    expect(directSnapshot.otherBairroHrefs).not.toContain("/bairros/estoril");
    expect(directSnapshot.nextDestinationTitles).toHaveLength(3);
    expect(directSnapshot.nextDestinationTitles[2]).toMatch(/^Guia do bairro /);

    const hydrationWarnings = consoleWarnings.filter((text) =>
      /NG050|hydration/i.test(text)
    );
    expect(hydrationWarnings).toEqual([]);
    expect(pageErrors).toEqual([]);

    // 2. Catalog-driven navigation
    await page.goto("/bairros");
    await expect(
      page.getByRole("heading", { level: 1, name: /Bairros/i })
    ).toBeVisible();
    await page.locator('main a[href="/bairros/estoril"]').first().click();
    await page.waitForURL((url) => url.pathname === "/bairros/estoril");
    await expect(
      page.getByRole("heading", { level: 1, name: /Estoril/i })
    ).toBeVisible();

    const catalogSnapshot = await collectBairroCrossNav(page);
    expect(directSnapshot).toEqual(catalogSnapshot);
  });

  test("prerendered SSR HTML for detail routes includes cross-navigation links and TransferState list payloads", async ({
    request,
  }) => {
    const launchRes = await request.get("/lancamentos/prime-view");
    expect(launchRes.status()).toBe(200);
    const launchHtml = await launchRes.text();
    expect(launchHtml).toContain('href="/bairros/estoril"');
    expect(launchHtml).toContain("Comparar em BH");
    expect(launchHtml).toContain("Outros lançamentos em BH para comparar");
    expect(launchHtml).toContain("terraco:firestore:launches:list");
    expect(launchHtml).toContain("terraco:firestore:bairros:list");

    const bairroRes = await request.get("/bairros/estoril");
    expect(bairroRes.status()).toBe(200);
    const bairroHtml = await bairroRes.text();
    expect(bairroHtml).toContain("Explorar outros bairros em Belo Horizonte");
    expect(bairroHtml).toContain("Continue sua pesquisa em BH");
    expect(bairroHtml).toContain("Guia do bairro ");
    expect(bairroHtml).toContain("terraco:firestore:launches:list");
    expect(bairroHtml).toContain("terraco:firestore:bairros:list");
  });

  test("direct navigation to unknown launch or neighborhood slug renders 404 with not-found SEO metadata", async ({
    page,
  }) => {
    for (const unknownPath of [
      "/lancamentos/slug-nao-listado",
      "/bairros/bairro-nao-listado",
    ]) {
      const response = await page.goto(unknownPath);
      expect([200, 404]).toContain(response?.status());
      await expect(
        page.getByRole("heading", { level: 1, name: "404" })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          level: 2,
          name: "Esta página não foi encontrada.",
        })
      ).toBeVisible();
      const robots = await page
        .locator('meta[name="robots"]')
        .getAttribute("content");
      expect(robots).toMatch(/noindex/i);
    }
  });
});
