import { expect, test } from '@playwright/test';

test.describe('Stateless URL share buttons and /comparar route', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const copied: string[] = [];
      (window as unknown as { __copiedTexts?: string[] }).__copiedTexts = copied;
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: {
          writeText: async (text: string) => {
            copied.push(text);
          },
        },
      });
    });
  });

  test('copies launch share URL with UTM on catalog card without navigating away', async ({
    page,
  }) => {
    await page.goto('/lancamentos');

    const firstCard = page.locator('app-launch-card').first();
    const shareButton = firstCard.locator('app-share-button button');
    await expect(shareButton).toBeVisible();

    const box = await shareButton.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);

    await shareButton.click();

    await expect(page).toHaveURL(/\/lancamentos$/);
    await expect(firstCard.getByTestId('share-copied-badge')).toContainText('Link copiado');
    await expect(firstCard.getByTestId('share-live-status')).toHaveText('Link copiado');

    const copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ?? [],
    );
    expect(copied).toHaveLength(1);
    expect(copied[0]).toMatch(/\/lancamentos\/[^?]+\?utm_source=shared&utm_medium=copy_share$/);
  });

  test('copies launch share URL from detail hero and sticky section bar', async ({ page }) => {
    await page.goto('/lancamentos/prime-view');

    const heroShare = page.getByTestId('hero-desktop-share').locator('button');
    await expect(heroShare).toBeVisible();
    await heroShare.click();
    await expect(
      page.getByTestId('hero-desktop-share').getByTestId('share-copied-badge'),
    ).toContainText('Link copiado');

    const stickyShare = page.getByTestId('sticky-bar-share').locator('button');
    await expect(stickyShare).toBeVisible();
    await stickyShare.click();
    await expect(
      page.getByTestId('sticky-bar-share').getByTestId('share-copied-label'),
    ).toContainText('Link copiado');
  });

  test('renders /comparar?imoveis=prime-view,upside-square statelessly with SEO meta tags and allows saving to favorites', async ({
    page,
  }) => {
    const response = await page.goto('/comparar?imoveis=prime-view,upside-square');
    expect(response?.status()).toBe(200);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comparar lançamentos');
    await expect(page.getByTestId('comparar-col-prime-view')).toBeVisible();
    await expect(page.getByTestId('comparar-col-upside-square')).toBeVisible();

    await expect(page).toHaveTitle(/Prime View.*Upside Square.*Terraço/);
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).toBe('noindex, follow');
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(ogTitle).toContain('Prime View');
    expect(ogTitle).toContain('Upside Square');

    // Share comparison button copies stateless URL
    await page.getByTestId('comparar-share-button').locator('button').click();
    await expect(
      page.getByTestId('comparar-share-button').getByTestId('share-copied-pill'),
    ).toContainText('Link copiado');

    const copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ?? [],
    );
    expect(copied[0]).toContain('/comparar?imoveis=prime-view%2Cupside-square');

    // Save to local favorites non-destructively
    const saveBtn = page.getByTestId('comparar-save-favorites');
    await expect(saveBtn).toBeVisible();
    await saveBtn.click();
    await expect(saveBtn).toBeDisabled();
    await expect(saveBtn).toContainText('Salvo nos seus favoritos');

    const stored = await page.evaluate(() => window.localStorage.getItem('terraco:favoritos'));
    expect(JSON.parse(stored ?? '[]')).toEqual(['prime-view', 'upside-square']);
  });

  test('silently filters invalid slugs in ?imoveis= and shows empty state linking to /lancamentos', async ({
    page,
  }) => {
    const response = await page.goto('/comparar?imoveis=slug-inexistente,outro-invalido');
    expect(response?.status()).toBe(200);

    await expect(page.getByTestId('comparar-empty-state')).toBeVisible();
    const cta = page.getByTestId('comparar-empty-cta');
    await expect(cta).toHaveAttribute('href', '/lancamentos');
  });

  test('shares comparison from FavoritesTrayComponent and navigates to /comparar via navbar badge', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco:favoritos',
        JSON.stringify(['prime-view', 'upside-square']),
      );
    });

    await page.goto('/lancamentos');

    // Dismiss consent banner if visible so bottom tray is unobstructed
    const rejectConsent = page.getByRole('button', { name: 'Recusar' });
    if (await rejectConsent.isVisible()) {
      await rejectConsent.click();
    }

    // Open comparison modal from floating tray
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    await expect(page.getByTestId('favorites-tray-actions')).toBeVisible();

    // Share from modal copies /comparar?imoveis=...
    await page.getByTestId('favorites-tray-share').locator('button').click();
    await expect(
      page.getByTestId('favorites-tray-share').getByTestId('share-copied-pill'),
    ).toContainText('Link copiado');

    const copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts?: string[] }).__copiedTexts ?? [],
    );
    expect(copied[0]).toContain('/comparar?imoveis=prime-view%2Cupside-square');

    // Close modal and click navbar favorites badge to route to /comparar
    await page.getByRole('button', { name: 'Fechar comparador' }).click();
    const navBadge = page.getByTestId('navbar-favorites-desktop');
    await expect(navBadge).toHaveAttribute('href', '/comparar');
    await navBadge.click();

    await expect(page).toHaveURL(/\/comparar$/);
    await expect(page.getByTestId('comparar-col-prime-view')).toBeVisible();
    await expect(page.getByTestId('comparar-col-upside-square')).toBeVisible();
  });
});
