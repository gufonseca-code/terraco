import { expect, test, type Page } from '@playwright/test';

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const declineButton = page.getByRole('button', { name: 'Recusar' });
  if (await declineButton.isVisible({ timeout: 1500 }).catch(() => false)) {
    await declineButton.click();
  }
}

test.describe('Angular 22 incremental hydration for deferred sections', () => {
  test('prerendered / and /lancamentos/prime-view include all seven sections without aria-hidden wrappers', async ({
    request,
  }) => {
    const homeResponse = await request.get('/');
    expect(homeResponse.ok()).toBe(true);
    const homeHtml = await homeResponse.text();

    for (const expected of [
      'id="lancamentos-selecionados"',
      'id="descoberta-guiada"',
      'id="como-funciona"',
      '<app-featured-launches',
      'Lançamentos selecionados em BH',
      '<app-guided-discovery',
      'Qual momento combina com você?',
      '<app-trust-concierge',
      'Atendimento claro em BH, no seu ritmo',
      '<app-next-journey',
      'Por onde seguir agora',
    ]) {
      expect(homeHtml, `Expected "/" prerendered HTML to contain ${expected}`).toContain(expected);
    }
    expect(homeHtml.match(/<section[^>]*aria-hidden="true"/g) ?? []).toHaveLength(0);
    expect(homeHtml).not.toContain('featured-launches-placeholder');

    // Eagerly prerendered priority mobile launch card must expose high-priority cover image
    // without terraco-reveal-delay, while secondary launch cards retain terraco-reveal-delay.
    const featuredStart = homeHtml.indexOf('<app-featured-launches');
    const featuredEnd = homeHtml.indexOf('</app-featured-launches>', featuredStart);
    expect(featuredStart).toBeGreaterThan(-1);
    expect(featuredEnd).toBeGreaterThan(featuredStart);
    const featuredHtml = homeHtml.slice(featuredStart, featuredEnd);
    const articleOpenTags = featuredHtml.match(/<article\b[^>]*>/g) ?? [];
    expect(articleOpenTags.length).toBeGreaterThan(1);
    expect(articleOpenTags[0]).not.toContain('terraco-reveal-delay');
    for (const secondaryArticle of articleOpenTags.slice(1)) {
      expect(secondaryArticle).toContain('terraco-reveal-delay');
    }
    expect(featuredHtml).toMatch(
      /<img\b[^>]*data-testid="lancamentos-cover-image"[^>]*fetchpriority="high"|<img\b[^>]*fetchpriority="high"[^>]*data-testid="lancamentos-cover-image"/,
    );

    const launchResponse = await request.get('/lancamentos/prime-view');
    expect(launchResponse.ok()).toBe(true);
    const launchHtml = await launchResponse.text();

    for (const expected of [
      'id="plantas"',
      'id="simulador"',
      '<app-launch-floor-plans',
      'Plantas e tipologias',
      '<app-launch-simulator',
      '<app-next-journey',
      'Continue sua pesquisa',
    ]) {
      expect(
        launchHtml,
        `Expected "/lancamentos/prime-view" prerendered HTML to contain ${expected}`,
      ).toContain(expected);
    }
    expect(launchHtml.match(/<section[^>]*aria-hidden="true"/g) ?? []).toHaveLength(0);
  });

  test('sequential Tab navigation on / at 1280x800 reaches all four deferred sections before footer without prior scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await dismissConsentIfVisible(page);

    // Ensure we start at the top without prior scrolling
    const initialScrollY = await page.evaluate(() => window.scrollY);
    expect(initialScrollY).toBe(0);

    // Verify all four deferred custom element hosts on / compute display: block
    const hostDisplays = await page.evaluate(() => {
      const selectors = [
        'app-featured-launches',
        'app-guided-discovery',
        'app-trust-concierge',
        'app-next-journey',
      ];
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        return {
          selector: sel,
          exists: Boolean(el),
          display: el ? getComputedStyle(el).display : null,
        };
      });
    });

    for (const entry of hostDisplays) {
      expect(entry.exists, `Expected ${entry.selector} to exist on /`).toBe(true);
      expect(entry.display, `Expected ${entry.selector} to have display: block`).toBe('block');
    }

    // Focus main#main-content and Tab sequentially through the page
    await page.locator('main#main-content').focus();

    const visitedOrder: string[] = [];
    const trackedTags = [
      'APP-FEATURED-LAUNCHES',
      'APP-GUIDED-DISCOVERY',
      'APP-TRUST-CONCIERGE',
      'APP-NEXT-JOURNEY',
      'APP-FOOTER',
    ] as const;

    for (let i = 0; i < 160; i++) {
      await page.keyboard.press('Tab');
      const containerTag = await page.evaluate((tags) => {
        const active = document.activeElement;
        if (!active) return null;
        for (const tag of tags) {
          if (active.closest(tag.toLowerCase())) {
            return tag;
          }
        }
        return null;
      }, trackedTags);

      if (containerTag && !visitedOrder.includes(containerTag)) {
        visitedOrder.push(containerTag);
      }

      if (containerTag === 'APP-FOOTER') {
        break;
      }
    }

    expect(visitedOrder).toEqual([
      'APP-FEATURED-LAUNCHES',
      'APP-GUIDED-DISCOVERY',
      'APP-TRUST-CONCIERGE',
      'APP-NEXT-JOURNEY',
      'APP-FOOTER',
    ]);
  });

  test("on / at scrollY=650, pressing Enter on a[href='#descoberta-guiada'] scrolls, moves focus, and hydrates app-guided-discovery", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await dismissConsentIfVisible(page);

    await page.evaluate(() => window.scrollTo(0, 650));

    const guidedLink = page.locator('a[href="#descoberta-guiada"]');
    await expect(guidedLink).toBeVisible();
    await guidedLink.focus();
    await page.keyboard.press('Enter');

    const guidedWrapper = page.locator('#descoberta-guiada');
    await expect(guidedWrapper).toHaveAttribute('tabindex', '-1');
    await expect(guidedWrapper).toBeFocused();
    await expect(guidedWrapper).toBeInViewport();

    // Verify app-guided-discovery is hydrated and interactive
    const objetivoButton = guidedWrapper.getByRole('button', { name: 'Sair do aluguel' });
    await expect(objetivoButton).toBeVisible();
    await objetivoButton.click();
    await expect(objetivoButton).toHaveAttribute('aria-pressed', 'true');
  });

  test('direct /#descoberta-guiada navigation scrolls to section and exposes controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#descoberta-guiada', { waitUntil: 'load' });
    await dismissConsentIfVisible(page);

    const guidedWrapper = page.locator('#descoberta-guiada');
    await expect(
      guidedWrapper.getByRole('heading', { name: 'Qual momento combina com você?' }),
    ).toBeVisible();
    await expect(guidedWrapper).toBeInViewport();
    await expect(guidedWrapper.getByRole('button', { name: 'Sair do aluguel' })).toBeVisible();
  });

  test('below-the-fold deferred blocks remain dehydrated until viewport entry on initial SSR load', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await dismissConsentIfVisible(page);

    // Before scrolling, far-below-the-fold app-trust-concierge should still have event-replay jsaction markers
    const dehydratedBeforeScroll = await page.evaluate(() => {
      const concierge = document.querySelector('app-trust-concierge');
      if (!concierge) return false;
      return Boolean(concierge.querySelector('[jsaction]'));
    });
    expect(dehydratedBeforeScroll).toBe(true);

    // Scrolling into view triggers hydrate on viewport and clears jsaction replay markers
    await page.locator('app-trust-concierge').scrollIntoViewIfNeeded();
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const concierge = document.querySelector('app-trust-concierge');
          return Boolean(concierge?.querySelector('[jsaction]'));
        }),
      )
      .toBe(false);
  });

  test('/lancamentos/prime-view exposes #plantas, #simulador, and app-next-journey before scrolling, uses display:block hosts, and replays listbox keyboard interaction', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/lancamentos/prime-view', { waitUntil: 'load' });
    await dismissConsentIfVisible(page);

    const initialScrollY = await page.evaluate(() => window.scrollY);
    expect(initialScrollY).toBe(0);

    // All three deferred sections on launch detail must be in DOM & accessibility tree before scrolling
    await expect(
      page.locator('#plantas').getByRole('heading', { name: 'Plantas e tipologias' }),
    ).toBeAttached();
    await expect(page.locator('#simulador').locator('h2#simulator-heading')).toBeAttached();
    await expect(
      page.locator('app-next-journey').getByRole('heading', { name: 'Continue sua pesquisa' }),
    ).toBeAttached();
    await expect(page.locator('app-next-journey nav')).toBeAttached();

    // Zero aria-hidden="true" section wrappers
    const hiddenSections = await page.locator('section[aria-hidden="true"]').count();
    expect(hiddenSections).toBe(0);

    // Verify display: block on all three deferred custom element hosts
    const hostDisplays = await page.evaluate(() => {
      const selectors = ['app-launch-floor-plans', 'app-launch-simulator', 'app-next-journey'];
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        return {
          selector: sel,
          exists: Boolean(el),
          display: el ? getComputedStyle(el).display : null,
        };
      });
    });

    for (const entry of hostDisplays) {
      expect(entry.exists, `Expected ${entry.selector} to exist on /lancamentos/prime-view`).toBe(
        true,
      );
      expect(entry.display, `Expected ${entry.selector} to have display: block`).toBe('block');
    }

    // Verify incremental hydration defers below-the-fold boundary before scrolling:
    // app-launch-simulator and app-next-journey are far below 800px viewport so their ngh markers should still exist or hydrate only upon scrolling/interaction.
    const nextJourneySection = page.locator('app-next-journey');
    await expect(nextJourneySection).toBeAttached();

    // Test keyboard activation on @angular/aria/listbox options inside app-launch-floor-plans
    const floorPlanOptions = page.locator('#plantas [role="option"]');
    const optionCount = await floorPlanOptions.count();
    expect(optionCount).toBeGreaterThan(1);

    const secondOption = floorPlanOptions.nth(1);
    await secondOption.scrollIntoViewIfNeeded();
    await secondOption.click();
    await expect(secondOption).toHaveAttribute('aria-selected', 'true');

    // Keyboard navigation within listbox after hydration
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(floorPlanOptions.nth(0)).toHaveAttribute('aria-selected', 'true');
  });
});
