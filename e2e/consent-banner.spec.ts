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

  test("restores visible focus outline on #bannerRef and enforces 44px touch targets without title overlap on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    // Verify programmatic focus lands on #bannerRef with a visible outline
    await expect
      .poll(async () =>
        banner.evaluate((el) => document.activeElement === el)
      )
      .toBe(true);

    const outlineStyle = await banner.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
      };
    });
    expect(outlineStyle.outlineStyle).not.toBe("none");
    expect(outlineStyle.outlineWidth).toBeGreaterThanOrEqual(2);

    // Verify 44px touch targets for close, Recusar, and Aceitar
    const closeBtn = banner.getByRole("button", {
      name: "Fechar aviso de cookies",
    });
    const declineBtn = banner.getByRole("button", { name: "Recusar" });
    const acceptBtn = banner.getByRole("button", { name: "Aceitar" });
    const title = banner.getByRole("heading", {
      name: "Seus dados, sua escolha",
    });

    await expect
      .poll(async () => (await closeBtn.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await closeBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await declineBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await acceptBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);

    // Ensure the 44x44 close button does not overlap the banner title text box
    const [closeBox, titleBox] = await Promise.all([
      closeBtn.boundingBox(),
      title.boundingBox(),
    ]);
    expect(closeBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    const titleTextRight = await title.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().right;
    });
    expect(titleTextRight).toBeLessThanOrEqual(closeBox!.x);
  });
});

interface DataLayerPageView {
  page_path?: string;
  page_title?: string;
}

async function setupStubbedAnalytics(page: import("@playwright/test").Page) {
  const gtagScriptRequests: string[] = [];
  const gaCollectRequests: string[] = [];

  await page.addInitScript(() => {
    (
      window as unknown as { __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean }
    ).__TERRACO_ENABLE_ANALYTICS_FOR_TEST__ = true;
  });

  await page.route("**/*googletagmanager.com/**", async (route) => {
    gtagScriptRequests.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "/* stubbed gtag.js */",
    });
  });

  await page.route("**/*google-analytics.com/**", async (route) => {
    gaCollectRequests.push(route.request().url());
    await route.fulfill({ status: 204, body: "" });
  });

  return { gtagScriptRequests, gaCollectRequests };
}

async function getDataLayerEntries(
  page: import("@playwright/test").Page
): Promise<unknown[][] | null> {
  return page.evaluate(() => {
    const dl = (window as unknown as { dataLayer?: unknown[] }).dataLayer;
    if (!Array.isArray(dl)) {
      return null;
    }
    return dl.map((entry) =>
      Array.isArray(entry)
        ? entry
        : Array.from(entry as ArrayLike<unknown>)
    );
  });
}

function getPageViews(entries: unknown[][] | null): DataLayerPageView[] {
  if (!entries) {
    return [];
  }
  return entries
    .filter((entry) => entry[0] === "event" && entry[1] === "page_view")
    .map((entry) => (entry[2] ?? {}) as DataLayerPageView);
}

test.describe("Consent-gated GA4 analytics", () => {
  test("never loads gtag or writes dataLayer before consent or after decline", async ({
    page,
  }) => {
    const { gtagScriptRequests, gaCollectRequests } =
      await setupStubbedAnalytics(page);

    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();

    expect(gtagScriptRequests).toEqual([]);
    expect(gaCollectRequests).toEqual([]);
    await expect(
      page.locator('script[src*="googletagmanager.com"]')
    ).toHaveCount(0);
    expect(await getDataLayerEntries(page)).toBeNull();

    await banner.getByRole("button", { name: "Recusar" }).click();
    await expect(banner).toBeHidden();

    await page
      .locator("header")
      .getByRole("link", { name: "Lançamentos" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page
      .locator("footer")
      .getByRole("link", { name: "Privacidade" })
      .click();
    await expect(page).toHaveURL(/\/privacidade$/);

    expect(gtagScriptRequests).toEqual([]);
    expect(gaCollectRequests).toEqual([]);
    await expect(
      page.locator('script[src*="googletagmanager.com"]')
    ).toHaveCount(0);
    expect(await getDataLayerEntries(page)).toBeNull();
  });

  test("loads gtag with Consent Mode v2 on accept and tracks exactly one page_view per SPA navigation", async ({
    page,
  }) => {
    const { gtagScriptRequests } = await setupStubbedAnalytics(page);

    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Aceitar" }).click();
    await expect(banner).toBeHidden();

    await expect
      .poll(() => gtagScriptRequests.length)
      .toBe(1);
    expect(gtagScriptRequests[0]).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-TM99M0DRMF"
    );
    await expect(page.locator("#terraco-gtag-js")).toHaveCount(1);

    await expect
      .poll(async () => getPageViews(await getDataLayerEntries(page)).length)
      .toBe(1);

    const initialEntries = await getDataLayerEntries(page);
    expect(initialEntries).not.toBeNull();

    const defaultIdx = initialEntries!.findIndex(
      (entry) => entry[0] === "consent" && entry[1] === "default"
    );
    const updateIdx = initialEntries!.findIndex(
      (entry) => entry[0] === "consent" && entry[1] === "update"
    );
    expect(defaultIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeGreaterThan(defaultIdx);
    expect(initialEntries![defaultIdx][2]).toEqual({
      ad_storage: "denied",
      analytics_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    expect(initialEntries![updateIdx][2]).toEqual({
      analytics_storage: "granted",
    });

    const configEntry = initialEntries!.find(
      (entry) => entry[0] === "config" && entry[1] === "G-TM99M0DRMF"
    );
    expect(configEntry?.[2]).toEqual({ send_page_view: false });

    expect(getPageViews(initialEntries)).toEqual([
      {
        page_path: "/",
        page_title: expect.stringContaining("Terraço"),
      },
    ]);

    // Navigate to /lancamentos
    await page
      .locator("header")
      .getByRole("link", { name: "Lançamentos" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await expect
      .poll(async () => getPageViews(await getDataLayerEntries(page)).length)
      .toBe(2);
    let pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[1]).toEqual({
      page_path: "/lancamentos",
      page_title: expect.stringContaining("Lançamentos"),
    });

    // Navigate to a launch detail page
    await page.locator('a[href^="/lancamentos/"]').first().click();
    await expect(page).toHaveURL(/\/lancamentos\/[^/]+$/);

    await expect
      .poll(async () => getPageViews(await getDataLayerEntries(page)).length)
      .toBe(3);
    pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[2].page_path).toMatch(/^\/lancamentos\/[^/]+$/);

    // Navigate to /privacidade
    await page
      .locator("footer")
      .getByRole("link", { name: "Privacidade" })
      .click();
    await expect(page).toHaveURL(/\/privacidade$/);

    await expect
      .poll(async () => getPageViews(await getDataLayerEntries(page)).length)
      .toBe(4);
    pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[3]).toEqual({
      page_path: "/privacidade",
      page_title: expect.stringContaining("Privacidade"),
    });
    expect(gtagScriptRequests.length).toBe(1);
  });

  test("revoking consent via footer Cookies button stops further page_views", async ({
    page,
  }) => {
    await setupStubbedAnalytics(page);

    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await banner.getByRole("button", { name: "Aceitar" }).click();
    await expect(banner).toBeHidden();

    await expect
      .poll(async () => getPageViews(await getDataLayerEntries(page)).length)
      .toBe(1);

    const cookiesButton = page
      .locator("footer")
      .getByRole("button", { name: "Cookies" });
    await cookiesButton.scrollIntoViewIfNeeded();
    await cookiesButton.click();

    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Recusar" }).click();
    await expect(banner).toBeHidden();

    const entriesAfterRevoke = await getDataLayerEntries(page);
    const lastConsentUpdate = [...(entriesAfterRevoke ?? [])]
      .reverse()
      .find((entry) => entry[0] === "consent" && entry[1] === "update");
    expect(lastConsentUpdate?.[2]).toEqual({ analytics_storage: "denied" });

    await page
      .locator("header")
      .getByRole("link", { name: "Lançamentos" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page
      .locator("footer")
      .getByRole("link", { name: "Privacidade" })
      .click();
    await expect(page).toHaveURL(/\/privacidade$/);

    // Give any async page_view timer a chance to fire if it were buggy.
    await page.waitForTimeout(100);
    expect(getPageViews(await getDataLayerEntries(page))).toHaveLength(1);
  });

  test("does not load gtag on localhost without test opt-in", async ({
    page,
  }) => {
    const measurementRequests: string[] = [];
    await page.route("**/*googletagmanager.com/**", async (route) => {
      measurementRequests.push(route.request().url());
      await route.abort();
    });
    await page.route("**/*google-analytics.com/**", async (route) => {
      measurementRequests.push(route.request().url());
      await route.abort();
    });

    await page.goto("/");

    const banner = page.getByRole("region", { name: "Seus dados, sua escolha" });
    await banner.getByRole("button", { name: "Aceitar" }).click();
    await expect(banner).toBeHidden();

    await page
      .locator("header")
      .getByRole("link", { name: "Lançamentos" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    expect(measurementRequests).toEqual([]);
    await expect(page.locator("#terraco-gtag-js")).toHaveCount(0);
  });
});
