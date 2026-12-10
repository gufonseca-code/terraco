import { expect, test, type Locator } from '@playwright/test';
import { declineConsentBanner } from './helpers';

/**
 * Computes WCAG 2.2 relative luminance contrast ratio between an element's
 * rendered foreground color and its effective opaque ancestor background color.
 * Uses a 1x1 2D canvas so Chromium resolves `color-mix(in oklab, ...)` and
 * alpha-composites semi-transparent text over the background accurately.
 */
async function measureContrastRatio(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }

    const resolveOpaqueBg = (node: Element | null): string => {
      let current: Element | null = node;
      while (current) {
        const bg = getComputedStyle(current).backgroundColor;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, 1, 1);
          const alpha = ctx.getImageData(0, 0, 1, 1).data[3] ?? 0;
          if (alpha > 0) {
            return bg;
          }
        }
        current = current.parentElement;
      }
      return 'rgb(255, 255, 255)';
    };

    const fgColor = getComputedStyle(el).color;
    const bgColor = resolveOpaqueBg(el);

    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 1, 1);
    const bgPixel = ctx.getImageData(0, 0, 1, 1).data;

    ctx.fillStyle = fgColor;
    ctx.fillRect(0, 0, 1, 1);
    const fgPixel = ctx.getImageData(0, 0, 1, 1).data;

    const toLinear = (channel: number): number => {
      const s = channel / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };

    const luminance = (r: number, g: number, b: number): number =>
      0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

    const bgLum = luminance(bgPixel[0] ?? 0, bgPixel[1] ?? 0, bgPixel[2] ?? 0);
    const fgLum = luminance(fgPixel[0] ?? 0, fgPixel[1] ?? 0, fgPixel[2] ?? 0);
    const lighter = Math.max(bgLum, fgLum);
    const darker = Math.min(bgLum, fgLum);
    return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  });
}

test.describe('WCAG 2.2 SC 1.4.3 color contrast regression checks', () => {
  test('maintains >= 4.5:1 contrast on catalog WhatsApp banner and active map pin', async ({
    page,
  }) => {
    await page.goto('/lancamentos');
    await declineConsentBanner(page);

    const conciergeSection = page.locator('section[aria-labelledby="catalogo-concierge-heading"]');
    await conciergeSection.scrollIntoViewIfNeeded();
    await expect(conciergeSection).toBeVisible();

    const bodyCopy = conciergeSection.locator('p.type-body-md');
    const helperCaption = conciergeSection.locator('p.type-ui-meta');
    const primaryCta = conciergeSection.locator('a.bg-action');

    await expect(bodyCopy).toBeVisible();
    await expect(helperCaption).toBeVisible();
    await expect(primaryCta).toBeVisible();

    expect(await measureContrastRatio(bodyCopy)).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrastRatio(helperCaption)).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrastRatio(primaryCta)).toBeGreaterThanOrEqual(4.5);

    await page.goto('/lancamentos?visao=mapa');

    const mapPins = page.locator('.terraco-map-pin');
    await expect(mapPins.first()).toBeVisible();

    const activePinPill = page.locator('.terraco-map-pin--active .terraco-map-pin-pill').first();
    if ((await activePinPill.count()) === 0) {
      await mapPins.first().click();
    }
    await expect(activePinPill).toBeVisible();

    await expect
      .poll(() => measureContrastRatio(activePinPill), {
        message: 'Active map pin pill should reach >= 4.5:1 contrast after transition settles',
      })
      .toBeGreaterThanOrEqual(4.5);
  });

  test('maintains >= 4.5:1 contrast on neighborhood WhatsApp banner', async ({ page }) => {
    await page.goto('/bairros/estoril');
    await declineConsentBanner(page);

    const whatsappSection = page.locator('section[aria-labelledby="bairro-whatsapp-heading"]');
    await whatsappSection.scrollIntoViewIfNeeded();
    await expect(whatsappSection).toBeVisible();

    const bodyCopy = whatsappSection.locator('p.type-body-md');
    const helperCaption = whatsappSection.locator('p.type-ui-meta');
    const primaryCta = whatsappSection.locator('a.bg-action');

    await expect(bodyCopy).toBeVisible();
    await expect(helperCaption).toBeVisible();
    await expect(primaryCta).toBeVisible();

    expect(await measureContrastRatio(bodyCopy)).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrastRatio(helperCaption)).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrastRatio(primaryCta)).toBeGreaterThanOrEqual(4.5);
  });
});
