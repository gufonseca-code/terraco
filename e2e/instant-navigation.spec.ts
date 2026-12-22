import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __terracoSpaMarker?: boolean;
  }
}

/**
 * Angular-native instant navigation & prerendered shell verification helper.
 * - For initial hard loads (`options?.baseURL` provided): verifies that Angular SSR/Prerendering
 *   renders the static shell and route content immediately with zero loading skeletons and zero page errors.
 * - For client-side SPA navigations (`options?.baseURL` omitted): sets a window marker before the navigation
 *   action and asserts that Angular Router transitions in-place without a full document reload, with zero
 *   loading skeletons and zero runtime errors.
 */
async function instant(
  page: Page,
  action: () => Promise<void>,
  options?: { baseURL?: string },
): Promise<void> {
  const pageErrors: string[] = [];
  const onPageError = (error: Error) => {
    pageErrors.push(error.message);
  };
  page.on('pageerror', onPageError);

  try {
    if (!options?.baseURL) {
      await page.evaluate(() => {
        window.__terracoSpaMarker = true;
      });
    }

    await action();

    if (!options?.baseURL) {
      const spaMarkerPreserved = await page.evaluate(() => window.__terracoSpaMarker === true);
      expect(spaMarkerPreserved).toBe(true);
    }

    await expect(page.getByLabel('Carregando lançamento')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    page.off('pageerror', onPageError);
  }
}

test.describe('Instant navigation', () => {
  test('renders / static shell immediately on initial load', async ({ page, baseURL }) => {
    await instant(
      page,
      async () => {
        await page.goto('/');
        await expect(page.getByTestId('site-header')).toBeVisible();
        await expect(
          page.getByTestId('site-header').getByRole('link', { name: 'Terraço, página inicial' }),
        ).toBeVisible();
        await expect(page.getByTestId('site-navbar')).toBeVisible();
        await expect(
          page.getByTestId('site-navbar').getByRole('link', { name: 'Lançamentos', exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole('combobox', { name: 'Buscar por bairro, lançamento ou tipologia' }),
        ).toBeVisible();
      },
      { baseURL },
    );
  });

  test('renders /lancamentos static shell immediately on initial load', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos');
        await expect(page.getByTestId('site-header')).toBeVisible();
        await expect(
          page.getByTestId('site-header').getByRole('link', { name: 'Terraço, página inicial' }),
        ).toBeVisible();
        await expect(page.getByTestId('site-navbar')).toBeVisible();
        await expect(
          page.getByTestId('site-navbar').getByRole('link', { name: 'Lançamentos', exact: true }),
        ).toHaveAttribute('aria-current', 'page');
        await expect(page.getByTestId('lancamentos-cover-image')).toHaveCount(4);
        await expect(page.getByTestId('lancamentos-cover-image').first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: 'Prime View' })).toBeVisible();
        await expect(page.getByText('Conhecer lançamento').first()).toBeVisible();
      },
      { baseURL },
    );
  });

  test('renders prerendered /lancamentos/prime-view immediately on initial load', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/prime-view');
        await expect(page.getByTestId('site-header')).toBeVisible();
        await expect(
          page.getByTestId('site-header').getByRole('link', { name: 'Terraço, página inicial' }),
        ).toBeVisible();
        await expect(page.getByTestId('site-navbar')).toBeVisible();
        await expect(
          page.getByTestId('site-navbar').getByRole('link', { name: 'Lançamentos', exact: true }),
        ).toHaveAttribute('aria-current', 'page');
        await expect(page.getByTestId('launch-hero-image')).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
        await expect(page.getByText('Estoril, Belo Horizonte - MG', { exact: true })).toBeVisible();
        await expect(
          page.getByLabel('Navegação estrutural').getByRole('link', { name: 'Lançamentos' }),
        ).toBeVisible();
      },
      { baseURL },
    );
  });

  test('renders not-found on unknown /lancamentos/[slug]', async ({ page }) => {
    const response = await page.goto('/lancamentos/slug-nao-listado');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: '404' })).toBeVisible();
    await expect(
      page.getByRole('heading', {
        level: 2,
        name: 'Esta página não foi encontrada.',
      }),
    ).toBeVisible();
  });

  test('navigates instantly from / to /lancamentos', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    await instant(page, async () => {
      await page
        .getByRole('navigation', { name: 'Navegação principal' })
        .getByRole('link', { name: 'Lançamentos' })
        .click();
      await page.waitForURL((url) => url.pathname === '/lancamentos');
      await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: 'Prime View' })).toBeVisible();
    });
  });

  test('prefetches product title when navigating from /lancamentos CTA region to /lancamentos/prime-view', async ({
    page,
  }) => {
    await page.goto('/lancamentos', { waitUntil: 'networkidle' });
    const card = page.locator('app-launch-card', {
      has: page.getByRole('heading', { level: 2, name: 'Prime View' }),
    });
    const cta = card.getByText('Conhecer lançamento', { exact: true });
    await expect(cta).toBeVisible();
    await cta.scrollIntoViewIfNeeded();
    const ctaBox = await cta.boundingBox();
    expect(ctaBox).not.toBeNull();

    await instant(page, async () => {
      await page.mouse.click(ctaBox!.x + ctaBox!.width / 2, ctaBox!.y + ctaBox!.height / 2);
      await page.waitForURL((url) => url.pathname === '/lancamentos/prime-view');
      await expect(
        page.getByRole('link', { name: 'Terraço, página inicial' }).first(),
      ).toBeVisible();
      await expect(page.getByRole('contentinfo').getByText('Belo Horizonte, MG')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
      await expect(page.getByLabel('Carregando lançamento')).toHaveCount(0);
    });
  });

  test('prefetches product title when navigating from /lancamentos title link to /lancamentos/prime-view', async ({
    page,
  }) => {
    await page.goto('/lancamentos', { waitUntil: 'networkidle' });
    const link = page.getByRole('link', {
      name: 'Prime View',
      exact: true,
    });
    await expect(link).toBeVisible();

    await instant(page, async () => {
      await link.click();
      await page.waitForURL((url) => url.pathname === '/lancamentos/prime-view');
      await expect(
        page.getByRole('link', { name: 'Terraço, página inicial' }).first(),
      ).toBeVisible();
      await expect(page.getByRole('contentinfo').getByText('Belo Horizonte, MG')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
      await expect(page.getByLabel('Carregando lançamento')).toHaveCount(0);
    });
  });

  test('prefetches product title when navigating from /lancamentos cover image to /lancamentos/prime-view', async ({
    page,
  }) => {
    await page.goto('/lancamentos', { waitUntil: 'networkidle' });
    const coverImg = page.locator(
      'img[data-testid="lancamentos-cover-image"][data-slug="prime-view"]',
    );
    await expect(coverImg).toBeVisible();
    await coverImg.scrollIntoViewIfNeeded();
    const imgBox = await coverImg.boundingBox();
    expect(imgBox).not.toBeNull();

    await instant(page, async () => {
      await page.mouse.click(imgBox!.x + imgBox!.width / 2, imgBox!.y + imgBox!.height / 2);
      await page.waitForURL((url) => url.pathname === '/lancamentos/prime-view');
      await expect(
        page.getByRole('link', { name: 'Terraço, página inicial' }).first(),
      ).toBeVisible();
      await expect(page.getByRole('contentinfo').getByText('Belo Horizonte, MG')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
      await expect(page.getByLabel('Carregando lançamento')).toHaveCount(0);
    });
  });

  test('navigates instantly from /lancamentos/prime-view back to /lancamentos', async ({
    page,
  }) => {
    await page.goto('/lancamentos/prime-view', {
      waitUntil: 'networkidle',
    });

    await instant(page, async () => {
      await page
        .getByLabel('Navegação estrutural')
        .getByRole('link', { name: 'Lançamentos' })
        .click();
      await page.waitForURL((url) => url.pathname === '/lancamentos');
      await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
    });
  });

  test('serves prerendered SSR HTML and SEO metadata for routes, robots.txt, and sitemap.xml', async ({
    request,
  }) => {
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain('<title>Terraço — Seu próximo canto, sem burocracia</title>');
    expect(homeHtml).toContain('property="og:title"');
    expect(homeHtml).toContain('Seu próximo canto, sem burocracia.');

    const lancamentosRes = await request.get('/lancamentos');
    expect(lancamentosRes.status()).toBe(200);
    const lancamentosHtml = await lancamentosRes.text();
    expect(lancamentosHtml).toMatch(/<title>.*Terraço.*<\/title>/);
    expect(lancamentosHtml).toContain('property="og:title"');
    expect(lancamentosHtml).toContain('Prime View');

    const detailRes = await request.get('/lancamentos/prime-view');
    expect(detailRes.status()).toBe(200);
    const detailHtml = await detailRes.text();
    expect(detailHtml).toMatch(/<title>.*Prime View.*<\/title>/);
    expect(detailHtml).toContain('property="og:title"');
    expect(detailHtml).toContain('Estoril');
    expect(detailHtml).toContain('Belo Horizonte - MG');
    expect(detailHtml).toContain('application/ld+json');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toMatch(/User-Agent:\s*\*/i);
    expect(robotsTxt).toMatch(/Sitemap:\s*https?:\/\/.+\/sitemap\.xml/i);

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain('<urlset');
    expect(sitemapXml).toContain('/lancamentos');
    expect(sitemapXml).toContain('/lancamentos/prime-view');
  });

  test('shows hero WhatsApp CTA button above the fold on mobile for /lancamentos/prime-view', async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/prime-view');
        const exploreBtn = page.locator('#main-content').getByTestId('hero-whatsapp-cta');
        await expect(exploreBtn).toBeVisible();
        await expect(exploreBtn).toHaveAttribute('href', /^https:\/\/wa\.me\//);
        const box = await exploreBtn.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(667);

        const footerBox = await page.locator('#contato').boundingBox();
        expect(footerBox).not.toBeNull();
        expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(667);
      },
      { baseURL },
    );
  });

  test('keeps footer below the fold without scrolling on desktop and mobile', async ({
    page,
    baseURL,
  }) => {
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of ['/lancamentos', '/lancamentos/prime-view']) {
        await instant(
          page,
          async () => {
            await page.goto(route);
            const footerBox = await page.locator('#contato').boundingBox();
            expect(footerBox).not.toBeNull();
            expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(viewport.height);
          },
          { baseURL },
        );
      }
    }
  });

  test('renders updated Brumadinho 165 data without conditions section or simulator', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/brumadinho-165');
        await expect(page.getByRole('heading', { level: 1, name: 'Brumadinho 165' })).toBeVisible();
        await expect(page.getByText('Pré-lançamento', { exact: true }).first()).toBeVisible();
        await expect(page.getByText('R$ 312.000').first()).toBeVisible();
        await expect(page.getByText('12 de 31 unidades disponíveis').first()).toBeVisible();
        await expect(page.getByText('28,11 a 43,20 m²').first()).toBeVisible();
        await expect(page.getByText('Investidores', { exact: true }).first()).toBeVisible();
        await expect(page.getByText('Por que o Prado sustenta demanda real')).toBeVisible();
        await expect(page.getByText('10.456')).toHaveCount(0);
        await expect(page.getByText('298.000')).toHaveCount(0);

        await expect(page.locator('a[data-section-id="condicoes"]')).toHaveCount(0);
        await expect(page.locator('#condicoes')).toHaveCount(0);
        await expect(page.getByText('Condições de pagamento')).toHaveCount(0);
        await expect(page.getByText('Referência de valor em BH')).toHaveCount(0);
        await expect(page.locator('#simulador')).toHaveCount(0);
        await expect(page.locator('app-launch-simulator')).toHaveCount(0);
      },
      { baseURL },
    );
  });

  test('shows hero WhatsApp CTA button above the fold on mobile for /lancamentos/brumadinho-165', async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/brumadinho-165');
        const exploreBtn = page.locator('#main-content').getByTestId('hero-whatsapp-cta');
        await expect(exploreBtn).toBeVisible();
        await expect(exploreBtn).toHaveAttribute('href', /^https:\/\/wa\.me\//);
        const box = await exploreBtn.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(667);

        const footerBox = await page.locator('#contato').boundingBox();
        expect(footerBox).not.toBeNull();
        expect(footerBox?.y ?? 0).toBeGreaterThanOrEqual(667);
      },
      { baseURL },
    );
  });

  test('opens and dismisses native dialog lightbox on /lancamentos/prime-view', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/prime-view');
        await page.getByRole('button', { name: 'Abrir galeria de imagens de Prime View' }).click();

        const dialog = page.locator('dialog.terraco-lightbox-dialog[open]');
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Fechar galeria' })).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      },
      { baseURL },
    );
  });

  test('displays published floor prices on /lancamentos for all four launches', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos');

        await expect(page.getByText('R$ 484.676').first()).toBeVisible();
        await expect(page.getByText('R$ 596.403').first()).toBeVisible();
        await expect(page.getByText('R$ 451.315').first()).toBeVisible();
        await expect(page.getByText('R$ 312.000').first()).toBeVisible();
        const investorsChip = page.getByText('Investidores').first();
        await expect(investorsChip).toBeVisible();
        await expect(investorsChip).toHaveCSS('background-color', 'rgb(243, 239, 230)');
        await expect(investorsChip).toHaveCSS('color', 'rgb(28, 27, 25)');
        await expect(page.getByText('R$ 298.000')).toHaveCount(0);
        await expect(page.getByText('10.456')).toHaveCount(0);
      },
      { baseURL },
    );
  });

  test('renders Horizon floor price and RealEstateListing JSON-LD price without conditions section', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/horizon');
        await expect(page.getByRole('heading', { level: 1, name: 'Horizon' })).toBeVisible();
        await expect(page.getByText('A partir de').first()).toBeVisible();
        await expect(page.getByText('R$ 451.315').first()).toBeVisible();

        const jsonLdText = await page.locator('#launch-jsonld').textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? '{}');
        const listing = (jsonLd['@graph'] ?? []).find(
          (node: { '@type'?: string }) => node['@type'] === 'RealEstateListing',
        );
        expect(listing?.offers?.price).toBe(451315);
        await expect(page.locator('a[data-section-id="condicoes"]')).toHaveCount(0);
        await expect(page.locator('#condicoes')).toHaveCount(0);
        await expect(page.locator('#simulador')).toHaveCount(0);
      },
      { baseURL },
    );
  });

  test('renders Prime View floor price and RealEstateListing JSON-LD price without conditions section', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/prime-view');
        await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
        await expect(page.getByText('A partir de').first()).toBeVisible();
        await expect(page.getByText('R$ 484.676').first()).toBeVisible();

        const jsonLdText = await page.locator('#launch-jsonld').textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? '{}');
        const listing = (jsonLd['@graph'] ?? []).find(
          (node: { '@type'?: string }) => node['@type'] === 'RealEstateListing',
        );
        expect(listing?.offers?.price).toBe(484676);
        await expect(page.locator('a[data-section-id="condicoes"]')).toHaveCount(0);
        await expect(page.locator('#condicoes')).toHaveCount(0);
        await expect(page.locator('#simulador')).toHaveCount(0);
      },
      { baseURL },
    );
  });

  test('renders Upside Square floor price and RealEstateListing JSON-LD price without conditions section or simulator', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/upside-square');
        await expect(page.getByRole('heading', { level: 1, name: 'Upside Square' })).toBeVisible();
        await expect(page.getByText('A partir de').first()).toBeVisible();
        await expect(page.getByText('R$ 596.403').first()).toBeVisible();
        await expect(page.getByText('Sinal (30% em 3×)')).toHaveCount(0);

        const jsonLdText = await page.locator('#launch-jsonld').textContent();
        expect(jsonLdText).toBeTruthy();
        const jsonLd = JSON.parse(jsonLdText ?? '{}');
        const listing = (jsonLd['@graph'] ?? []).find(
          (node: { '@type'?: string }) => node['@type'] === 'RealEstateListing',
        );
        expect(listing?.offers?.price).toBe(596403);
        await expect(page.locator('a[data-section-id="condicoes"]')).toHaveCount(0);
        await expect(page.locator('#condicoes')).toHaveCount(0);
        await expect(page.locator('#simulador')).toHaveCount(0);
        await expect(page.locator('app-launch-simulator')).toHaveCount(0);
      },
      { baseURL },
    );
  });

  test('renders 3-step journey, 5 FAQ questions, and FAQPage JSON-LD on all four launch detail pages', async ({
    page,
    request,
    baseURL,
  }) => {
    const slugs = ['prime-view', 'horizon', 'upside-square', 'brumadinho-165'];
    const stepTitles = [
      'Chame no WhatsApp',
      'Receba a tabela e tire as dúvidas',
      'Agende a visita sem compromisso',
    ];
    const faqQuestions = [
      'O que acontece depois que eu chamo no WhatsApp?',
      'Quanto é a entrada?',
      'Quais custos existem além do preço?',
      'A visita tem algum compromisso?',
      'Preciso fazer cadastro?',
    ];

    const ssrResponse = await request.get('/lancamentos/prime-view');
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();
    expect(ssrHtml).toContain('Como funciona');
    for (const title of stepTitles) {
      expect(ssrHtml).toContain(title);
    }
    expect(ssrHtml).toContain('Perguntas frequentes');
    for (const question of faqQuestions) {
      expect(ssrHtml).toContain(question);
    }

    for (const slug of slugs) {
      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${slug}`);

          const journey = page.locator('#como-funciona');
          await journey.scrollIntoViewIfNeeded();
          await expect(
            journey.getByRole('heading', { level: 2, name: 'Como funciona' }),
          ).toBeVisible();

          for (const title of stepTitles) {
            await expect(journey.getByRole('heading', { level: 3, name: title })).toBeVisible();
          }

          const stepOneLink = journey.getByRole('link', {
            name: /Chamar no WhatsApp/i,
          });
          await expect(stepOneLink).toBeVisible();
          await expect(stepOneLink).toHaveAttribute('href', /^https:\/\/wa\.me\//);

          const faqSection = page.locator('#perguntas-frequentes');
          await faqSection.scrollIntoViewIfNeeded();
          await expect(
            faqSection.getByRole('heading', { level: 2, name: 'Perguntas frequentes' }),
          ).toBeVisible();

          for (const question of faqQuestions) {
            await expect(faqSection.getByRole('button', { name: question })).toBeVisible();
          }

          const firstTrigger = faqSection.getByRole('button', {
            name: faqQuestions[0],
          });
          await expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');
          await firstTrigger.click();
          await expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');
          await expect(
            faqSection.getByText(
              'Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira suas dúvidas por ali mesmo',
            ),
          ).toBeVisible();

          const jsonLdText = await page.locator('#launch-jsonld').textContent();
          expect(jsonLdText).toBeTruthy();
          const jsonLd = JSON.parse(jsonLdText ?? '{}');
          const faqPage = (jsonLd['@graph'] ?? []).find(
            (node: { '@type'?: string }) => node['@type'] === 'FAQPage',
          );
          expect(faqPage?.mainEntity).toHaveLength(5);
        },
        { baseURL },
      );
    }
  });

  test('renders hero metrics without Condomínio, ITBI, Cartório, Vagas, or Sinal in SSR and client on all four launch detail pages', async ({
    page,
    request,
    baseURL,
  }) => {
    const fixedLabels = ['Dormitórios', 'Metragem', 'A partir de', 'Entrega'];

    const expectations: ReadonlyArray<{
      slug: string;
      labels: readonly string[];
      values: Record<string, string | RegExp>;
    }> = [
      {
        slug: 'prime-view',
        labels: fixedLabels,
        values: {
          Dormitórios: '1 e 2 quartos · suíte nos de 2 quartos',
          Metragem: '49,38 a 103,54 m²',
          'A partir de': 'R$ 484.676',
          Entrega: 'abril/2028',
        },
      },
      {
        slug: 'horizon',
        labels: fixedLabels,
        values: {
          Dormitórios: '1 e 2 quartos · suíte nos de 2 quartos',
          Metragem: '52,36 a 83,34 m²',
          'A partir de': 'R$ 451.315',
          Entrega: 'novembro/2028',
        },
      },
      {
        slug: 'upside-square',
        labels: ['Dormitórios', 'Metragem', 'A partir de (ref. anterior)', 'Entrega'],
        values: {
          Dormitórios: 'Studios, 1 quarto e 2 suítes',
          Metragem: '30,10 a 122,25 m²',
          'A partir de (ref. anterior)': 'R$ 596.403',
          Entrega: 'Março/2030',
        },
      },
      {
        slug: 'brumadinho-165',
        labels: fixedLabels.map((label) =>
          label === 'Entrega' ? 'Compra direta com a incorporadora' : label,
        ),
        values: {
          Dormitórios: 'Studios compactos',
          Metragem: '28,11 a 43,20 m²',
          'A partir de': /R\$\s*312\.000/,
          'Compra direta com a incorporadora': 'sinal de 20% ou 30% · saldo em até 40 meses',
        },
      },
    ];

    for (const entry of expectations) {
      const ssrResponse = await request.get(`/lancamentos/${entry.slug}`);
      expect(ssrResponse.status()).toBe(200);
      const ssrHtml = await ssrResponse.text();
      expect(ssrHtml).not.toContain('id="ficha-imovel"');
      const expectedHighlight =
        entry.values['Entrega'] ?? entry.values['Compra direta com a incorporadora'];
      if (typeof expectedHighlight === 'string') {
        expect(ssrHtml).toContain(expectedHighlight);
      }
      expect(ssrHtml).not.toContain('Conforme tabela da construtora');
      if (entry.slug === 'brumadinho-165') {
        expect(ssrHtml).toContain('Investidores');
      }
      for (const label of entry.labels) {
        expect(ssrHtml).toContain(label);
      }

      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${entry.slug}`);

          await expect(page.locator('#ficha-imovel')).toHaveCount(0);

          const heroSection = page.locator('section[aria-labelledby="launch-heading"]');
          const heroDl = heroSection.locator('dl').first();
          const metricGroups = heroDl.locator(':scope > div');
          const dts = metricGroups.locator('dt');

          const actualLabels = (await dts.allTextContents()).map((t) => t.trim());
          const filteredLabels = actualLabels.filter((label) => entry.labels.includes(label));
          expect(filteredLabels).toEqual(entry.labels);

          for (const removedLabel of [
            'Condomínio',
            'ITBI',
            'Cartório',
            'Vagas',
            'Entrada inicial',
          ]) {
            expect(actualLabels).not.toContain(removedLabel);
          }
          await expect(heroDl).not.toContainText('Sinal (');

          for (const label of entry.labels) {
            const idx = actualLabels.indexOf(label);
            expect(idx).toBeGreaterThanOrEqual(0);
            await expect(metricGroups.nth(idx).locator('dd').first()).toHaveText(
              entry.values[label],
            );
          }

          if (entry.slug === 'prime-view' || entry.slug === 'horizon') {
            await expect(heroDl).not.toContainText('1 e 2 quartos com suíte');
          }

          if (entry.slug === 'brumadinho-165') {
            await expect(heroSection.getByText('Investidores')).toBeVisible();
            expect(actualLabels).toContain('A partir de');
            expect(actualLabels).not.toContain('Valor por m²');
            await expect(heroDl).toContainText('312.000');
            await expect(heroDl).not.toContainText('10.456');
            await expect(heroDl).not.toContainText('298.000');
            await expect(heroDl).not.toContainText('89.400');
          }
        },
        { baseURL },
      );
    }
  });

  test('renders footer cobogó SVG pattern and Prime View home SEO image', async ({
    page,
    request,
  }) => {
    const primeViewOgImage = 'https://meuterraco.com.br/images/lancamentos/prime-view/cover.webp';

    const ssrResponse = await request.get('/');
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();
    expect(ssrHtml).not.toContain('hero-terraco.webp');
    expect(ssrHtml).not.toContain('Ilustração editorial');
    expect(ssrHtml).toContain(primeViewOgImage);

    await page.goto('/');

    const headHtml = await page.locator('head').innerHTML();
    expect(headHtml).not.toContain('hero-terraco.webp');
    expect(headHtml).not.toContain('Ilustração editorial');

    await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
      'content',
      primeViewOgImage,
    );
    await expect(page.locator('head meta[property="og:image:width"]')).toHaveAttribute(
      'content',
      '1024',
    );
    await expect(page.locator('head meta[property="og:image:height"]')).toHaveAttribute(
      'content',
      '614',
    );
    await expect(page.locator('head meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    );
    await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      primeViewOgImage,
    );

    const footer = page.locator('footer#contato');
    await footer.scrollIntoViewIfNeeded();
    const backdrop = footer.locator('app-footer-cobogo-backdrop');
    const backdropImg = backdrop.locator('img');
    await expect(backdropImg).toBeVisible();
    await expect(backdrop.locator('> div')).toHaveCount(0);
    await expect
      .poll(() => backdropImg.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    const imgBox = await backdropImg.boundingBox();
    expect(imgBox).not.toBeNull();
    expect(imgBox!.width).toBeGreaterThan(0);
    expect(imgBox!.height).toBeGreaterThan(0);
  });
});
