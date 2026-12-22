import { expect, test } from '@playwright/test';

const SKIP_LINK_ROUTES = [
  '/',
  '/lancamentos',
  '/lancamentos/prime-view',
  '/bairros',
  '/bairros/estoril',
  '/privacidade',
  '/termos',
  '/not-found',
] as const;

test.describe('Main landmark IDs and layout focus management', () => {
  test('first-load consent banner stays visible without stealing focus from document.body', async ({
    page,
  }) => {
    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();

    const activeTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(activeTag).toBe('BODY');

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Pular para o conteúdo' });
    await expect(skipLink).toBeFocused();
  });

  test('skip-link moves focus to main#main-content across all routes', async ({ page }) => {
    for (const route of SKIP_LINK_ROUTES) {
      await page.goto(route);

      const main = page.locator('main#main-content');
      await expect(main).toHaveCount(1);
      await expect(main).toHaveAttribute('tabindex', '-1');

      await page.keyboard.press('Tab');
      const skipLink = page.getByRole('link', { name: 'Pular para o conteúdo' });
      await expect(skipLink).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(main).toBeFocused();
      expect(new URL(page.url()).pathname).toBe(route);
    }
  });

  test('footer Cookies button focuses reopened consent banner and restores focus on Accept, Decline, X, and Escape', async ({
    page,
  }) => {
    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Recusar' }).click();
    await expect(banner).toBeHidden();

    const cookiesButton = page.locator('footer').getByRole('button', { name: 'Cookies' });
    await cookiesButton.scrollIntoViewIfNeeded();

    const reopenedBanner = page.getByRole('region', {
      name: 'Preferências de cookies',
    });

    // 1. Accept
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 2. Decline
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner.getByRole('button', { name: 'Recusar' }).click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 3. Dismiss via X
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await reopenedBanner.getByRole('button', { name: 'Fechar preferências de cookies' }).click();
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();

    // 4. Dismiss via Escape
    await cookiesButton.click();
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(reopenedBanner).toBeHidden();
    await expect(cookiesButton).toBeFocused();
  });

  test('first-visit consent banner dismissal moves focus to main#main-content across Aceitar, Recusar, close button, and Escape', async ({
    page,
  }) => {
    const actions: { name: string; dismiss: () => Promise<void> }[] = [
      {
        name: 'Aceitar',
        dismiss: async () => {
          const btn = page
            .getByRole('region', { name: 'Seus dados, sua escolha' })
            .getByRole('button', { name: 'Aceitar' });
          await btn.focus();
          await page.keyboard.press('Enter');
        },
      },
      {
        name: 'Recusar',
        dismiss: async () => {
          const btn = page
            .getByRole('region', { name: 'Seus dados, sua escolha' })
            .getByRole('button', { name: 'Recusar' });
          await btn.focus();
          await page.keyboard.press('Enter');
        },
      },
      {
        name: 'close button',
        dismiss: async () => {
          const btn = page
            .getByRole('region', { name: 'Seus dados, sua escolha' })
            .getByRole('button', { name: 'Fechar aviso de cookies' });
          await btn.focus();
          await page.keyboard.press('Enter');
        },
      },
      {
        name: 'Escape',
        dismiss: async () => {
          await page.keyboard.press('Escape');
        },
      },
    ];

    for (const action of actions) {
      await page.goto('/');
      await page.evaluate(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
      });
      await page.reload();

      const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
      await expect(banner).toBeVisible();

      await action.dismiss();
      await expect(banner).toBeHidden();
      await expect(page.locator('main#main-content')).toBeFocused();
    }
  });

  test('reopening consent banner via keyboard shows a visible 2px focus outline and sets root scroll padding while open', async ({
    page,
  }) => {
    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();

    const openBannerHeight = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height').trim(),
    );
    expect(openBannerHeight).toMatch(/^\d+px$/);

    await banner.getByRole('button', { name: 'Recusar' }).click();
    await expect(banner).toBeHidden();

    const closedBannerHeight = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--terraco-bottom-banner-height').trim(),
    );
    expect(closedBannerHeight).toBe('');

    const cookiesButton = page.locator('footer').getByRole('button', { name: 'Cookies' });
    await cookiesButton.scrollIntoViewIfNeeded();
    await cookiesButton.focus();
    await page.keyboard.press('Enter');

    const reopenedBanner = page.getByRole('region', { name: 'Preferências de cookies' });
    await expect(reopenedBanner).toBeVisible();
    await expect(reopenedBanner).toBeFocused();

    const outline = await reopenedBanner.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(outline.outlineStyle).toBe('solid');
    expect(outline.outlineWidth).toBe('2px');
  });

  test('mobile navigation drawer keeps toggle interactive above backdrop, includes it in Tab order, and manages focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bairros');

    const menuToggle = page.getByRole('button', {
      name: 'Abrir menu de navegação',
    });
    await expect(menuToggle).toBeVisible();
    await menuToggle.click();

    const closeToggle = page
      .getByTestId('site-navbar')
      .getByRole('button', { name: 'Fechar menu de navegação' });
    const dialog = page.locator('#navbar-mobile-sheet');
    const innerCloseBtn = dialog.getByRole('button', { name: 'Fechar menu de navegação' });
    const backdrop = page.getByTestId('navbar-mobile-backdrop');

    await expect(dialog).toBeVisible();
    await expect(backdrop).toBeVisible();
    await expect(closeToggle).toBeVisible();
    await expect(innerCloseBtn).toBeVisible();

    // Dialog must be non-modal and toggle button must remain uncovered and clickable above backdrop
    const hitCheck = await page.evaluate(() => {
      const sheet = document.getElementById('navbar-mobile-sheet');
      const toggle = document.querySelector<HTMLButtonElement>('button.terraco-nav-menu-trigger');
      if (!sheet || !toggle) return null;
      const rect = toggle.getBoundingClientRect();
      const topEl = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      return {
        isModal: sheet.matches(':modal'),
        toggleHit: !!topEl && (topEl === toggle || toggle.contains(topEl)),
      };
    });
    expect(hitCheck).toEqual({ isModal: false, toggleHit: true });

    const inicioLink = dialog.getByRole('link', { name: 'Início' });
    const lancamentosLink = dialog.getByRole('link', { name: 'Lançamentos' });
    const bairrosLink = dialog.getByRole('link', { name: 'Bairros' });
    const contatoLink = dialog.getByRole('link', { name: 'Contato' });

    await expect(innerCloseBtn).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(inicioLink).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(lancamentosLink).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(bairrosLink).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(contatoLink).toBeFocused();

    // Tab wraps to toggle button, then back to inner close button
    await page.keyboard.press('Tab');
    await expect(closeToggle).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(innerCloseBtn).toBeFocused();

    // Shift+Tab moves from inner close button to toggle button, then wraps to last link
    await page.keyboard.press('Shift+Tab');
    await expect(closeToggle).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(contatoLink).toBeFocused();

    // Escape closes drawer and restores focus to menu toggle button
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(backdrop).toBeHidden();
    await expect(page.getByRole('button', { name: 'Abrir menu de navegação' })).toBeFocused();

    // Clicking the inner close button closes the drawer and restores focus to toggle button
    await menuToggle.click();
    await expect(dialog).toBeVisible();
    await innerCloseBtn.click();
    await expect(dialog).toBeHidden();
    await expect(backdrop).toBeHidden();
    await expect(menuToggle).toBeFocused();

    // Clicking the expanded toggle button closes the drawer
    await menuToggle.click();
    await expect(dialog).toBeVisible();
    await closeToggle.click();
    await expect(dialog).toBeHidden();
    await expect(menuToggle).toBeFocused();

    // Clicking the backdrop closes the drawer and restores focus to toggle button
    await menuToggle.click();
    await expect(dialog).toBeVisible();
    await backdrop.click({ position: { x: 10, y: 500 } });
    await expect(dialog).toBeHidden();
    await expect(menuToggle).toBeFocused();

    // Crossing the 768px desktop breakpoint closes the drawer automatically
    await menuToggle.click();
    await expect(dialog).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 844 });
    await expect(dialog).not.toHaveAttribute('open');
    await expect(dialog).toBeHidden();
    await expect(backdrop).toBeHidden();

    // Resize back to mobile: drawer stays closed and navigating moves focus to main#main-content
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(dialog).toBeHidden();
    await menuToggle.click();
    await expect(dialog).toBeVisible();
    await lancamentosLink.click();
    await expect(page).toHaveURL(/\/lancamentos$/);
    await expect(dialog).toBeHidden();
    await expect(page.locator('main#main-content')).toBeFocused();
  });
});
