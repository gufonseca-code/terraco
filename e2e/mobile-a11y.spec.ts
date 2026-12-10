import { expect, test, type Locator } from '@playwright/test';
import { getConsentBanner } from './helpers';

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
    const catalogLink = page.locator('#lancamentos-selecionados').getByRole('link', {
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

  test('enforces >= 44x44px touch targets on breadcrumbs, card headings, map controls, and glossary triggers across all 6 routes', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco-consent',
        JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
      );
    });

    // 1. Breadcrumbs and neighborhood heading links on /bairros
    await page.goto('/bairros');
    await expectMinTouchTarget(
      page.locator('app-breadcrumb a').first(),
      'Bairros breadcrumb Início link',
      { minWidth: 44 },
    );
    await expectMinTouchTarget(
      page.locator('article h2 a').first(),
      'Bairros neighborhood heading link',
      { minWidth: 44 },
    );

    // 2. Breadcrumbs on /bairros/estoril (Início + Bairros)
    await page.goto('/bairros/estoril');
    const bairroBreadcrumbs = page.locator('app-breadcrumb a');
    await expect(bairroBreadcrumbs).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expectMinTouchTarget(bairroBreadcrumbs.nth(i), `Bairro detail breadcrumb #${i + 1}`, {
        minWidth: 44,
      });
    }

    // 3. Card heading links on / and /lancamentos
    await page.goto('/');
    const homeCardHeading = page.locator('app-launch-card h3 a').first();
    await homeCardHeading.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(homeCardHeading, 'Home launch card heading link', { minWidth: 44 });

    await page.goto('/lancamentos');
    await expectMinTouchTarget(
      page.locator('app-launch-card h2 a').first(),
      'Catalog launch card heading link',
      { minWidth: 44 },
    );

    // 4. Map pins, floating preview CTA, OpenStreetMap attribution link, and map list card heading on /lancamentos?visao=mapa
    await page.goto('/lancamentos?visao=mapa');
    const mapPin = page.locator('button.terraco-map-pin').first();
    await expectMinTouchTarget(mapPin, 'Map price pin button', { minWidth: 44 });
    await mapPin.click();

    await expectMinTouchTarget(page.getByTestId('map-preview-link'), 'Map preview CTA link', {
      minWidth: 44,
    });
    await expectMinTouchTarget(
      page.locator('[data-testid="map-attribution"] a'),
      'Map OpenStreetMap attribution link',
      { minWidth: 44 },
    );
    const mapListHeading = page.locator('app-launch-map-list-card h2 a').first();
    await mapListHeading.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(mapListHeading, 'Map list card heading link', { minWidth: 44 });

    // 5. Simulator glossary triggers (heading, inline, icon) on /lancamentos/brumadinho-165 without horizontal overflow
    await page.goto('/lancamentos/brumadinho-165');
    const simTablist = page.getByRole('tablist', { name: 'Modo da simulação' });
    await simTablist.scrollIntoViewIfNeeded();

    const headingGlossaryBtn = page.getByTestId('glossary-trigger-incc').first();
    await headingGlossaryBtn.scrollIntoViewIfNeeded();
    await expectMinTouchTarget(headingGlossaryBtn, 'Heading glossary trigger', { minWidth: 44 });

    await expect(async () => {
      await simTablist.getByRole('tab', { name: 'Financiamento bancário' }).click();
      await expect(page.getByTestId('glossary-trigger-ipca').first()).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await expectMinTouchTarget(
      page.getByTestId('glossary-trigger-ipca').first(),
      'Inline glossary trigger (IPCA)',
      { minWidth: 44 },
    );
    const hasFinancingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasFinancingOverflow).toBe(false);

    await simTablist.getByRole('tab', { name: 'Locação e renda' }).click();
    await expectMinTouchTarget(
      page.getByTestId('glossary-trigger-pre-ir').first(),
      'Icon glossary trigger (Pré-IR)',
      { minWidth: 44 },
    );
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

  for (const vp of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`keeps favorites tray and 2-column comparison dialog free of horizontal overflow on ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await page.goto('/lancamentos');

      // While consent banner is open on mobile, saving a launch defers the floating tray
      const consentBanner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
      await expect(consentBanner).toBeVisible();

      const favoriteButtons = page.locator('app-favorite-button button');
      await favoriteButtons.nth(0).click();

      const tray = page.getByRole('complementary', { name: 'Lançamentos salvos' });
      await expect(tray).toBeHidden();

      const bannerBox = await consentBanner.boundingBox();
      expect(bannerBox).not.toBeNull();
      expect(bannerBox!.height / vp.height).toBeLessThan(0.25);

      // Dismiss consent banner -> compact tray slides into view without overflow or button clipping
      await consentBanner.getByRole('button', { name: 'Recusar' }).click();
      await expect(consentBanner).toBeHidden();
      await expect(tray).toBeVisible();
      await tray.evaluate((el) => Promise.all(el.getAnimations().map((anim) => anim.finished)));

      for (const expectedCount of [1, 2, 3]) {
        if (expectedCount > 1) {
          await favoriteButtons.nth(expectedCount - 1).click();
        }

        await expect(tray.locator('app-share-button')).toBeVisible();

        const trayMetrics = await tray.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const buttons = Array.from(el.querySelectorAll('button'))
            .filter((btn) => btn.getClientRects().length > 0)
            .map((btn) => {
              const b = btn.getBoundingClientRect();
              return { left: b.left, right: b.right, width: b.width, height: b.height };
            });
          return {
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            left: rect.left,
            right: rect.right,
            viewportWidth: window.innerWidth,
            buttons,
          };
        });

        expect(trayMetrics.scrollWidth).toBeLessThanOrEqual(trayMetrics.clientWidth);
        expect(trayMetrics.left).toBeGreaterThanOrEqual(0);
        expect(trayMetrics.right).toBeLessThanOrEqual(trayMetrics.viewportWidth);
        expect(trayMetrics.buttons.length).toBeGreaterThanOrEqual(3);
        for (const btn of trayMetrics.buttons) {
          expect(btn.left).toBeGreaterThanOrEqual(0);
          expect(btn.right).toBeLessThanOrEqual(trayMetrics.viewportWidth);
          expect(btn.height).toBeGreaterThanOrEqual(44);
          expect(btn.width).toBeGreaterThanOrEqual(44);
        }
      }

      // Open tray share fallback menu and verify WhatsApp + Copy items render without clipping
      const trayShareBtn = tray.getByRole('button', { name: 'Compartilhar lançamentos salvos' });
      await trayShareBtn.click();
      const shareMenu = tray.getByRole('menu', { name: 'Compartilhar lançamentos salvos' });
      await expect(shareMenu).toBeVisible();
      await expect(shareMenu.getByRole('menuitem', { name: 'Enviar no WhatsApp' })).toBeVisible();
      await expect(shareMenu.getByRole('menuitem', { name: 'Copiar link' })).toBeVisible();
      const menuBox = await shareMenu.boundingBox();
      expect(menuBox).not.toBeNull();
      expect(menuBox!.x).toBeGreaterThanOrEqual(0);
      expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(vp.width);
      await page.keyboard.press('Escape');
      await expect(shareMenu).toBeHidden();

      // Open comparison dialog with 3 launches -> verify zero horizontal overflow & pagination
      await tray.getByRole('button', { name: 'Comparar' }).click();
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();

      const region = dialog.getByRole('region', { name: 'Tabela comparativa de lançamentos' });
      await expect(region.getByTestId('mobile-comparison-matrix')).toBeVisible();
      await expect(region.getByTestId('mobile-comparison-pagination')).toBeVisible();

      const overflow3 = await region.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(overflow3.scrollWidth).toBeLessThanOrEqual(overflow3.clientWidth);

      // Remove 1 launch -> 2 side-by-side columns, zero overflow, no pagination
      await dialog
        .getByRole('button', { name: /Remover .* dos salvos/ })
        .first()
        .click();
      await expect(region.getByTestId('mobile-comparison-pagination')).toBeHidden();

      const headerColumns = await region
        .getByTestId('mobile-comparison-headers')
        .locator('article')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
      expect(headerColumns).toHaveLength(2);
      expect(Math.abs(headerColumns[0]!.y - headerColumns[1]!.y)).toBeLessThanOrEqual(2);

      const overflow2 = await region.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(overflow2.scrollWidth).toBeLessThanOrEqual(overflow2.clientWidth);
    });

    test(`renders /lancamentos above-the-fold card, mobile filter sheet, clamped dropdown, and M3 chips on ${vp.width}x${vp.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'terraco-consent',
          JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
        );
      });

      await page.goto('/lancamentos');

      // 1. Compact control bar + first launch card visible above the fold
      const filtersBtn = page.getByTestId('mobile-filters-trigger');
      await expectMinTouchTarget(filtersBtn, 'Mobile Filtros trigger');

      const sortTrigger = page.locator('button[aria-controls="ordenar-filter-listbox"]');
      await expectMinTouchTarget(sortTrigger, 'Ordenar dropdown trigger');

      const firstCard = page.locator('[data-testid="lancamentos-grid"] app-launch-card').first();
      await expect(firstCard).toBeVisible();
      const firstCardBox = await firstCard.boundingBox();
      expect(firstCardBox).not.toBeNull();
      expect(firstCardBox!.y).toBeLessThan(vp.height - 60);

      // Controls row must fit within viewport without horizontal overflow
      const controlsMetrics = await page.getByTestId('explorer-controls-row').evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          right: rect.right,
          viewportWidth: window.innerWidth,
        };
      });
      expect(controlsMetrics.scrollWidth).toBeLessThanOrEqual(controlsMetrics.clientWidth + 1);
      expect(controlsMetrics.right).toBeLessThanOrEqual(controlsMetrics.viewportWidth + 1);

      // 2. Changing Ordenar alone keeps dropdown within viewport and never mounts active-filter-chips
      await sortTrigger.click();
      const sortListbox = page.locator('#ordenar-filter-listbox');
      await expect(sortListbox).toBeVisible();
      const sortBox = await sortListbox.boundingBox();
      expect(sortBox).not.toBeNull();
      expect(sortBox!.x).toBeGreaterThanOrEqual(0);
      expect(sortBox!.x + sortBox!.width).toBeLessThanOrEqual(vp.width + 1);

      await sortListbox.getByRole('option', { name: 'Menor preço' }).click();
      await expect(page).toHaveURL(/ordenar=menor-preco/);
      await expect(page.getByTestId('active-filter-chips')).toBeHidden();

      // 3. Open mobile filter sheet, apply 2 filters, verify URL update, close, and check focus restore
      await filtersBtn.click();
      const sheet = page.getByTestId('mobile-filters-sheet');
      await expect(sheet).toBeVisible();

      await sheet.getByRole('button', { name: 'Estoril', exact: true }).click();
      await sheet.getByRole('button', { name: '2 quartos', exact: true }).click();
      await expect(page).toHaveURL(/bairro=Estoril/);
      await expect(page).toHaveURL(/tipologia=2(\+|%20)quartos/);

      const applyBtn = sheet.getByTestId('mobile-filters-apply');
      await expect(applyBtn).toBeVisible();
      await applyBtn.click();
      await expect(sheet).toBeHidden();
      await expect(filtersBtn).toBeFocused();
      await expect(page.getByTestId('mobile-filters-badge')).toHaveText('2');

      // 4. Active chips use .terraco-m3-chip--active and keyboard dismissal restores focus
      const chipsRegion = page.getByTestId('active-filter-chips');
      await expect(chipsRegion).toBeVisible();
      const activeChips = chipsRegion.locator('button.terraco-m3-chip--active');
      await expect(activeChips).toHaveCount(2);

      await activeChips.first().focus();
      await page.keyboard.press('Enter');
      await expect(activeChips).toHaveCount(1);
      await expect(activeChips.first()).toBeFocused();

      await page.keyboard.press('Space');
      await expect(chipsRegion).toBeHidden();
      await expect(filtersBtn).toBeFocused();
    });
  }
});

test.describe('Navbar comparison trigger & resolved favorites', () => {
  test('mobile (390x844) opens comparison from navbar on /lancamentos while consent banner stays open and restores focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/lancamentos');

    const consentBanner = getConsentBanner(page);
    await expect(consentBanner).toBeVisible();

    const firstFavoriteBtn = page.locator('app-favorite-button button').first();
    await expect(firstFavoriteBtn).toBeVisible();
    await firstFavoriteBtn.click();

    // Floating tray stays deferred on mobile while consent banner is open
    await expect(page.locator('aside[aria-label="Lançamentos salvos"]')).toBeHidden();
    await expect(consentBanner).toBeVisible();

    // Navbar pill button is visible with >= 44x44 touch target
    const mobileCompareBtn = page.getByTestId('navbar-favorites-mobile');
    await expectMinTouchTarget(mobileCompareBtn, 'Mobile navbar comparison button', {
      minWidth: 44,
    });
    await expect(mobileCompareBtn).toHaveAttribute('aria-label', 'Comparar 1 lançamento salvo');
    await expect(mobileCompareBtn).toContainText('Comparar');
    await expect(mobileCompareBtn).toContainText('1');

    // Tapping opens the comparison dialog directly without leaving /lancamentos
    await mobileCompareBtn.click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/lancamentos');

    // Closing restores keyboard focus to the navbar button
    await dialog.getByRole('button', { name: 'Fechar comparador' }).click();
    await expect(dialog).toBeHidden();
    await expect(mobileCompareBtn).toBeFocused();
  });

  test('opens comparison from / and /bairros without changing route and filters removed slugs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco-consent',
        JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
      );
      window.localStorage.setItem(
        'terraco:favoritos',
        JSON.stringify(['prime-view', 'removed-launch-slug']),
      );
    });

    for (const route of ['/', '/bairros']) {
      await page.goto(route);

      const desktopCompareBtn = page.getByTestId('navbar-favorites-desktop');
      await expectMinTouchTarget(
        desktopCompareBtn,
        `Desktop navbar comparison button on ${route}`,
        {
          minWidth: 44,
        },
      );
      await expect(desktopCompareBtn).toHaveAttribute('aria-label', 'Comparar 1 lançamento salvo');
      await expect(desktopCompareBtn).toContainText('1');

      await desktopCompareBtn.click();
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(route);

      await dialog.getByRole('button', { name: 'Fechar comparador' }).click();
      await expect(dialog).toBeHidden();
      await expect(desktopCompareBtn).toBeFocused();
    }
  });

  test('hides navbar button and floating tray when all stored slugs are invalid', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco-consent',
        JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
      );
      window.localStorage.setItem(
        'terraco:favoritos',
        JSON.stringify(['removed-launch-1', 'removed-launch-2']),
      );
    });

    await page.goto('/bairros');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expect(page.getByTestId('navbar-favorites-desktop')).toBeHidden();
    await expect(page.getByTestId('navbar-favorites-mobile')).toBeHidden();
    await expect(page.locator('aside[aria-label="Lançamentos salvos"]')).toBeHidden();
  });
});
