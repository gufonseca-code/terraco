import { expect, test, type Locator } from '@playwright/test';

async function expectMinTouchTarget(
  locator: Locator,
  label: string,
  opts?: { minWidth?: number },
): Promise<void> {
  await expect(locator, `${label} should be visible`).toBeVisible();
  await expect
    .poll(async () => (await locator.boundingBox())?.height ?? 0, {
      message: `${label} height should be >= 44px`,
    })
    .toBeGreaterThanOrEqual(44);
  if (opts?.minWidth) {
    await expect
      .poll(async () => (await locator.boundingBox())?.width ?? 0, {
        message: `${label} width should be >= ${opts.minWidth}px`,
      })
      .toBeGreaterThanOrEqual(opts.minWidth);
  }
}

test.describe('Mobile (390x844) 44px touch targets & ARIA tabs', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('enforces >= 44px touch targets across home, catalog, neighborhood, and launch detail routes', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Consent banner controls (close, Recusar, Aceitar) + visible focus ring
    const banner = page.getByRole('region', {
      name: 'Seus dados, sua escolha',
    });
    await expect(banner).toBeVisible();
    await expectMinTouchTarget(
      banner.getByRole('button', { name: 'Fechar aviso de cookies' }),
      'Consent banner close button',
      { minWidth: 44 },
    );
    await expectMinTouchTarget(
      banner.getByRole('button', { name: 'Recusar' }),
      'Consent banner Recusar button',
    );
    await expectMinTouchTarget(
      banner.getByRole('button', { name: 'Aceitar' }),
      'Consent banner Aceitar button',
    );

    // Dismiss consent banner so below-the-fold controls are unobstructed
    await banner.getByRole('button', { name: 'Recusar' }).click();
    await expect(banner).toBeHidden();

    // 2. Hero search shortcut pills (neighborhoods + 2 quartos)
    const shortcutsNav = page.getByRole('navigation', {
      name: 'Atalhos de busca em BH',
    });
    const shortcutLinks = shortcutsNav.locator('a:visible');
    const shortcutCount = await shortcutLinks.count();
    expect(shortcutCount).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < shortcutCount; i++) {
      await expectMinTouchTarget(shortcutLinks.nth(i), `Hero shortcut pill #${i + 1}`);
    }

    // 3. M3 search bar clear-search button
    const searchInput = page.getByRole('combobox', {
      name: /Buscar por bairro ou lançamento/i,
    });
    await searchInput.fill('Estoril');
    await expectMinTouchTarget(
      page.getByRole('button', { name: 'Limpar busca' }),
      'Search bar clear button',
      { minWidth: 44 },
    );
    await page.getByRole('button', { name: 'Limpar busca' }).click();

    // 4. Featured launches catalog link
    const catalogLink = page.getByRole('link', {
      name: 'Ver catálogo completo',
    });
    await catalogLink.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(catalogLink, 'Ver catálogo completo link');

    // 5. Guided discovery objective entry link
    const guidedSection = page.locator('#descoberta-guiada');
    await guidedSection.scrollIntoViewIfNeeded();
    const guidedChip = guidedSection.getByRole('link', { name: 'Sair do aluguel' }).first();
    await expectMinTouchTarget(guidedChip, 'Guided discovery objective link');

    // 6. Editorial link (default sm size)
    const editorialLink = page.locator('app-editorial-link a:visible').first();
    await editorialLink.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(editorialLink, 'Editorial link');

    // 7. Favorites tray buttons & compare dialog Remover button
    await page.goto('/lancamentos');
    const favoriteBtn = page.locator('app-favorite-button button').first();
    await favoriteBtn.scrollIntoViewIfNeeded();
    await favoriteBtn.click();

    const tray = page.getByRole('complementary', {
      name: 'Lançamentos salvos',
    });
    await expect(tray).toBeVisible();
    const trayOpenBtn = tray.getByRole('button', { name: /Ver salvo|Comparar/ });
    const trayClearBtn = tray.getByRole('button', {
      name: 'Limpar lançamentos salvos',
    });
    await expectMinTouchTarget(trayOpenBtn, 'Favorites tray open button');
    await expectMinTouchTarget(trayClearBtn, 'Favorites tray Limpar button');

    await trayOpenBtn.click();
    const removeBtn = page
      .locator('dialog[open]')
      .getByRole('button', { name: /Remover .* dos salvos/ })
      .first();
    await expectMinTouchTarget(removeBtn, 'Favorites dialog Remover button');
    await page.locator('dialog[open]').getByRole('button', { name: 'Fechar comparador' }).click();

    // 8. Bairro detail otherBairros chips
    await page.goto('/bairros/estoril');
    const otherBairroLink = page
      .locator('a[href^="/bairros/"]')
      .filter({ hasText: /Prado|Santa Efigênia|Serrano|Buritis/ })
      .first();
    await otherBairroLink.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(otherBairroLink, 'Bairro detail otherBairros chip');

    // 9. Launch simulator range slider (#simulator-direct-value)
    await page.goto('/lancamentos/prime-view');
    const directSlider = page.locator('#simulator-direct-value');
    await directSlider.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(directSlider, 'Launch simulator direct range slider');
  });

  test('exposes tablist, tab, aria-controls, and tabpanel roles with arrow-key switching on /lancamentos/prime-view', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco-consent',
        JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
      );
    });

    await page.goto('/lancamentos/prime-view');

    // 1. #pilares ("Dimensões do empreendimento")
    const pilaresTablist = page.getByRole('tablist', {
      name: 'Dimensões do empreendimento',
    });
    await pilaresTablist.scrollIntoViewIfNeeded();
    await expect(pilaresTablist).toBeVisible();

    const pilaresTabs = pilaresTablist.getByRole('tab');
    const pilaresCount = await pilaresTabs.count();
    expect(pilaresCount).toBeGreaterThanOrEqual(2);

    const firstPilarTab = pilaresTabs.nth(0);
    const secondPilarTab = pilaresTabs.nth(1);
    await expect(firstPilarTab).toHaveAttribute('aria-selected', 'true');
    await expect(secondPilarTab).toHaveAttribute('aria-selected', 'false');

    await expect(async () => {
      const firstPilarPanelId = await firstPilarTab.getAttribute('aria-controls');
      const secondPilarPanelId = await secondPilarTab.getAttribute('aria-controls');
      expect(firstPilarPanelId).toBeTruthy();
      expect(secondPilarPanelId).toBeTruthy();
      await expect(page.locator(`#${firstPilarPanelId}`)).toHaveAttribute('role', 'tabpanel', {
        timeout: 500,
      });
      await expect(page.locator(`#${firstPilarPanelId}`)).toBeVisible({ timeout: 500 });
      await expect(page.locator(`#${secondPilarPanelId}`)).toBeHidden({ timeout: 500 });
    }).toPass({ timeout: 10_000 });

    await expect(async () => {
      await firstPilarTab.focus();
      await page.keyboard.press('ArrowRight');
      await expect(secondPilarTab).toBeFocused({ timeout: 500 });
    }).toPass({ timeout: 10_000 });

    await expect(secondPilarTab).toHaveAttribute('aria-selected', 'true');
    await expect(firstPilarTab).toHaveAttribute('aria-selected', 'false');
    const firstPilarPanelId = await firstPilarTab.getAttribute('aria-controls');
    const secondPilarPanelId = await secondPilarTab.getAttribute('aria-controls');
    expect(firstPilarPanelId).toBeTruthy();
    expect(secondPilarPanelId).toBeTruthy();
    await expect(page.locator(`#${secondPilarPanelId}`)).toBeVisible();
    await expect(page.locator(`#${firstPilarPanelId}`)).toBeHidden();

    // 2. #entorno ("Modo de deslocamento")
    const entornoTablist = page.getByRole('tablist', {
      name: 'Modo de deslocamento',
    });
    await entornoTablist.scrollIntoViewIfNeeded();
    await expect(entornoTablist).toBeVisible();

    const aPeTab = entornoTablist.getByRole('tab', { name: 'A pé' });
    const carroTab = entornoTablist.getByRole('tab', { name: 'De carro' });
    await expect(aPeTab).toHaveAttribute('aria-selected', 'true');
    await expect(carroTab).toHaveAttribute('aria-selected', 'false');

    const aPePanelId = await aPeTab.getAttribute('aria-controls');
    const carroPanelId = await carroTab.getAttribute('aria-controls');
    expect(aPePanelId).toBeTruthy();
    expect(carroPanelId).toBeTruthy();

    await expect(page.locator(`#${aPePanelId}`)).toHaveAttribute('role', 'tabpanel');
    await expect(page.locator(`#${aPePanelId}`)).toBeVisible();

    await aPeTab.focus();
    await page.keyboard.press('ArrowRight');

    await expect(carroTab).toBeFocused();
    await expect(carroTab).toHaveAttribute('aria-selected', 'true');
    await expect(aPeTab).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator(`#${carroPanelId}`)).toBeVisible();
    await expect(page.locator(`#${aPePanelId}`)).toBeHidden();

    // 3. #simulador ("Modo da simulação") on /lancamentos/brumadinho-165
    await page.goto('/lancamentos/brumadinho-165');
    const simTablist = page.getByRole('tablist', {
      name: 'Modo da simulação',
    });
    await simTablist.scrollIntoViewIfNeeded();
    await expect(simTablist).toBeVisible();

    const directTab = simTablist.getByRole('tab', { name: 'Fluxo direto' });
    const financingTab = simTablist.getByRole('tab', { name: 'Financiamento bancário' });
    const rentalTab = simTablist.getByRole('tab', { name: 'Locação e renda' });
    await expect(directTab).toHaveAttribute('aria-selected', 'true');
    await expect(financingTab).toHaveAttribute('aria-selected', 'false');
    await expect(rentalTab).toHaveAttribute('aria-selected', 'false');

    // <app-launch-simulator> uses @defer (on immediate; hydrate on viewport; hydrate on interaction);
    // retry focus + ArrowRight briefly so incremental hydration finishes attaching tablist listeners.
    await expect(async () => {
      await directTab.focus();
      await page.keyboard.press('ArrowRight');
      await expect(financingTab).toBeFocused({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await expect(financingTab).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowRight');
    await expect(rentalTab).toBeFocused();
    await expect(rentalTab).toHaveAttribute('aria-selected', 'true');

    const directPanelId = await directTab.getAttribute('aria-controls');
    const financingPanelId = await financingTab.getAttribute('aria-controls');
    const rentalPanelId = await rentalTab.getAttribute('aria-controls');
    expect(directPanelId).toBeTruthy();
    expect(financingPanelId).toBeTruthy();
    expect(rentalPanelId).toBeTruthy();

    await expect(page.locator(`#${rentalPanelId}`)).toHaveAttribute('role', 'tabpanel');
    await expect(page.locator(`#${rentalPanelId}`)).toBeVisible();
    await expect(page.locator(`#${financingPanelId}`)).toBeHidden();
    await expect(page.locator(`#${directPanelId}`)).toBeHidden();
  });
});
