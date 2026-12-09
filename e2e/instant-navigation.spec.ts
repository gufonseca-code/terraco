import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

declare global {
  interface Window {
    __terracoSpaMarker?: boolean;
  }
}

/**
 * Angular-native instant navigation & prerendered shell verification helper.
 * - For initial hard loads (`options?.baseURL` provided): verifies that Angular SSR/Prerendering
 *   renders the static shell and route content immediately with zero loading skeletons and zero page errors.
 * - For client-side SPA navigations (`options?.baseURL` omitted): sets a window marker before the navigation
 *   action and asserts that Angular Router transitions in-place without a full document reload, with zero
 *   loading skeletons and zero runtime errors.
 */
async function instant(
  page: Page,
  action: () => Promise<void>,
  options?: { baseURL?: string }
): Promise<void> {
  const pageErrors: string[] = [];
  const onPageError = (error: Error) => {
    pageErrors.push(error.message);
  };
  page.on("pageerror", onPageError);

  try {
    if (!options?.baseURL) {
      await page.evaluate(() => {
        window.__terracoSpaMarker = true;
      });
    }

    await action();

    if (!options?.baseURL) {
      const spaMarkerPreserved = await page.evaluate(
        () => window.__terracoSpaMarker === true
      );
      expect(spaMarkerPreserved).toBe(true);
    }

    await expect(page.getByLabel("Carregando lançamento")).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    page.off("pageerror", onPageError);
  }
}

test.describe("Instant navigation", () => {
  test("renders / static shell immediately on initial load", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/");
        await expect(page.getByTestId("site-header")).toBeVisible();
        await expect(
          page
            .getByTestId("site-header")
            .getByRole("link", { name: "Terraço, página inicial" })
        ).toBeVisible();
        await expect(page.getByTestId("site-navbar")).toBeVisible();
        await expect(
          page
            .getByTestId("site-navbar")
            .getByRole("link", { name: "Lançamentos", exact: true })
        ).toBeVisible();
        await expect(
          page.getByRole("combobox", { name: "Buscar por bairro ou lançamento" })
        ).toBeVisible();
      },
      { baseURL }
    );
  });

  test("renders /lancamentos static shell immediately on initial load", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos");
        await expect(page.getByTestId("site-header")).toBeVisible();
        await expect(
          page
            .getByTestId("site-header")
            .getByRole("link", { name: "Terraço, página inicial" })
        ).toBeVisible();
        await expect(page.getByTestId("site-navbar")).toBeVisible();
        await expect(
          page
            .getByTestId("site-navbar")
            .getByRole("link", { name: "Lançamentos", exact: true })
        ).toHaveAttribute("aria-current", "page");
        await expect(
          page.getByTestId("lancamentos-cover-image")
        ).toHaveCount(4);
        await expect(
          page.getByTestId("lancamentos-cover-image").first()
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { level: 1, name: "Lançamentos" })
        ).toBeVisible();
        await expect(
          page.getByRole("heading", { level: 2, name: "Prime View" })
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Conhecer lançamento" }).first()
        ).toBeVisible();
      },
      { baseURL }
    );
  });

  test("renders prerendered /lancamentos/prime-view immediately on initial load", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/prime-view");
        await expect(page.getByTestId("site-header")).toBeVisible();
        await expect(
          page
            .getByTestId("site-header")
            .getByRole("link", { name: "Terraço, página inicial" })
        ).toBeVisible();
        await expect(page.getByTestId("site-navbar")).toBeVisible();
        await expect(
          page
            .getByTestId("site-navbar")
            .getByRole("link", { name: "Lançamentos", exact: true })
        ).toHaveAttribute("aria-current", "page");
        await expect(page.getByTestId("launch-hero-image")).toBeVisible();
        await expect(
          page.getByRole("heading", { level: 1, name: "Prime View" })
        ).toBeVisible();
        await expect(
          page.getByText("Estoril, Belo Horizonte - MG", { exact: true })
        ).toBeVisible();
        await expect(
          page
            .getByLabel("Navegação estrutural")
            .getByRole("link", { name: "Lançamentos" })
        ).toBeVisible();
      },
      { baseURL }
    );
  });

  test("renders not-found on unknown /lancamentos/[slug]", async ({ page }) => {
    const response = await page.goto("/lancamentos/slug-nao-listado");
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
  });

  test("navigates instantly from / to /lancamentos", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    await instant(page, async () => {
      await page
        .getByRole("navigation", { name: "Navegação principal" })
        .getByRole("link", { name: "Lançamentos" })
        .click();
      await page.waitForURL((url) => url.pathname === "/lancamentos");
      await expect(
        page.getByRole("heading", { level: 1, name: "Lançamentos" })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 2, name: "Prime View" })
      ).toBeVisible();
    });
  });

  test("prefetches product title when navigating from /lancamentos CTA link to /lancamentos/prime-view", async ({
    page,
  }) => {
    await page.goto("/lancamentos", { waitUntil: "networkidle" });
    const link = page
      .getByRole("link", {
        name: "Conhecer lançamento Prime View",
        exact: true,
      })
      .first();
    await expect(link).toBeVisible();

    await instant(page, async () => {
      await link.click();
      await page.waitForURL(
        (url) => url.pathname === "/lancamentos/prime-view"
      );
      await expect(
        page.getByRole("link", { name: "Terraço, página inicial" }).first()
      ).toBeVisible();
      await expect(
        page.getByRole("contentinfo").getByText("Belo Horizonte, MG")
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Prime View" })
      ).toBeVisible();
      await expect(page.getByLabel("Carregando lançamento")).toHaveCount(0);
    });
  });

  test("prefetches product title when navigating from /lancamentos title link to /lancamentos/prime-view", async ({
    page,
  }) => {
    await page.goto("/lancamentos", { waitUntil: "networkidle" });
    const link = page.getByRole("link", {
      name: "Prime View",
      exact: true,
    });
    await expect(link).toBeVisible();

    await instant(page, async () => {
      await link.click();
      await page.waitForURL(
        (url) => url.pathname === "/lancamentos/prime-view"
      );
      await expect(
        page.getByRole("link", { name: "Terraço, página inicial" }).first()
      ).toBeVisible();
      await expect(
        page.getByRole("contentinfo").getByText("Belo Horizonte, MG")
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Prime View" })
      ).toBeVisible();
      await expect(page.getByLabel("Carregando lançamento")).toHaveCount(0);
    });
  });

  test("prefetches product title when navigating from /lancamentos image link to /lancamentos/prime-view", async ({
    page,
  }) => {
    await page.goto("/lancamentos", { waitUntil: "networkidle" });
    const link = page.getByRole("link", {
      name: "Conhecer Prime View",
      exact: true,
    });
    await expect(link).toBeVisible();

    await instant(page, async () => {
      await link.click();
      await page.waitForURL(
        (url) => url.pathname === "/lancamentos/prime-view"
      );
      await expect(
        page.getByRole("link", { name: "Terraço, página inicial" }).first()
      ).toBeVisible();
      await expect(
        page.getByRole("contentinfo").getByText("Belo Horizonte, MG")
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Prime View" })
      ).toBeVisible();
      await expect(page.getByLabel("Carregando lançamento")).toHaveCount(0);
    });
  });

  test("navigates instantly from /lancamentos/prime-view back to /lancamentos", async ({
    page,
  }) => {
    await page.goto("/lancamentos/prime-view", {
      waitUntil: "networkidle",
    });

    await instant(page, async () => {
      await page
        .getByLabel("Navegação estrutural")
        .getByRole("link", { name: "Lançamentos" })
        .click();
      await page.waitForURL((url) => url.pathname === "/lancamentos");
      await expect(
        page.getByRole("heading", { level: 1, name: "Lançamentos" })
      ).toBeVisible();
    });
  });

  test("serves prerendered SSR HTML and SEO metadata for routes, robots.txt, and sitemap.xml", async ({
    request,
  }) => {
    const homeRes = await request.get("/");
    expect(homeRes.status()).toBe(200);
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain(
      "<title>Terraço — Lançamentos Imobiliários em Belo Horizonte</title>"
    );
    expect(homeHtml).toContain('property="og:title"');
    expect(homeHtml).toContain("Seu próximo canto, sem burocracia.");

    const lancamentosRes = await request.get("/lancamentos");
    expect(lancamentosRes.status()).toBe(200);
    const lancamentosHtml = await lancamentosRes.text();
    expect(lancamentosHtml).toMatch(/<title>.*Terraço.*<\/title>/);
    expect(lancamentosHtml).toContain('property="og:title"');
    expect(lancamentosHtml).toContain("Prime View");

    const detailRes = await request.get("/lancamentos/prime-view");
    expect(detailRes.status()).toBe(200);
    const detailHtml = await detailRes.text();
    expect(detailHtml).toMatch(/<title>.*Prime View.*<\/title>/);
    expect(detailHtml).toContain('property="og:title"');
    expect(detailHtml).toContain("Estoril");
    expect(detailHtml).toContain("Belo Horizonte - MG");
    expect(detailHtml).toContain("application/ld+json");

    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toMatch(/User-Agent:\s*\*/i);
    expect(robotsTxt).toMatch(/Sitemap:\s*https?:\/\/.+\/sitemap\.xml/i);

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toContain("/lancamentos");
    expect(sitemapXml).toContain("/lancamentos/prime-view");
  });

  test("shows Ver plantas e condições button above the fold on mobile for /lancamentos/prime-view", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/prime-view");
        const exploreBtn = page
          .locator("#main-content")
          .getByRole("link", {
            name: "Ver plantas e condições",
          });
        await expect(exploreBtn).toBeVisible();
        const box = await exploreBtn.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(667);

        const footerBox = await page.locator("#contato").boundingBox();
        expect(footerBox).not.toBeNull();
        expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(667);
      },
      { baseURL }
    );
  });

  test("keeps footer below the fold without scrolling on desktop and mobile", async ({
    page,
    baseURL,
  }) => {
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of ["/lancamentos", "/lancamentos/prime-view"]) {
        await instant(
          page,
          async () => {
            await page.goto(route);
            const footerBox = await page.locator("#contato").boundingBox();
            expect(footerBox).not.toBeNull();
            expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(viewport.height);
          },
          { baseURL }
        );
      }
    }
  });

  test("renders updated Brumadinho 165 data, direct-flow simulator, and rental estimator", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/brumadinho-165");
        await expect(
          page.getByRole("heading", { level: 1, name: "Brumadinho 165" })
        ).toBeVisible();
        await expect(page.getByText("Pré-lançamento", { exact: true }).first()).toBeVisible();
        await expect(page.getByText("A partir de R$ 10.000/m²").first()).toBeVisible();
        await expect(page.getByText("R$ 298.000").first()).toBeVisible();
        await expect(page.getByText("Por que o Prado sustenta demanda real")).toBeVisible();
        await expect(page.getByText("Referência de valor em BH")).toBeVisible();

        await page.locator("#simulador").scrollIntoViewIfNeeded();
        const monthlyPayment = page.getByTestId("simulator-monthly-payment");
        await expect(monthlyPayment).toContainText("R$ 5.794");

        await page.getByTestId("direct-plan-hybrid").click();
        await page.getByTestId("direct-term-40").click();
        await expect(monthlyPayment).toContainText("R$ 2.980");

        await page.getByTestId("direct-incc-5").click();
        const directTotal = page.getByTestId("simulator-direct-total");
        await expect(directTotal).not.toContainText("R$ 298.000");

        await page.getByTestId("simulator-mode-rental").click();
        await expect(page.getByTestId("simulator-rental-net")).toContainText("R$ 4.099");
        await expect(page.getByTestId("simulator-rental-yield")).toContainText("15,4%");

        await page.getByTestId("rental-occupancy-37").click();
        await expect(page.getByTestId("simulator-rental-net")).toContainText("R$ 2.709");
        await expect(page.getByTestId("simulator-rental-yield")).toContainText("10,2%");
        await expect(page.getByTestId("simulator-rental-disclaimer")).toContainText("STJ 2026");
      },
      { baseURL }
    );
  });

  test("shows Ver plantas e condições button above the fold on mobile for /lancamentos/brumadinho-165", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/brumadinho-165");
        const exploreBtn = page
          .locator("#main-content")
          .getByRole("link", {
            name: "Ver plantas e condições",
          });
        await expect(exploreBtn).toBeVisible();
        const box = await exploreBtn.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(667);

        const footerBox = await page.locator("#contato").boundingBox();
        expect(footerBox).not.toBeNull();
        expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(667);
      },
      { baseURL }
    );
  });

  test("opens and dismisses native dialog lightbox on /lancamentos/prime-view", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/prime-view");
        await page
          .getByRole("button", { name: "Abrir galeria de imagens de Prime View" })
          .click();

        const dialog = page.locator("dialog.terraco-lightbox-dialog[open]");
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: "Fechar galeria" })
        ).toBeFocused();

        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      },
      { baseURL }
    );
  });

  test("displays published floor prices on /lancamentos for all four launches", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos");

        await expect(page.getByText("R$ 484.676").first()).toBeVisible();
        await expect(page.getByText("R$ 596.403").first()).toBeVisible();
        await expect(page.getByText("R$ 451.315").first()).toBeVisible();
        await expect(page.getByText("R$ 298.000").first()).toBeVisible();
      },
      { baseURL }
    );
  });

  test("renders Horizon floor price, RealEstateListing JSON-LD price, and direct-flow simulator", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/horizon");
        await expect(
          page.getByRole("heading", { level: 1, name: "Horizon" })
        ).toBeVisible();
        await expect(page.getByText("A partir de").first()).toBeVisible();
        await expect(page.getByText("R$ 451.315").first()).toBeVisible();

        const jsonLdText = await page.locator("#terraco-jsonld").textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? "{}");
        const listing = (jsonLd["@graph"] ?? []).find(
          (node: { "@type"?: string }) => node["@type"] === "RealEstateListing"
        );
        expect(listing?.offers?.price).toBe(451315);

        const simulator = page.locator("#simulador");
        await simulator.scrollIntoViewIfNeeded();
        await expect(
          page.getByTestId("simulator-property-value-display")
        ).toHaveText("R$ 451.315");
      },
      { baseURL }
    );
  });

  test("renders Prime View floor price, RealEstateListing JSON-LD price, and direct-flow simulator", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/prime-view");
        await expect(
          page.getByRole("heading", { level: 1, name: "Prime View" })
        ).toBeVisible();
        await expect(page.getByText("A partir de").first()).toBeVisible();
        await expect(page.getByText("R$ 484.676").first()).toBeVisible();

        const jsonLdText = await page.locator("#terraco-jsonld").textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? "{}");
        const listing = (jsonLd["@graph"] ?? []).find(
          (node: { "@type"?: string }) => node["@type"] === "RealEstateListing"
        );
        expect(listing?.offers?.price).toBe(484676);

        const simulator = page.locator("#simulador");
        await simulator.scrollIntoViewIfNeeded();
        await expect(
          page.getByTestId("simulator-property-value-display")
        ).toHaveText("R$ 484.676");
      },
      { baseURL }
    );
  });

  test("renders Upside Square floor price, RealEstateListing JSON-LD price, and direct-flow simulator", async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto("/lancamentos/upside-square");
        await expect(
          page.getByRole("heading", { level: 1, name: "Upside Square" })
        ).toBeVisible();
        await expect(page.getByText("A partir de").first()).toBeVisible();
        await expect(page.getByText("R$ 596.403").first()).toBeVisible();
        await expect(page.getByText("Sinal (8% em 1×)").first()).toBeVisible();
        await expect(page.getByText("Sinal (30% em 3×)")).toHaveCount(0);

        const jsonLdText = await page.locator("#terraco-jsonld").textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? "{}");
        const listing = (jsonLd["@graph"] ?? []).find(
          (node: { "@type"?: string }) => node["@type"] === "RealEstateListing"
        );
        expect(listing?.offers?.price).toBe(596403);

        const simulator = page.locator("#simulador");
        await simulator.scrollIntoViewIfNeeded();
        await expect(simulator).toContainText("saldo em 37 meses para o Upside Square");
        await expect(simulator).not.toContainText("36 ou 40 meses");
        await expect(
          page.getByTestId("simulator-property-value-display")
        ).toHaveText("R$ 596.403");
        await expect(simulator).toContainText("Sinal (8% em 1×)");
        await expect(simulator).toContainText("1× R$ 47.712");
      },
      { baseURL }
    );
  });

  test("renders 3-step journey, 5 FAQ questions, and FAQPage JSON-LD on all four launch detail pages", async ({
    page,
    request,
    baseURL,
  }) => {
    const slugs = ["prime-view", "horizon", "upside-square", "brumadinho-165"];
    const stepTitles = [
      "Chame no WhatsApp",
      "Receba a tabela e tire as dúvidas",
      "Agende a visita sem compromisso",
    ];
    const faqQuestions = [
      "O que acontece depois que eu chamo no WhatsApp?",
      "Quanto é a entrada?",
      "Quais custos existem além do preço?",
      "A visita tem algum compromisso?",
      "Preciso fazer cadastro?",
    ];

    const ssrResponse = await request.get("/lancamentos/prime-view");
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();
    expect(ssrHtml).toContain("Como funciona");
    for (const title of stepTitles) {
      expect(ssrHtml).toContain(title);
    }
    expect(ssrHtml).toContain("Perguntas frequentes");
    for (const question of faqQuestions) {
      expect(ssrHtml).toContain(question);
    }

    for (const slug of slugs) {
      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${slug}`);

          const journey = page.locator("#como-funciona");
          await journey.scrollIntoViewIfNeeded();
          await expect(
            journey.getByRole("heading", { level: 2, name: "Como funciona" })
          ).toBeVisible();

          for (const title of stepTitles) {
            await expect(
              journey.getByRole("heading", { level: 3, name: title })
            ).toBeVisible();
          }

          const stepOneLink = journey.getByRole("link", {
            name: /Chamar no WhatsApp/i,
          });
          await expect(stepOneLink).toBeVisible();
          await expect(stepOneLink).toHaveAttribute("href", /^https:\/\/wa\.me\//);

          const faqSection = page.locator("#perguntas-frequentes");
          await faqSection.scrollIntoViewIfNeeded();
          await expect(
            faqSection.getByRole("heading", { level: 2, name: "Perguntas frequentes" })
          ).toBeVisible();

          for (const question of faqQuestions) {
            await expect(
              faqSection.getByRole("button", { name: question })
            ).toBeVisible();
          }

          const firstTrigger = faqSection.getByRole("button", {
            name: faqQuestions[0],
          });
          await expect(firstTrigger).toHaveAttribute("aria-expanded", "false");
          await firstTrigger.click();
          await expect(firstTrigger).toHaveAttribute("aria-expanded", "true");
          await expect(
            faqSection.getByText(
              "Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira suas dúvidas por ali mesmo"
            )
          ).toBeVisible();

          const jsonLdText = await page.locator("#terraco-jsonld").textContent();
          expect(jsonLdText).toBeTruthy();
          const jsonLd = JSON.parse(jsonLdText ?? "{}");
          const faqPage = (jsonLd["@graph"] ?? []).find(
            (node: { "@type"?: string }) => node["@type"] === "FAQPage"
          );
          expect(faqPage?.mainEntity).toHaveLength(5);
        },
        { baseURL }
      );
    }
  });

  test("renders full hero metrics including Entrega and cost placeholders in SSR and client on all four launch detail pages", async ({
    page,
    request,
    baseURL,
  }) => {
    const fixedLabels = [
      "Dormitórios",
      "Metragem",
      "A partir de",
      "Entrega",
      "Vagas",
      "Condomínio",
      "ITBI",
      "Cartório",
    ];

    const expectations: ReadonlyArray<{
      slug: string;
      labels: readonly string[];
      values: Record<string, string>;
    }> = [
      {
        slug: "prime-view",
        labels: [
          "Dormitórios",
          "Metragem",
          "A partir de",
          "Sinal (8% em 1×)",
          "Entrega",
          "Vagas",
          "Condomínio",
          "ITBI",
          "Cartório",
        ],
        values: {
          Dormitórios: "1 e 2 quartos · suíte nos de 2 quartos",
          Metragem: "49,38 a 103,54 m²",
          "A partir de": "R$ 484.676",
          "Sinal (8% em 1×)": "R$ 38.774",
          Entrega: "abril/2028",
          Vagas: "1 e 2 vagas",
          Condomínio: "Conforme tabela da construtora",
          ITBI: "Conforme tabela da construtora",
          Cartório: "Conforme tabela da construtora",
        },
      },
      {
        slug: "horizon",
        labels: [
          "Dormitórios",
          "Metragem",
          "A partir de",
          "Sinal (5% em 1×)",
          "Entrega",
          "Vagas",
          "Condomínio",
          "ITBI",
          "Cartório",
        ],
        values: {
          Dormitórios: "1 e 2 quartos · suíte nos de 2 quartos",
          Metragem: "52,36 a 83,34 m²",
          "A partir de": "R$ 451.315",
          "Sinal (5% em 1×)": "R$ 22.566",
          Entrega: "novembro/2028",
          Vagas: "1 vaga (2 nas garden; PNE sem vaga)",
          Condomínio: "Conforme tabela da construtora",
          ITBI: "Conforme tabela da construtora",
          Cartório: "Conforme tabela da construtora",
        },
      },
      {
        slug: "upside-square",
        labels: fixedLabels,
        values: {
          Dormitórios: "Studios, 1 quarto e 2 suítes",
          Metragem: "30,10 a 122,25 m²",
          "A partir de": "R$ 596.403",
          Entrega: "Março/2030",
          Vagas: "Sob consulta conforme tipologia",
          Condomínio: "Conforme tabela da construtora",
          ITBI: "Conforme tabela da construtora",
          Cartório: "Conforme tabela da construtora",
        },
      },
      {
        slug: "brumadinho-165",
        labels: fixedLabels,
        values: {
          Dormitórios: "Studios compactos",
          Metragem: "28,11 a ~29 m²",
          "A partir de": "R$ 298.000",
          Entrega: "Chaves no mês 36 ou 40",
          Vagas: "12 carro e 18 moto (opcionais)",
          Condomínio: "Conforme tabela da construtora",
          ITBI: "Conforme tabela da construtora",
          Cartório: "Conforme tabela da construtora",
        },
      },
    ];

    for (const entry of expectations) {
      const ssrResponse = await request.get(`/lancamentos/${entry.slug}`);
      expect(ssrResponse.status()).toBe(200);
      const ssrHtml = await ssrResponse.text();
      expect(ssrHtml).not.toContain("id=\"ficha-imovel\"");
      expect(ssrHtml).toContain(entry.values["Entrega"]);
      expect(ssrHtml).toContain("Conforme tabela da construtora");
      for (const label of entry.labels) {
        expect(ssrHtml).toContain(label);
      }

      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${entry.slug}`);

          await expect(page.locator("#ficha-imovel")).toHaveCount(0);

          const heroSection = page.locator('section[aria-labelledby="launch-heading"]');
          const heroDl = heroSection.locator("dl").first();
          const dts = heroDl.locator("dt");
          const dds = heroDl.locator("dd");

          const actualLabels = (await dts.allTextContents()).map((t) => t.trim());
          const filteredLabels = actualLabels.filter((label) =>
            entry.labels.includes(label)
          );
          expect(filteredLabels).toEqual(entry.labels);

          for (const label of entry.labels) {
            const idx = actualLabels.indexOf(label);
            expect(idx).toBeGreaterThanOrEqual(0);
            await expect(dds.nth(idx)).toHaveText(entry.values[label]);
          }

          if (entry.slug === "prime-view" || entry.slug === "horizon") {
            await expect(heroDl).not.toContainText("1 e 2 quartos com suíte");
          }
        },
        { baseURL }
      );
    }
  });

  test("renders footer cobogó SVG pattern and 1200x630 JPEG default home SEO image", async ({
    page,
    request,
  }) => {
    const defaultOgImage = "https://meuterraco.com.br/images/og/default.jpg";

    const ssrResponse = await request.get("/");
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();
    expect(ssrHtml).not.toContain("hero-terraco.webp");
    expect(ssrHtml).not.toContain("Ilustração editorial");
    expect(ssrHtml).toContain(defaultOgImage);

    await page.goto("/");

    const headHtml = await page.locator("head").innerHTML();
    expect(headHtml).not.toContain("hero-terraco.webp");
    expect(headHtml).not.toContain("Ilustração editorial");

    await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
      "content",
      defaultOgImage
    );
    await expect(page.locator('head meta[property="og:image:width"]')).toHaveAttribute(
      "content",
      "1200"
    );
    await expect(page.locator('head meta[property="og:image:height"]')).toHaveAttribute(
      "content",
      "630"
    );
    await expect(page.locator('head meta[property="og:image:alt"]')).toHaveAttribute(
      "content",
      "Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte"
    );
    await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute(
      "content",
      defaultOgImage
    );

    const footer = page.locator("footer#contato");
    await footer.scrollIntoViewIfNeeded();
    const backdrop = footer.locator("app-footer-cobogo-backdrop");
    await expect(backdrop.locator("svg")).toBeVisible();
    await expect(backdrop.locator("> div")).toHaveCount(0);

    const svgBox = await backdrop.locator("svg").boundingBox();
    expect(svgBox).not.toBeNull();
    expect(svgBox!.width).toBeGreaterThan(0);
    expect(svgBox!.height).toBeGreaterThan(0);
  });

  test("prerenders homepage featured launches and hydrates mobile lead card without errors", async ({
    page,
    request,
    baseURL,
  }) => {
    const ssrResponse = await request.get("/");
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();

    expect(ssrHtml).toContain('id="lancamentos-selecionados"');
    expect(ssrHtml).toContain("Lançamentos selecionados em BH");
    expect(ssrHtml).not.toContain('id="featured-launches-placeholder"');
    expect(ssrHtml).toMatch(
      /<app-launch-card\b[\s\S]*?prime-view\/cover\.webp[\s\S]*?<\/app-launch-card>/
    );
    expect(ssrHtml).toMatch(
      /<img\b[^>]*prime-view\/cover\.webp[^>]*fetchpriority="high"[^>]*>|<img\b[^>]*fetchpriority="high"[^>]*prime-view\/cover\.webp[^>]*>/
    );

    const hydrationWarnings: string[] = [];
    const onConsole = (msg: { type: () => string; text: () => string }) => {
      const text = msg.text();
      if (
        msg.type() === "error" ||
        /NG050[0-9]|hydration|mismatch/i.test(text)
      ) {
        hydrationWarnings.push(`[${msg.type()}] ${text}`);
      }
    };
    page.on("console", onConsole);

    try {
      await page.setViewportSize({ width: 375, height: 667 });
      await instant(
        page,
        async () => {
          await page.goto("/");

          const section = page.locator("#lancamentos-selecionados");
          await expect(section).toBeVisible();
          await expect(
            section.getByRole("heading", {
              level: 2,
              name: "Lançamentos selecionados em BH",
            })
          ).toBeVisible();

          const leadCard = section.locator("app-launch-card").first();
          await expect(leadCard).toBeVisible();

          const leadImage = leadCard.locator(
            'img[data-testid="lancamentos-cover-image"][data-slug="prime-view"]'
          );
          await expect(leadImage).toBeVisible();
          await expect(leadImage).toHaveAttribute("fetchpriority", "high");
          await expect(leadImage).toHaveAttribute("loading", "eager");

          const imgBox = await leadImage.boundingBox();
          expect(imgBox).not.toBeNull();
          expect(imgBox!.width).toBeGreaterThan(200);
          expect(imgBox!.height).toBeGreaterThan(100);

          await expect(leadCard.locator(".terraco-skeleton")).toHaveCount(0);

          await leadCard
            .getByRole("link", { name: "Conhecer Prime View" })
            .click();
          await page.waitForURL(
            (url) => url.pathname === "/lancamentos/prime-view"
          );
          await expect(
            page.getByRole("heading", { level: 1, name: "Prime View" })
          ).toBeVisible();
        },
        { baseURL }
      );

      expect(hydrationWarnings).toEqual([]);
    } finally {
      page.off("console", onConsole);
    }
  });

  test("emits verified 1200x630 JPEG social previews across all 14 sitemap routes and strips tags on 404", async ({
    request,
  }) => {
    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map(
      (match) => match[1]
    );
    expect(locs).toHaveLength(14);

    const extractMeta = (html: string, attr: "name" | "property", key: string): string | null => {
      const pattern = new RegExp(
        `<meta[^>]+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]+content="([^"]*)"|<meta[^>]+content="([^"]*)"[^>]+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
        "i"
      );
      const match = html.match(pattern);
      return match ? (match[1] ?? match[2] ?? null) : null;
    };

    const checkedImageUrls = new Set<string>();
    const bairroImages = new Set<string>();
    const bairroAlts = new Set<string>();

    for (const loc of locs) {
      const pathname = new URL(loc).pathname || "/";
      const res = await request.get(pathname);
      expect(res.status(), `Route ${pathname} should return 200`).toBe(200);
      const html = await res.text();

      const ogImage = extractMeta(html, "property", "og:image");
      const twitterImage = extractMeta(html, "name", "twitter:image");
      const ogWidth = extractMeta(html, "property", "og:image:width");
      const ogHeight = extractMeta(html, "property", "og:image:height");
      const ogAlt = extractMeta(html, "property", "og:image:alt");
      const ogTitle = extractMeta(html, "property", "og:title");
      const twitterTitle = extractMeta(html, "name", "twitter:title");

      expect(ogImage, `${pathname} og:image`).toMatch(/^https:\/\/meuterraco\.com\.br\/images\/og\/.+\.jpg$/);
      expect(twitterImage, `${pathname} twitter:image`).toBe(ogImage);
      expect(ogWidth, `${pathname} og:image:width`).toBe("1200");
      expect(ogHeight, `${pathname} og:image:height`).toBe("630");
      expect(ogAlt?.trim().length ?? 0, `${pathname} og:image:alt`).toBeGreaterThan(0);
      expect(ogTitle?.trim().length ?? 0, `${pathname} og:title`).toBeGreaterThan(0);
      expect(twitterTitle, `${pathname} twitter:title`).toBe(ogTitle);

      if (pathname.startsWith("/bairros/")) {
        bairroImages.add(ogImage!);
        bairroAlts.add(ogAlt!);
      }

      if (pathname === "/privacidade" || pathname === "/termos") {
        expect(ogTitle).not.toContain("Seu próximo canto");
        expect(extractMeta(html, "property", "og:description")).not.toContain("visita marcada");
        expect(extractMeta(html, "name", "twitter:description")).not.toContain("zero enrolação");
      }

      if (ogImage && !checkedImageUrls.has(ogImage)) {
        checkedImageUrls.add(ogImage);
        const imagePath = new URL(ogImage).pathname;
        const imgRes = await request.get(imagePath);
        expect(imgRes.status(), `OG image ${imagePath} should return 200`).toBe(200);
        expect(imgRes.headers()["content-type"], `OG image ${imagePath} content-type`).toContain(
          "image/jpeg"
        );
        const buffer = await imgRes.body();
        expect(buffer.length, `OG image ${imagePath} size < 200KB`).toBeLessThanOrEqual(200 * 1024);
        const metadata = await sharp(buffer).metadata();
        expect(metadata.format).toBe("jpeg");
        expect(metadata.width).toBe(1200);
        expect(metadata.height).toBe(630);
      }
    }

    expect(bairroImages.size).toBe(5);
    expect(bairroAlts.size).toBe(5);

    const notFoundRes = await request.get("/rota-inexistente-404");
    expect(notFoundRes.status()).toBe(404);
    const notFoundHtml = await notFoundRes.text();
    expect(extractMeta(notFoundHtml, "name", "robots")).toBe("noindex, nofollow");
    expect(notFoundHtml).not.toMatch(/property="og:/i);
    expect(notFoundHtml).not.toMatch(/name="twitter:/i);
    expect(notFoundHtml).not.toMatch(/rel="canonical"/i);
  });
});
