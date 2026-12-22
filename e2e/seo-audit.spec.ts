import { expect, test } from '@playwright/test';

const SITE_URL = 'https://meuterraco.com.br';

test.describe('SEO audit: redirects, filtered noindex, and route metadata', () => {
  test('redirects trailing-slash routes with HTTP 301 and preserves query parameters', async ({
    request,
  }) => {
    const cases: ReadonlyArray<{ readonly from: string; readonly expectedLocation: string }> = [
      { from: '/lancamentos/', expectedLocation: '/lancamentos' },
      { from: '/lancamentos/prime-view/', expectedLocation: '/lancamentos/prime-view' },
      { from: '/bairros/', expectedLocation: '/bairros' },
      { from: '/bairros/estoril/', expectedLocation: '/bairros/estoril' },
      { from: '/privacidade/', expectedLocation: '/privacidade' },
      { from: '/termos/', expectedLocation: '/termos' },
      { from: '/lancamentos/?bairro=Estoril', expectedLocation: '/lancamentos?bairro=Estoril' },
    ];

    for (const { from, expectedLocation } of cases) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), `status for ${from}`).toBe(301);
      expect(response.headers()['location'], `location for ${from}`).toBe(expectedLocation);
    }
  });

  test('sets robots noindex, follow on filtered /lancamentos views and restores index, follow when unfiltered', async ({
    page,
  }) => {
    await page.goto('/lancamentos');
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      'content',
      'index, follow',
    );
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${SITE_URL}/lancamentos`,
    );

    await page.goto('/lancamentos?bairro=Estoril');
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, follow',
    );
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${SITE_URL}/lancamentos`,
    );

    await page.goto('/lancamentos?q=studio');
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, follow',
    );
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      'href',
      `${SITE_URL}/lancamentos`,
    );

    await page.getByRole('button', { name: /Limpar filtros/i }).click();
    await page.waitForURL((url) => url.pathname === '/lancamentos' && url.search === '');
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
      'content',
      'index, follow',
    );
  });

  test('renders complete OG, Twitter, canonical, and JSON-LD metadata on /bairros and /bairros/*', async ({
    page,
    request,
  }) => {
    const routes: ReadonlyArray<{
      readonly path: string;
      readonly expectedTitlePattern: RegExp;
      readonly expectedOgImagePath: string;
      readonly expectedGraphTypes: readonly string[];
      readonly requireNonEmptyItemList: boolean;
    }> = [
      {
        path: '/bairros',
        expectedTitlePattern: /Bairros em Belo Horizonte \| Terraço/,
        expectedOgImagePath: '/images/lancamentos/prime-view/cover.webp',
        expectedGraphTypes: ['CollectionPage', 'BreadcrumbList'],
        requireNonEmptyItemList: true,
      },
      {
        path: '/bairros/estoril',
        expectedTitlePattern: /Estoril.*Terraço/,
        expectedOgImagePath: '/images/lancamentos/prime-view/cover.webp',
        expectedGraphTypes: ['BreadcrumbList', 'FAQPage', 'ItemList'],
        requireNonEmptyItemList: true,
      },
      {
        path: '/bairros/prado',
        expectedTitlePattern: /Prado.*Terraço/,
        expectedOgImagePath: '/images/lancamentos/brumadinho-165/localizacao-prado.webp',
        expectedGraphTypes: ['BreadcrumbList', 'FAQPage', 'ItemList'],
        requireNonEmptyItemList: true,
      },
      {
        path: '/bairros/buritis',
        expectedTitlePattern: /Buritis.*Terraço/,
        expectedOgImagePath: '/images/lancamentos/prime-view/piscina.webp',
        expectedGraphTypes: ['BreadcrumbList', 'FAQPage', 'ItemList'],
        requireNonEmptyItemList: false,
      },
    ];

    for (const entry of routes) {
      const ssrRes = await request.get(entry.path);
      expect(ssrRes.status(), `SSR status for ${entry.path}`).toBe(200);
      const ssrHtml = await ssrRes.text();
      expect(ssrHtml).toContain(`rel="canonical" href="${SITE_URL}${entry.path}"`);
      expect(ssrHtml).toContain(`${SITE_URL}${entry.expectedOgImagePath}`);
      expect(ssrHtml).toContain('application/ld+json');

      await page.goto(entry.path);
      await expect(page).toHaveTitle(entry.expectedTitlePattern);
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
        'content',
        'index, follow',
      );
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${SITE_URL}${entry.path}`,
      );
      await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute(
        'content',
        `${SITE_URL}${entry.path}`,
      );
      await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
        'content',
        `${SITE_URL}${entry.expectedOgImagePath}`,
      );
      await expect(page.locator('head meta[name="twitter:card"]')).toHaveAttribute(
        'content',
        'summary_large_image',
      );
      await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute(
        'content',
        `${SITE_URL}${entry.expectedOgImagePath}`,
      );

      const jsonLdText = await page
        .locator('head script[type="application/ld+json"]')
        .first()
        .textContent();
      expect(jsonLdText).toBeTruthy();
      const parsed = JSON.parse(jsonLdText ?? '{}') as {
        '@graph'?: Array<{
          '@type'?: string;
          numberOfItems?: number;
          mainEntity?: { '@type'?: string; numberOfItems?: number };
        }>;
      };
      const graph = parsed['@graph'] ?? [];
      expect(graph.map((node) => node['@type'])).toEqual(entry.expectedGraphTypes);

      if (entry.requireNonEmptyItemList) {
        const itemList =
          graph.find((node) => node['@type'] === 'ItemList') ??
          graph.find((node) => node['@type'] === 'CollectionPage')?.mainEntity;
        expect(itemList?.numberOfItems ?? 0).toBeGreaterThan(0);
      }
    }
  });

  test('renders complete canonical, OG, and Twitter metadata on /privacidade and /termos', async ({
    page,
    request,
  }) => {
    const legalRoutes: ReadonlyArray<{
      readonly path: string;
      readonly expectedTitle: string;
    }> = [
      { path: '/privacidade', expectedTitle: 'Política de Privacidade | Terraço' },
      { path: '/termos', expectedTitle: 'Termos de Uso da Plataforma | Terraço' },
    ];

    for (const entry of legalRoutes) {
      const ssrRes = await request.get(entry.path);
      expect(ssrRes.status(), `SSR status for ${entry.path}`).toBe(200);
      const ssrHtml = await ssrRes.text();
      expect(ssrHtml).toContain(`<title>${entry.expectedTitle}</title>`);
      expect(ssrHtml).toContain(`rel="canonical" href="${SITE_URL}${entry.path}"`);
      expect(ssrHtml).toContain(`name="twitter:title" content="${entry.expectedTitle}"`);

      await page.goto(entry.path);
      await expect(page).toHaveTitle(entry.expectedTitle);
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
        'content',
        'index, follow',
      );
      await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${SITE_URL}${entry.path}`,
      );
      await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute(
        'content',
        entry.expectedTitle,
      );
      await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute(
        'content',
        `${SITE_URL}${entry.path}`,
      );
      await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
        'content',
        /^https:\/\/meuterraco\.com\.br\//,
      );
      await expect(page.locator('head meta[name="twitter:card"]')).toHaveAttribute(
        'content',
        'summary_large_image',
      );
      await expect(page.locator('head meta[name="twitter:title"]')).toHaveAttribute(
        'content',
        entry.expectedTitle,
      );
      await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute(
        'content',
        /^https:\/\/meuterraco\.com\.br\//,
      );
    }
  });
});
