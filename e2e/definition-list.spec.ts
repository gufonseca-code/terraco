import { expect, test, type Page } from '@playwright/test';

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const rejectButton = page.getByRole('button', { name: 'Recusar' });
  if (await rejectButton.isVisible().catch(() => false)) {
    await rejectButton.click();
  }
}

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

test.describe('Definition list markup and reading order on /lancamentos/brumadinho-165', () => {
  for (const viewport of VIEWPORTS) {
    test(`renders valid <dl> structure and <dt>-before-<dd> DOM order on ${viewport.name} (${viewport.width}x${viewport.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/lancamentos/brumadinho-165', { waitUntil: 'networkidle' });
      await dismissConsentIfVisible(page);

      const dlAudit = await page.evaluate(() => {
        const dls = Array.from(document.querySelectorAll('dl'));
        return dls.map((dl, dlIndex) => {
          const directChildTags = Array.from(dl.children).map((el) => el.tagName);
          const groups = Array.from(dl.children)
            .filter((el) => el.tagName === 'DIV')
            .map((div) => ({
              childTags: Array.from(div.children).map((el) => el.tagName),
            }));
          return { dlIndex, directChildTags, groups };
        });
      });

      expect(dlAudit.length).toBeGreaterThanOrEqual(4);

      for (const dl of dlAudit) {
        expect(
          dl.directChildTags.every((tag) => tag === 'DIV' || tag === 'DT' || tag === 'DD'),
          `dl[${dl.dlIndex}] has invalid direct children: ${dl.directChildTags.join(', ')}`,
        ).toBe(true);

        for (const group of dl.groups) {
          expect(
            group.childTags.every((tag) => tag === 'DT' || tag === 'DD'),
            `dl[${dl.dlIndex}] group has invalid children: ${group.childTags.join(', ')}`,
          ).toBe(true);
          expect(group.childTags.indexOf('DT')).toBe(0);
          expect(group.childTags.indexOf('DD')).toBeGreaterThan(group.childTags.lastIndexOf('DT'));
        }
      }

      const heroPriceNote = page
        .locator('dl dd')
        .filter({ hasText: 'Tabela BMO Participações, sujeita a alteração' });
      await expect(heroPriceNote).toBeVisible();

      const demandaIndicators = page.locator('#demanda dl > div');
      await expect(demandaIndicators).toHaveCount(4);

      for (let i = 0; i < 4; i += 1) {
        const indicator = demandaIndicators.nth(i);
        await expect(indicator).toBeVisible();

        const dt = indicator.locator('dt');
        const dd = indicator.locator('dd');
        await expect(dt).toBeVisible();
        await expect(dd).toBeVisible();

        // Confirm flex-col-reverse preserves visual layout (value displayed above label)
        const [dtBox, ddBox] = await Promise.all([dt.boundingBox(), dd.boundingBox()]);
        expect(dtBox).not.toBeNull();
        expect(ddBox).not.toBeNull();
        expect(ddBox!.y).toBeLessThan(dtBox!.y);
      }
    });
  }
});
