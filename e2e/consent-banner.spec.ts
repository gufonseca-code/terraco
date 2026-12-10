import { expect, test, type Page } from '@playwright/test';
import {
  acceptConsentBanner,
  declineConsentBanner,
  getConsentBanner,
  reopenConsentBannerFromFooter,
} from './helpers';

const BLOCKED_MEASUREMENT_PATTERNS = [
  'google-analytics.com',
  'googletagmanager.com',
  'facebook.com/tr',
  'connect.facebook.net',
];

test.describe('LGPD consent banner & privacy policy', () => {
  test('shows banner on first visit and makes no third-party measurement requests before consent', async ({
    page,
  }) => {
    const measurementRequests: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (BLOCKED_MEASUREMENT_PATTERNS.some((pattern) => url.includes(pattern))) {
        measurementRequests.push(url);
      }
    });

    await page.goto('/');

    const banner = getConsentBanner(page);
    await expect(banner).toBeVisible();
    await expect(banner.getByRole('heading', { name: 'Seus dados, sua escolha' })).toBeVisible();
    await expect(banner.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute(
      'href',
      '/privacidade',
    );
    await expect(banner.getByRole('button', { name: 'Aceitar' })).toBeVisible();
    await expect(banner.getByRole('button', { name: 'Recusar' })).toBeVisible();

    expect(measurementRequests).toEqual([]);
  });

  test('Accept persists consent in localStorage and hides banner on reload', async ({ page }) => {
    await page.goto('/');

    const banner = getConsentBanner(page);
    await acceptConsentBanner(page);

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: 'accepted' });
    expect(typeof stored?.timestamp).toBe('string');

    await page.reload();
    await expect(banner).toBeHidden();
  });

  test('Refuse persists consent in localStorage and hides banner on reload', async ({ page }) => {
    await page.goto('/');

    const banner = getConsentBanner(page);
    await declineConsentBanner(page);

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: 'declined' });
    expect(typeof stored?.timestamp).toBe('string');

    await page.reload();
    await expect(banner).toBeHidden();
  });

  test('Closing with X or Escape persists refusal on first visit while preserving accepted status on reopen', async ({
    page,
  }) => {
    await page.goto('/privacidade');

    const banner = getConsentBanner(page);
    const statusValue = page.getByTestId('consent-status-value');
    await expect(banner).toBeVisible();
    await expect(statusValue).toHaveText('Não definido');

    await banner.getByRole('button', { name: 'Fechar aviso de cookies' }).click();
    await expect(banner).toBeHidden();
    await expect(statusValue).toHaveText('Recusado');

    const storedAfterClose = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterClose).toMatchObject({ choice: 'declined' });

    await page.reload();
    await expect(banner).toBeHidden();
    await expect(statusValue).toHaveText('Recusado');

    // Clear storage to verify Escape on a fresh visit also persists refusal
    await page.evaluate(() => window.localStorage.removeItem('terraco-consent'));
    await page.reload();
    await expect(banner).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(banner).toBeHidden();
    await expect(statusValue).toHaveText('Recusado');

    const storedAfterEsc = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterEsc).toMatchObject({ choice: 'declined' });

    await page.reload();
    await expect(banner).toBeHidden();

    // Accept, reopen via /privacidade control, and dismiss with X and Escape -> status stays Aceito
    const preferencesBtn = page.getByRole('button', { name: 'Alterar preferências de cookies' });
    await preferencesBtn.click();
    await acceptConsentBanner(page);
    await expect(statusValue).toHaveText('Aceito');

    await preferencesBtn.click();
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Fechar aviso de cookies' }).click();
    await expect(banner).toBeHidden();
    await expect(statusValue).toHaveText('Aceito');

    await preferencesBtn.click();
    await expect(banner).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(banner).toBeHidden();
    await expect(statusValue).toHaveText('Aceito');

    const storedAfterAcceptedDismiss = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterAcceptedDismiss).toMatchObject({ choice: 'accepted' });
  });

  test('Footer Cookies link reopens the banner after a choice was made', async ({ page }) => {
    await page.goto('/');

    await declineConsentBanner(page);
    await reopenConsentBannerFromFooter(page);
    await acceptConsentBanner(page);

    const stored = await page.evaluate(() => {
      const raw = window.localStorage.getItem('terraco-consent');
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored).toMatchObject({ choice: 'accepted' });
  });

  test('Privacy policy page displays updated LGPD content and inline consent revocation controls', async ({
    page,
  }) => {
    await setupStubbedAnalytics(page);
    await page.goto('/privacidade');

    await expect(
      page.getByRole('heading', { name: 'Política de Privacidade', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Atualizada em dezembro de 2026')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '1. O que coletamos e para quê' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '5. Seus direitos (LGPD, art. 18)' }),
    ).toBeVisible();

    const statusValue = page.getByTestId('consent-status-value');
    await expect(statusValue).toHaveText('Não definido');

    await acceptConsentBanner(page);
    await expect(statusValue).toHaveText('Aceito');
    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(1);

    const preferencesBtn = page.getByRole('button', { name: 'Alterar preferências de cookies' });
    await expect(preferencesBtn).toBeVisible();
    await preferencesBtn.click();

    const banner = getConsentBanner(page);
    await expect(banner).toBeVisible();
    await declineConsentBanner(page);

    await expect(statusValue).toHaveText('Recusado');
    const entriesAfterRevoke = await getDataLayerEntries(page);
    const lastConsentUpdate = [...(entriesAfterRevoke ?? [])]
      .reverse()
      .find((entry) => entry[0] === 'consent' && entry[1] === 'update');
    expect(lastConsentUpdate?.[2]).toEqual({ analytics_storage: 'denied' });
  });

  test('preserves initial document focus, moves visible focus on footer reopen, and enforces 44px touch targets without title overlap on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    await expect(banner).toBeVisible();

    // First-time auto-open must NOT steal focus from document.body, and Tab reaches skip link
    await expect
      .poll(async () => page.evaluate(() => document.activeElement === document.body))
      .toBe(true);

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused();

    // Compact mobile consent strip occupies < 100px (< 12% of 844px viewport)
    const bannerBox = await banner.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(bannerBox!.height).toBeLessThan(100);
    expect(844 - bannerBox!.y).toBeLessThan(100);

    // Verify 44px touch targets for close, Recusar, and Aceitar
    const closeBtn = banner.getByRole('button', {
      name: 'Fechar aviso de cookies',
    });
    const declineBtn = banner.getByRole('button', { name: 'Recusar' });
    const acceptBtn = banner.getByRole('button', { name: 'Aceitar' });
    const description = banner.locator('#consent-banner-description');

    await expect
      .poll(async () => (await closeBtn.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await closeBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await declineBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await acceptBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);

    // Ensure the 44x44 close button does not overlap the compact copy box
    const [closeBox, descBox] = await Promise.all([
      closeBtn.boundingBox(),
      description.boundingBox(),
    ]);
    expect(closeBox).not.toBeNull();
    expect(descBox).not.toBeNull();
    expect(descBox!.x + descBox!.width).toBeLessThanOrEqual(closeBox!.x + 1);

    // Dismiss and reopen via Footer Cookies (keyboard activation) -> focus lands on #bannerRef with visible outline
    await declineBtn.click();
    await expect(banner).toBeHidden();

    const footerCookiesBtn = page.locator('footer').getByRole('button', { name: 'Cookies' });
    await footerCookiesBtn.focus();
    await page.keyboard.press('Enter');
    await expect(banner).toBeVisible();

    await expect
      .poll(async () => banner.evaluate((el) => document.activeElement === el))
      .toBe(true);

    const outlineStyle = await banner.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: parseFloat(style.outlineWidth),
      };
    });
    expect(outlineStyle.outlineStyle).not.toBe('none');
    expect(outlineStyle.outlineWidth).toBeGreaterThanOrEqual(2);

    // Closing restores focus back to the Footer Cookies button
    await closeBtn.click();
    await expect(banner).toBeHidden();
    await expect
      .poll(async () => footerCookiesBtn.evaluate((el) => document.activeElement === el))
      .toBe(true);
  });
});

interface DataLayerPageView {
  page_path?: string;
  page_title?: string;
}

async function setupStubbedAnalytics(page: Page) {
  const gtagScriptRequests: string[] = [];
  const gaCollectRequests: string[] = [];

  await page.addInitScript(() => {
    window.__TERRACO_ENABLE_ANALYTICS_FOR_TEST__ = true;
  });

  await page.route('**/*googletagmanager.com/**', async (route) => {
    gtagScriptRequests.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: '/* stubbed gtag.js */',
    });
  });

  await page.route('**/*google-analytics.com/**', async (route) => {
    gaCollectRequests.push(route.request().url());
    await route.fulfill({ status: 204, body: '' });
  });

  return { gtagScriptRequests, gaCollectRequests };
}

async function getDataLayerEntries(page: Page): Promise<unknown[][] | null> {
  return page.evaluate(() => {
    const dl = window.dataLayer;
    if (!Array.isArray(dl)) {
      return null;
    }
    return dl.map((entry) =>
      Array.isArray(entry) ? entry : Array.from(entry as ArrayLike<unknown>),
    );
  });
}

function getPageViews(entries: unknown[][] | null): DataLayerPageView[] {
  if (!entries) {
    return [];
  }
  return entries
    .filter((entry) => entry[0] === 'event' && entry[1] === 'page_view')
    .map((entry) => (entry[2] ?? {}) as DataLayerPageView);
}

test.describe('Consent-gated GA4 analytics', () => {
  test('never loads gtag or writes dataLayer before consent or after decline', async ({ page }) => {
    const { gtagScriptRequests, gaCollectRequests } = await setupStubbedAnalytics(page);

    await page.goto('/');

    const banner = getConsentBanner(page);
    await expect(banner).toBeVisible();

    expect(gtagScriptRequests).toEqual([]);
    expect(gaCollectRequests).toEqual([]);
    await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
    expect(await getDataLayerEntries(page)).toBeNull();

    await declineConsentBanner(page);

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page.locator('footer').getByRole('link', { name: 'Privacidade' }).click();
    await expect(page).toHaveURL(/\/privacidade$/);

    expect(gtagScriptRequests).toEqual([]);
    expect(gaCollectRequests).toEqual([]);
    await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
    expect(await getDataLayerEntries(page)).toBeNull();
  });

  test('loads gtag with Consent Mode v2 on accept and tracks exactly one page_view per SPA navigation', async ({
    page,
  }) => {
    const { gtagScriptRequests } = await setupStubbedAnalytics(page);

    await page.goto('/');

    await acceptConsentBanner(page);

    await expect.poll(() => gtagScriptRequests.length).toBe(1);
    expect(gtagScriptRequests[0]).toBe('https://www.googletagmanager.com/gtag/js?id=G-TM99M0DRMF');
    await expect(page.locator('#terraco-gtag-js')).toHaveCount(1);

    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(1);

    const initialEntries = await getDataLayerEntries(page);
    expect(initialEntries).not.toBeNull();

    const defaultIdx = initialEntries!.findIndex(
      (entry) => entry[0] === 'consent' && entry[1] === 'default',
    );
    const updateIdx = initialEntries!.findIndex(
      (entry) => entry[0] === 'consent' && entry[1] === 'update',
    );
    expect(defaultIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeGreaterThan(defaultIdx);
    expect(initialEntries![defaultIdx]?.[2]).toEqual({
      ad_storage: 'denied',
      analytics_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    expect(initialEntries![updateIdx]?.[2]).toEqual({
      analytics_storage: 'granted',
    });

    const configEntry = initialEntries!.find(
      (entry) => entry[0] === 'config' && entry[1] === 'G-TM99M0DRMF',
    );
    expect(configEntry?.[2]).toEqual({ send_page_view: false });

    expect(getPageViews(initialEntries)).toEqual([
      {
        page_path: '/',
        page_title: expect.stringContaining('Terraço'),
      },
    ]);

    // Navigate to /lancamentos
    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(2);
    let pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[1]).toEqual({
      page_path: '/lancamentos',
      page_title: expect.stringContaining('Lançamentos'),
    });

    // Navigate to a launch detail page
    await page.locator('a[href^="/lancamentos/"]').first().click();
    await expect(page).toHaveURL(/\/lancamentos\/[^/]+$/);

    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(3);
    pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[2]?.page_path).toMatch(/^\/lancamentos\/[^/]+$/);

    // Navigate to /privacidade
    await page.locator('footer').getByRole('link', { name: 'Privacidade' }).click();
    await expect(page).toHaveURL(/\/privacidade$/);

    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(4);
    pageViews = getPageViews(await getDataLayerEntries(page));
    expect(pageViews[3]).toEqual({
      page_path: '/privacidade',
      page_title: expect.stringContaining('Privacidade'),
    });
    expect(gtagScriptRequests.length).toBe(1);
  });

  test('revoking consent via footer Cookies button stops further page_views', async ({ page }) => {
    await setupStubbedAnalytics(page);

    await page.goto('/');

    await acceptConsentBanner(page);

    await expect.poll(async () => getPageViews(await getDataLayerEntries(page)).length).toBe(1);

    await reopenConsentBannerFromFooter(page);
    await declineConsentBanner(page);

    const entriesAfterRevoke = await getDataLayerEntries(page);
    const lastConsentUpdate = [...(entriesAfterRevoke ?? [])]
      .reverse()
      .find((entry) => entry[0] === 'consent' && entry[1] === 'update');
    expect(lastConsentUpdate?.[2]).toEqual({ analytics_storage: 'denied' });

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    await page.locator('footer').getByRole('link', { name: 'Privacidade' }).click();
    await expect(page).toHaveURL(/\/privacidade$/);

    // Give any async page_view timer a chance to fire if it were buggy.
    await page.waitForTimeout(100);
    expect(getPageViews(await getDataLayerEntries(page))).toHaveLength(1);
  });

  test('does not load gtag on localhost without test opt-in', async ({ page }) => {
    const measurementRequests: string[] = [];
    await page.route('**/*googletagmanager.com/**', async (route) => {
      measurementRequests.push(route.request().url());
      await route.abort();
    });
    await page.route('**/*google-analytics.com/**', async (route) => {
      measurementRequests.push(route.request().url());
      await route.abort();
    });

    await page.goto('/');

    await acceptConsentBanner(page);

    await page.locator('header').getByRole('link', { name: 'Lançamentos' }).first().click();
    await expect(page).toHaveURL(/\/lancamentos$/);

    expect(measurementRequests).toEqual([]);
    await expect(page.locator('#terraco-gtag-js')).toHaveCount(0);
  });
});
