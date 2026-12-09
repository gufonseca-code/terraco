import { expect, type Locator, type Page } from "@playwright/test";

declare global {
  interface Window {
    __terracoSpaMarker?: boolean;
    __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
    __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
    dataLayer?: unknown[];
    fbq?: {
      queue?: unknown[][];
    };
  }
}

export const CONSENT_BANNER_NAME = "Seus dados, sua escolha";

export function getConsentBanner(page: Page): Locator {
  return page.getByRole("region", { name: CONSENT_BANNER_NAME });
}

export async function acceptConsentBanner(page: Page): Promise<void> {
  const banner = getConsentBanner(page);
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Aceitar" }).click();
  await expect(banner).toBeHidden();
}

export async function declineConsentBanner(page: Page): Promise<void> {
  const banner = getConsentBanner(page);
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Recusar" }).click();
  await expect(banner).toBeHidden();
}

export async function reopenConsentBannerFromFooter(
  page: Page
): Promise<Locator> {
  const cookiesButton = page
    .locator("footer")
    .getByRole("button", { name: "Cookies" });
  await cookiesButton.scrollIntoViewIfNeeded();
  await cookiesButton.click();

  const banner = getConsentBanner(page);
  await expect(banner).toBeVisible();
  return banner;
}

/**
 * Waits two animation frames so native focus-scroll and ViewportInsetsService
 * rAF safeguards settle before measuring bounding rects.
 */
export async function waitForTwoAnimationFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );
}

/**
 * Opens both stacked bottom overlays (consent banner + favorites tray) on a
 * launch detail page and returns their locators.
 */
export async function openStackedOverlays(page: Page): Promise<{
  consentBanner: Locator;
  favoritesTray: Locator;
}> {
  const consentBanner = getConsentBanner(page);
  await expect(consentBanner).toBeVisible();

  const saveButton = page
    .getByRole("button", { name: /Salvar .* nos favoritos|Salvar/i })
    .first();
  await saveButton.click();

  const favoritesTray = page.locator('aside[aria-label="Lançamentos salvos"]');
  await expect(favoritesTray).toBeVisible();

  return { consentBanner, favoritesTray };
}

export interface JsonLdNode {
  "@type"?: string;
  [key: string]: unknown;
}

export async function parseJsonLdGraph(
  page: Page,
  selector = "#terraco-jsonld"
): Promise<JsonLdNode[]> {
  const jsonLdText = await page.locator(selector).textContent();
  expect(jsonLdText).toBeTruthy();
  const jsonLd = JSON.parse(jsonLdText ?? "{}") as { "@graph"?: JsonLdNode[] };
  return Array.isArray(jsonLd["@graph"]) ? jsonLd["@graph"] : [];
}

export async function findJsonLdNode<T extends JsonLdNode = JsonLdNode>(
  page: Page,
  type: string,
  selector = "#terraco-jsonld"
): Promise<T | undefined> {
  const graph = await parseJsonLdGraph(page, selector);
  return graph.find((node) => node["@type"] === type) as T | undefined;
}
