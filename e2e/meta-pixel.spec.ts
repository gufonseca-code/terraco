import { expect, test, type Page } from '@playwright/test';

const EXPECTED_PIXEL_ID = '1201844808850647';

async function setupStubbedMetaPixel(page: Page) {
  const fbeventsRequests: string[] = [];
  const trRequests: string[] = [];

  await page.addInitScript(() => {
    (
      window as unknown as { __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean }
    ).__TERRACO_ENABLE_META_PIXEL_FOR_TEST__ = true;
  });

  await page.route('**/*connect.facebook.net/**', async (route) => {
    fbeventsRequests.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: '/* stubbed fbevents.js */',
    });
  });

  await page.route('**/*facebook.com/tr**', async (route) => {
    trRequests.push(route.request().url());
    await route.fulfill({ status: 204, body: '' });
  });

  return { fbeventsRequests, trRequests };
}

async function getFbqQueue(page: Page): Promise<unknown[][] | null> {
  return page.evaluate(() => {
    const fbq = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq;
    if (!fbq || !Array.isArray(fbq.queue)) {
      return null;
    }
    return fbq.queue.map((entry) => Array.from(entry));
  });
}

function getTrackCalls(queue: unknown[][] | null, eventName: string) {
  if (!queue) {
    return [];
  }
  return queue.filter(
    (entry) => (entry[0] === 'track' || entry[0] === 'trackCustom') && entry[1] === eventName,
  );
}

test.describe('Consent-gated Meta Pixel & WhatsAppClick', () => {
  test('never loads fbevents.js or creates fbq before consent or after decline across routes', async ({
    page,
  }) => {
    const { fbeventsRequests, trRequests } = await setupStubbedMetaPixel(page);

    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();

    expect(fbeventsRequests).toEqual([]);
    expect(trRequests).toEqual([]);
    await expect(page.locator('script[src*="connect.facebook.net"]')).toHaveCount(0);
    expect(await getFbqQueue(page)).toBeNull();

    await banner.getByRole('button', { name: 'Recusar' }).click();
    await expect(banner).toBeHidden();

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page.locator('a[href^="/lancamentos/"]').first().click();
    await expect(page).toHaveURL(/\/lancamentos\/[^/]+$/);

    expect(fbeventsRequests).toEqual([]);
    expect(trRequests).toEqual([]);
    await expect(page.locator('script[src*="connect.facebook.net"]')).toHaveCount(0);
    expect(await getFbqQueue(page)).toBeNull();
  });

  test('loads fbevents.js on accept, initializes configured Pixel ID, and tracks exactly one PageView per route', async ({
    page,
  }) => {
    const { fbeventsRequests } = await setupStubbedMetaPixel(page);

    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(banner).toBeHidden();

    await expect.poll(() => fbeventsRequests.length).toBe(1);
    expect(fbeventsRequests[0]).toBe('https://connect.facebook.net/en_US/fbevents.js');
    await expect(page.locator('#terraco-meta-pixel-js')).toHaveCount(1);

    await expect
      .poll(async () => getTrackCalls(await getFbqQueue(page), 'PageView').length)
      .toBe(1);

    const queue = await getFbqQueue(page);
    expect(queue).not.toBeNull();
    expect(queue!.find((entry) => entry[0] === 'init')).toEqual(['init', EXPECTED_PIXEL_ID]);

    // Navigate to /lancamentos
    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await expect
      .poll(async () => getTrackCalls(await getFbqQueue(page), 'PageView').length)
      .toBe(2);

    // Navigate to a launch detail page
    await page.locator('a[href^="/lancamentos/"]').first().click();
    await expect(page).toHaveURL(/\/lancamentos\/[^/]+$/);

    await expect
      .poll(async () => getTrackCalls(await getFbqQueue(page), 'PageView').length)
      .toBe(3);
    expect(fbeventsRequests.length).toBe(1);
  });

  test('fires WhatsAppClick with content_name and page_path while preserving wa.me UTM navigation', async ({
    page,
    context,
  }) => {
    await setupStubbedMetaPixel(page);

    await context.route('https://wa.me/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html><body>WhatsApp Stub</body></html>',
      });
    });

    await page.goto('/?utm_source=meta&utm_medium=cpc&utm_campaign=lancamento_bh');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await banner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(banner).toBeHidden();

    // Click footer WhatsApp link on home page
    const footerWaLink = page.locator('footer a[href^="https://wa.me/"]').first();
    await footerWaLink.scrollIntoViewIfNeeded();
    const [homePopup] = await Promise.all([context.waitForEvent('page'), footerWaLink.click()]);
    await homePopup.waitForLoadState('domcontentloaded');
    const homeWaUrl = new URL(homePopup.url());
    expect(homeWaUrl.hostname).toBe('wa.me');
    expect(homeWaUrl.searchParams.get('utm_source')).toBe('meta');
    expect(homeWaUrl.searchParams.get('utm_medium')).toBe('cpc');
    expect(homeWaUrl.searchParams.get('utm_campaign')).toBe('lancamento_bh');
    await homePopup.close();

    let waClicks = getTrackCalls(await getFbqQueue(page), 'WhatsAppClick');
    expect(waClicks).toEqual([
      ['trackCustom', 'WhatsAppClick', { content_name: 'geral', page_path: '/' }],
    ]);

    // Navigate to a launch detail page and click a WhatsApp link there
    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page.locator('a[href^="/lancamentos/"]').first().click();
    await expect(page).toHaveURL(/\/lancamentos\/[^/]+$/);

    const detailPath = new URL(page.url()).pathname;
    const expectedSlug = detailPath.replace(/^\/lancamentos\//, '');

    const detailWaLink = page.locator('main a[href^="https://wa.me/"]').first();
    await detailWaLink.scrollIntoViewIfNeeded();
    const [detailPopup] = await Promise.all([context.waitForEvent('page'), detailWaLink.click()]);
    await detailPopup.waitForLoadState('domcontentloaded');
    const detailWaUrl = new URL(detailPopup.url());
    expect(detailWaUrl.hostname).toBe('wa.me');
    expect(detailWaUrl.searchParams.get('utm_source')).toBe('meta');
    expect(detailWaUrl.searchParams.get('utm_medium')).toBe('cpc');
    expect(detailWaUrl.searchParams.get('utm_campaign')).toBe('lancamento_bh');
    await detailPopup.close();

    waClicks = getTrackCalls(await getFbqQueue(page), 'WhatsAppClick');
    expect(waClicks).toHaveLength(2);
    expect(waClicks[1]).toEqual([
      'trackCustom',
      'WhatsAppClick',
      { content_name: expectedSlug, page_path: detailPath },
    ]);
  });

  test('revoking consent via footer Cookies button stops further PageView and WhatsAppClick events', async ({
    page,
    context,
  }) => {
    await setupStubbedMetaPixel(page);

    await context.route('https://wa.me/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html><body>WhatsApp Stub</body></html>',
      });
    });

    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await banner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(banner).toBeHidden();

    await expect
      .poll(async () => getTrackCalls(await getFbqQueue(page), 'PageView').length)
      .toBe(1);

    const cookiesButton = page.locator('footer').getByRole('button', { name: 'Cookies' });
    await cookiesButton.scrollIntoViewIfNeeded();
    await cookiesButton.click();

    const reopenedBanner = page.getByRole('region', { name: 'Preferências de cookies' });
    await expect(reopenedBanner).toBeVisible();
    await reopenedBanner.getByRole('button', { name: 'Recusar' }).click();
    await expect(reopenedBanner).toBeHidden();

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    const footerWaLink = page.locator('footer a[href^="https://wa.me/"]').first();
    await footerWaLink.scrollIntoViewIfNeeded();
    const [popup] = await Promise.all([context.waitForEvent('page'), footerWaLink.click()]);
    await popup.close();

    await page.waitForTimeout(100);
    const queue = await getFbqQueue(page);
    expect(queue).toContainEqual(['consent', 'grant']);
    expect(queue).toContainEqual(['consent', 'revoke']);
    expect(getTrackCalls(queue, 'PageView')).toHaveLength(1);
    expect(getTrackCalls(queue, 'WhatsAppClick')).toHaveLength(0);
  });

  test('does not load Meta Pixel on localhost without test opt-in', async ({ page }) => {
    const pixelRequests: string[] = [];
    await page.route('**/*connect.facebook.net/**', async (route) => {
      pixelRequests.push(route.request().url());
      await route.abort();
    });
    await page.route('**/*facebook.com/tr**', async (route) => {
      pixelRequests.push(route.request().url());
      await route.abort();
    });

    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await banner.getByRole('button', { name: 'Aceitar' }).click();
    await expect(banner).toBeHidden();

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    expect(pixelRequests).toEqual([]);
    await expect(page.locator('#terraco-meta-pixel-js')).toHaveCount(0);
    expect(await getFbqQueue(page)).toBeNull();
  });
});
