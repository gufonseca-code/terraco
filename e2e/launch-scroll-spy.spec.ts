import { expect, test, type Page } from '@playwright/test';

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const declineButton = page.getByRole('button', { name: 'Recusar' });
  if (await declineButton.isVisible({ timeout: 1500 }).catch(() => false)) {
    await declineButton.click();
  }
}

async function waitForScrollToSettle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let lastY = window.scrollY;
        let lastHeight = document.documentElement.scrollHeight;
        let stableFor = 0;
        const stepMs = 80;
        const deadline = Date.now() + 4000;

        const tick = () => {
          const y = window.scrollY;
          const height = document.documentElement.scrollHeight;
          if (Math.abs(y - lastY) < 2 && Math.abs(height - lastHeight) < 2) {
            stableFor += stepMs;
          } else {
            lastY = y;
            lastHeight = height;
            stableFor = 0;
          }

          if (stableFor >= 240 || Date.now() >= deadline) {
            resolve();
            return;
          }
          setTimeout(tick, stepMs);
        };

        setTimeout(tick, stepMs);
      }),
  );
}

test.describe('Launch detail scroll-spy and deferred #plantas alignment', () => {
  for (const viewport of [
    { name: 'desktop', width: 1280, height: 800, minHeadingTop: 136 },
    { name: 'mobile', width: 390, height: 844, minHeadingTop: 138 },
  ] as const) {
    test(`${viewport.name}: hero CTA hydrates #plantas, avoids sticky clipping, and preserves bidirectional scroll-spy`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/lancamentos/prime-view', { waitUntil: 'load' });
      await dismissConsentIfVisible(page);

      await expect(page.locator('#plantas')).toHaveCount(1);

      // 1. Click hero CTA "Ver plantas e condições" from top of page
      await page.getByRole('link', { name: 'Ver plantas e condições' }).click();

      const heading = page.locator('#floor-plans-heading');
      await expect(heading).toBeVisible({ timeout: 10000 });
      await waitForScrollToSettle(page);

      // Ensure no duplicate #plantas IDs after @defer hydration
      await expect(page.locator('#plantas')).toHaveCount(1);

      const headingTop = await heading.evaluate((el) => el.getBoundingClientRect().top);
      const navBottom = await page
        .locator('nav[aria-label="Seções do empreendimento"]')
        .evaluate((el) => el.getBoundingClientRect().bottom);

      expect(headingTop).toBeGreaterThanOrEqual(viewport.minHeadingTop);
      expect(headingTop).toBeGreaterThan(navBottom);

      const plantasPill = page.locator('a[data-section-id="plantas"]');
      await expect(plantasPill).toHaveAttribute('aria-current', 'true');

      // 2. Scroll to #entorno, wait for ignoreScrollSpyUntil to expire, then scroll DOWN into #plantas
      await page.waitForTimeout(300);
      await page.evaluate(() => {
        const entorno = document.getElementById('entorno');
        if (entorno) {
          const top = entorno.getBoundingClientRect().top + window.scrollY - 160;
          window.scrollTo({ top: Math.max(0, top), behavior: 'instant' as ScrollBehavior });
        }
      });
      await expect(page.locator('a[data-section-id="entorno"]')).toHaveAttribute(
        'aria-current',
        'true',
        { timeout: 3000 },
      );

      await page.evaluate(() => {
        const plantas = document.getElementById('plantas');
        if (plantas) {
          const top = plantas.getBoundingClientRect().top + window.scrollY - 150;
          window.scrollTo({ top: Math.max(0, top), behavior: 'instant' as ScrollBehavior });
        }
      });
      await expect(plantasPill).toHaveAttribute('aria-current', 'true', { timeout: 3000 });

      // 3. Scroll to #condicoes, then scroll UP into #plantas
      await page.evaluate(() => {
        const condicoes = document.getElementById('condicoes');
        if (condicoes) {
          const top = condicoes.getBoundingClientRect().top + window.scrollY - 160;
          window.scrollTo({ top: Math.max(0, top), behavior: 'instant' as ScrollBehavior });
        }
      });
      await expect(page.locator('a[data-section-id="condicoes"]')).toHaveAttribute(
        'aria-current',
        'true',
        { timeout: 3000 },
      );

      await page.evaluate(() => {
        const plantas = document.getElementById('plantas');
        if (plantas) {
          const top = plantas.getBoundingClientRect().top + window.scrollY - 150;
          window.scrollTo({ top: Math.max(0, top), behavior: 'instant' as ScrollBehavior });
        }
      });
      await expect(plantasPill).toHaveAttribute('aria-current', 'true', { timeout: 3000 });
    });

    test(`${viewport.name}: direct hash navigation to /lancamentos/prime-view#plantas lands heading below sticky bar`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/lancamentos/prime-view#plantas', { waitUntil: 'load' });
      await dismissConsentIfVisible(page);

      const heading = page.locator('#floor-plans-heading');
      await expect(heading).toBeVisible({ timeout: 10000 });
      await waitForScrollToSettle(page);

      const headingTop = await heading.evaluate((el) => el.getBoundingClientRect().top);
      const navBottom = await page
        .locator('nav[aria-label="Seções do empreendimento"]')
        .evaluate((el) => el.getBoundingClientRect().bottom);

      expect(headingTop).toBeGreaterThanOrEqual(navBottom);
      await expect(page.locator('#plantas')).toHaveCount(1);
    });
  }
});
