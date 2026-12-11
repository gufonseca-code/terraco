import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { LANCAMENTOS } from '../apps/web-seo/src/app/core/lancamentos.data';
import {
  formatCurrencyBRL,
  type Lancamento,
} from '../apps/web-seo/src/app/core/lancamentos.helpers';
import { findJsonLdNode } from './helpers';

function getLaunchBySlug(slug: string): Lancamento {
  const launch = LANCAMENTOS.find((item) => item.slug === slug);
  if (!launch) {
    throw new Error(`Launch "${slug}" not found in LANCAMENTOS`);
  }
  return launch;
}

function buildExpectedHeroMetrics(launch: Lancamento): {
  slug: string;
  labels: string[];
  values: Record<string, string>;
} {
  const entries: [string, string][] = [];

  const rawQuartos = launch.quartos.trim();
  if (rawQuartos) {
    entries.push([
      'Dormitórios',
      rawQuartos === '1 e 2 quartos com suíte'
        ? '1 e 2 quartos · suíte nos de 2 quartos'
        : rawQuartos,
    ]);
  }
  if (launch.metragem.trim()) {
    entries.push(['Metragem', launch.metragem]);
  }
  if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
    entries.push(['A partir de', formatCurrencyBRL(launch.precoAPartirDe)]);
  }
  if (launch.precoMetroQuadrado?.trim()) {
    entries.push(['Valor por m²', launch.precoMetroQuadrado]);
  }
  if (typeof launch.entradaMinima === 'number' && launch.entradaMinima > 0) {
    const label = launch.fluxoDireto
      ? `Sinal (${launch.fluxoDireto.sinalPercentual}% em ${launch.fluxoDireto.sinalParcelas}×)`
      : 'Entrada inicial';
    entries.push([label, formatCurrencyBRL(launch.entradaMinima)]);
  }
  const entrega = launch.entrega?.trim();
  const prazos = launch.fluxoDireto?.prazosMeses;
  if (entrega) {
    entries.push(['Entrega', entrega]);
  } else if (prazos && prazos.length > 0) {
    entries.push(['Entrega', `Chaves no mês ${prazos.join(' ou ')}`]);
  }
  if (launch.vagas.trim()) {
    entries.push(['Vagas', launch.vagas]);
  }

  return {
    slug: launch.slug,
    labels: entries.map(([label]) => label),
    values: Object.fromEntries(entries),
  };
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
          page.getByRole('combobox', { name: 'Buscar por bairro ou lançamento' }),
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
        await expect(page.getByTestId('lancamentos-cover-image')).toHaveCount(LANCAMENTOS.length);
        await expect(page.getByTestId('lancamentos-cover-image').first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: 'Prime View' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Ver detalhes' }).first()).toBeVisible();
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
    expect([200, 404]).toContain(response?.status());
    await expect(page.getByRole('heading', { level: 1, name: '404' })).toBeVisible();
    await expect(page.getByText('Esta página não foi encontrada.', { exact: true })).toBeVisible();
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

  const prefetchLinkCases = [
    {
      label: 'CTA link',
      linkName: 'Ver detalhes Prime View',
      useFirst: true,
    },
    { label: 'title link', linkName: 'Prime View', useFirst: false },
    { label: 'image link', linkName: 'Conhecer Prime View', useFirst: false },
  ] as const;

  for (const { label, linkName, useFirst } of prefetchLinkCases) {
    test(`prefetches product title when navigating from /lancamentos ${label} to /lancamentos/prime-view`, async ({
      page,
    }) => {
      await page.goto('/lancamentos', { waitUntil: 'networkidle' });
      const baseLink = page.getByRole('link', {
        name: linkName,
        exact: true,
      });
      const link = useFirst ? baseLink.first() : baseLink;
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
  }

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
    expect(homeHtml).toContain(
      '<title>Terraço — Lançamentos Imobiliários em Belo Horizonte</title>',
    );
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

  for (const slug of ['prime-view', 'brumadinho-165']) {
    test(`shows Ver plantas e condições button above the fold on mobile for /lancamentos/${slug}`, async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${slug}`);
          const exploreBtn = page.locator('#main-content').getByRole('link', {
            name: 'Ver plantas e condições',
          });
          await expect(exploreBtn).toBeVisible();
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
  }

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

  test('renders updated Brumadinho 165 data, direct-flow simulator, and rental estimator', async ({
    page,
    baseURL,
  }) => {
    await instant(
      page,
      async () => {
        await page.goto('/lancamentos/brumadinho-165');
        await expect(page.getByRole('heading', { level: 1, name: 'Brumadinho 165' })).toBeVisible();
        await expect(page.getByText('Pré-lançamento', { exact: true }).first()).toBeVisible();
        await expect(page.getByText('Ref. R$ 10.630/m²').first()).toBeVisible();
        await expect(page.getByText('R$ 298.000').first()).toBeVisible();
        await expect(page.getByText('Por que o Prado sustenta demanda real')).toBeVisible();
        await expect(page.getByText('Referência de valor em BH')).toBeVisible();

        await page.locator('#simulador').scrollIntoViewIfNeeded();
        const monthlyPayment = page.getByTestId('simulator-monthly-payment');
        await expect(monthlyPayment).toContainText('R$ 5.794');

        await page.getByTestId('direct-plan-hybrid').click();
        await page.getByTestId('direct-term-40').click();
        await expect(monthlyPayment).toContainText('R$ 2.980');

        await page.getByTestId('direct-incc-5').click();
        const directTotal = page.getByTestId('simulator-direct-total');
        await expect(directTotal).not.toContainText('R$ 298.000');

        await page.getByTestId('simulator-mode-rental').click();
        await expect(page.getByTestId('simulator-rental-net')).toContainText('R$ 4.099');
        await expect(page.getByTestId('simulator-rental-yield')).toContainText('15,4%');

        await page.getByTestId('rental-occupancy-37').click();
        await expect(page.getByTestId('simulator-rental-net')).toContainText('R$ 2.709');
        await expect(page.getByTestId('simulator-rental-yield')).toContainText('10,2%');
        await expect(page.getByTestId('simulator-rental-disclaimer')).toContainText('STJ 2026');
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
        const openerButton = page.getByRole('button', {
          name: 'Abrir galeria de imagens de Prime View',
        });
        await openerButton.click();

        const dialog = page.locator('dialog.terraco-lightbox-dialog[open]');
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Fechar galeria' })).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(openerButton).toBeFocused();
      },
      { baseURL },
    );
  });

  test('displays published floor prices on /lancamentos for all four launches', async ({
    page,
    baseURL,
  }) => {
    const pricedLaunches = LANCAMENTOS.filter(
      (launch): launch is Lancamento & { precoAPartirDe: number } =>
        typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0,
    );

    await instant(
      page,
      async () => {
        await page.goto('/lancamentos');

        for (const launch of pricedLaunches) {
          await expect(
            page.getByText(formatCurrencyBRL(launch.precoAPartirDe)).first(),
          ).toBeVisible();
        }
      },
      { baseURL },
    );
  });

  for (const slug of ['horizon', 'prime-view'] as const) {
    const launch = getLaunchBySlug(slug);
    const expectedPrice = launch.precoAPartirDe!;
    const formattedPrice = formatCurrencyBRL(expectedPrice);

    test(`renders ${launch.nome} floor price, RealEstateListing JSON-LD price, and direct-flow simulator`, async ({
      page,
      baseURL,
    }) => {
      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${launch.slug}`);
          await expect(page.getByRole('heading', { level: 1, name: launch.nome })).toBeVisible();
          await expect(page.getByText('A partir de').first()).toBeVisible();
          await expect(page.getByText(formattedPrice).first()).toBeVisible();

          const listing = await findJsonLdNode<{
            offers?: { '@type'?: string; price?: number; lowPrice?: number };
          }>(page, 'RealEstateListing');
          expect(listing?.offers?.lowPrice ?? listing?.offers?.price).toBe(expectedPrice);

          const simulator = page.locator('#simulador');
          await simulator.scrollIntoViewIfNeeded();
          await expect(page.getByTestId('simulator-property-value-display')).toHaveText(
            formattedPrice,
          );
        },
        { baseURL },
      );
    });
  }

  test('renders Upside Square floor price, RealEstateListing JSON-LD price, and direct-flow simulator', async ({
    page,
    baseURL,
  }) => {
    const upsideSquare = getLaunchBySlug('upside-square');
    const expectedPrice = upsideSquare.precoAPartirDe!;
    const formattedPrice = formatCurrencyBRL(expectedPrice);

    await instant(
      page,
      async () => {
        await page.goto(`/lancamentos/${upsideSquare.slug}`);
        await expect(
          page.getByRole('heading', { level: 1, name: upsideSquare.nome }),
        ).toBeVisible();
        await expect(page.getByText('A partir de').first()).toBeVisible();
        await expect(page.getByText(formattedPrice).first()).toBeVisible();
        await expect(page.getByText('Sinal (8% em 1×)').first()).toBeVisible();
        await expect(page.getByText('Sinal (30% em 3×)')).toHaveCount(0);

        const listing = await findJsonLdNode<{
          offers?: { '@type'?: string; price?: number; lowPrice?: number };
        }>(page, 'RealEstateListing');
        expect(listing?.offers?.lowPrice ?? listing?.offers?.price).toBe(expectedPrice);

        const simulator = page.locator('#simulador');
        await simulator.scrollIntoViewIfNeeded();
        await expect(simulator).toContainText('saldo em 37 meses para o Upside Square');
        await expect(simulator).not.toContainText('36 ou 40 meses');
        await expect(page.getByTestId('simulator-property-value-display')).toHaveText(
          formattedPrice,
        );
        await expect(simulator).toContainText('Sinal (8% em 1×)');
        await expect(simulator).toContainText('1× R$ 47.712');
      },
      { baseURL },
    );
  });

  test('renders property-specific FAQs and unique FAQPage JSON-LD without 01/02/03 steps on all four launch detail pages and homepage', async ({
    page,
    request,
    baseURL,
  }) => {
    const removedStepTitles = [
      'Chame no WhatsApp',
      'Receba a tabela e tire as dúvidas',
      'Agende a visita ao decorado',
    ];
    const seenFaqSignatures = new Set<string>();

    // Verify homepage #como-funciona retains anchor and WhatsApp chips without 01/02/03 pillars
    await instant(
      page,
      async () => {
        await page.goto('/');

        const homeTrustBand = page.locator('#como-funciona');
        await homeTrustBand.scrollIntoViewIfNeeded();
        await expect(
          homeTrustBand.getByRole('heading', {
            level: 2,
            name: 'Atendimento claro em BH',
          }),
        ).toBeVisible();
        await expect(homeTrustBand.locator('ul, ol')).toHaveCount(0);
        const homeTrustText = (await homeTrustBand.textContent()) ?? '';
        expect(homeTrustText).not.toMatch(/\b0[123]\b/);

        const visitChip = homeTrustBand.getByRole('button', { name: 'Agendar visita' });
        await visitChip.click();
        await expect(visitChip).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByTestId('home-whatsapp-preview')).toContainText(
          'agendar uma visita presencial',
        );
      },
      { baseURL },
    );

    for (const launch of LANCAMENTOS) {
      const expectedFaqs = launch.faqs ?? [];
      expect(expectedFaqs.length).toBeGreaterThanOrEqual(3);

      const ssrResponse = await request.get(`/lancamentos/${launch.slug}`);
      expect(ssrResponse.status()).toBe(200);
      const ssrHtml = await ssrResponse.text();
      expect(ssrHtml).not.toContain('id="como-funciona"');
      for (const title of removedStepTitles) {
        expect(ssrHtml).not.toContain(title);
      }
      expect(ssrHtml).toContain('Perguntas frequentes');
      for (const faq of expectedFaqs) {
        expect(ssrHtml).toContain(faq.pergunta);
      }

      await instant(
        page,
        async () => {
          await page.goto(`/lancamentos/${launch.slug}`);

          await expect(page.locator('#como-funciona')).toHaveCount(0);

          const faqSection = page.locator('#perguntas-frequentes');
          await faqSection.scrollIntoViewIfNeeded();
          await expect(
            faqSection.getByRole('heading', { level: 2, name: 'Perguntas frequentes' }),
          ).toBeVisible();

          for (const faq of expectedFaqs) {
            await expect(faqSection.getByRole('button', { name: faq.pergunta })).toBeVisible();
          }

          const firstTrigger = faqSection.getByRole('button', {
            name: expectedFaqs[0]!.pergunta,
          });
          await expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');
          await expect(faqSection.getByText(expectedFaqs[0]!.resposta)).toBeVisible();

          const secondTrigger = faqSection.getByRole('button', {
            name: expectedFaqs[1]!.pergunta,
          });
          await expect(secondTrigger).toHaveAttribute('aria-expanded', 'false');
          await secondTrigger.click();
          await expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');
          await expect(secondTrigger).toHaveAttribute('aria-expanded', 'true');
          await expect(faqSection.getByText(expectedFaqs[1]!.resposta)).toBeVisible();

          const whatsappStrip = page.locator('#contato-whatsapp');
          await whatsappStrip.scrollIntoViewIfNeeded();
          await expect(whatsappStrip.locator('a[href^="https://wa.me"]')).toBeVisible();

          const faqPage = await findJsonLdNode<{
            mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[];
          }>(page, 'FAQPage');
          expect(faqPage?.mainEntity).toHaveLength(expectedFaqs.length);
          const jsonLdQuestions = (faqPage?.mainEntity ?? []).map((entry) => entry.name);
          expect(jsonLdQuestions).toEqual(expectedFaqs.map((faq) => faq.pergunta));

          const signature = JSON.stringify(jsonLdQuestions);
          expect(seenFaqSignatures.has(signature)).toBe(false);
          seenFaqSignatures.add(signature);
        },
        { baseURL },
      );
    }
  });

  test('renders verified hero metrics without cost placeholders in SSR and client on all four launch detail pages', async ({
    page,
    request,
    baseURL,
  }) => {
    const expectations = LANCAMENTOS.map(buildExpectedHeroMetrics);

    for (const entry of expectations) {
      const ssrResponse = await request.get(`/lancamentos/${entry.slug}`);
      expect(ssrResponse.status()).toBe(200);
      const ssrHtml = await ssrResponse.text();
      expect(ssrHtml).not.toContain('id="ficha-imovel"');
      expect(ssrHtml).toContain(entry.values['Entrega']);
      expect(ssrHtml).not.toContain('Conforme tabela da construtora');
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
          const dts = heroDl.locator('dt');
          const dds = heroDl.locator('dd');

          const actualLabels = (await dts.allTextContents()).map((t) => t.trim());
          const filteredLabels = actualLabels.filter((label) => entry.labels.includes(label));
          expect(filteredLabels).toEqual(entry.labels);

          for (const label of entry.labels) {
            const idx = actualLabels.indexOf(label);
            expect(idx).toBeGreaterThanOrEqual(0);
            const expectedValue = entry.values[label];
            expect(expectedValue).toBeDefined();
            await expect(dds.nth(idx)).toHaveText(expectedValue ?? '');
          }

          if (entry.slug === 'prime-view' || entry.slug === 'horizon') {
            await expect(heroDl).not.toContainText('1 e 2 quartos com suíte');
          }
        },
        { baseURL },
      );
    }
  });

  test('renders footer cobogó SVG pattern and 1200x630 JPEG default home SEO image', async ({
    page,
    request,
  }) => {
    const defaultOgImage = 'https://meuterraco.com.br/images/og/default.jpg';

    const ssrResponse = await request.get('/');
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();
    expect(ssrHtml).not.toContain('hero-terraco.webp');
    expect(ssrHtml).not.toContain('Ilustração editorial');
    expect(ssrHtml).toContain(defaultOgImage);

    await page.goto('/');

    const headHtml = await page.locator('head').innerHTML();
    expect(headHtml).not.toContain('hero-terraco.webp');
    expect(headHtml).not.toContain('Ilustração editorial');

    await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
      'content',
      defaultOgImage,
    );
    await expect(page.locator('head meta[property="og:image:width"]')).toHaveAttribute(
      'content',
      '1200',
    );
    await expect(page.locator('head meta[property="og:image:height"]')).toHaveAttribute(
      'content',
      '630',
    );
    await expect(page.locator('head meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      'Fachada contemporânea do residencial Prime View no Estoril, Belo Horizonte',
    );
    await expect(page.locator('head meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      defaultOgImage,
    );

    const footer = page.locator('footer#contato');
    await footer.scrollIntoViewIfNeeded();
    const backdrop = footer.locator('app-footer-cobogo-backdrop');
    const backdropImg = backdrop.locator('img');
    await expect(backdropImg).toBeVisible();
    await expect(backdropImg).toHaveAttribute('src', '/images/footer-cobogo-backdrop.svg');
    await expect(backdropImg).toHaveAttribute('alt', '');
    await expect(backdropImg).toHaveAttribute('aria-hidden', 'true');
    await expect(backdropImg).toHaveAttribute('loading', 'lazy');
    await expect(backdrop.locator('svg')).toHaveCount(0);
    await expect(backdrop.locator('> div')).toHaveCount(0);

    const imgBox = await backdropImg.boundingBox();
    expect(imgBox).not.toBeNull();
    expect(imgBox!.width).toBeGreaterThan(0);
    expect(imgBox!.height).toBeGreaterThan(0);
  });

  test('prerenders homepage featured launches and hydrates mobile hero lead card without errors', async ({
    page,
    request,
    baseURL,
  }) => {
    const ssrResponse = await request.get('/');
    expect(ssrResponse.status()).toBe(200);
    const ssrHtml = await ssrResponse.text();

    expect(ssrHtml).toContain('id="lancamentos-selecionados"');
    expect(ssrHtml).toContain('Lançamentos selecionados em BH');
    expect(ssrHtml).not.toContain('id="featured-launches-placeholder"');
    expect(ssrHtml).not.toMatch(
      /<app-launch-card\b[\s\S]*?prime-view\/cover\.webp[\s\S]*?<\/app-launch-card>/,
    );
    const highPriorityImgs = ssrHtml.match(/<img\b[^>]*fetchpriority="high"[^>]*>/gi) ?? [];
    expect(highPriorityImgs).toHaveLength(1);
    expect(highPriorityImgs[0]).toContain('data-testid="hero-lead-cover-image"');
    expect(highPriorityImgs[0]).toContain('prime-view/cover.webp');
    expect(highPriorityImgs[0]).toContain('loading="eager"');

    const hydrationWarnings: string[] = [];
    const onConsole = (msg: { type: () => string; text: () => string }) => {
      const text = msg.text();
      if (msg.type() === 'error' || /NG050[0-9]|hydration|mismatch/i.test(text)) {
        hydrationWarnings.push(`[${msg.type()}] ${text}`);
      }
    };
    page.on('console', onConsole);

    try {
      await page.setViewportSize({ width: 375, height: 667 });
      await instant(
        page,
        async () => {
          await page.goto('/');

          const heroLeadCard = page.locator('app-hero-search article');
          await expect(heroLeadCard).toBeVisible();
          await expect(
            heroLeadCard.getByRole('heading', { level: 2, name: 'Prime View' }),
          ).toBeVisible();

          const leadImage = heroLeadCard.locator(
            'img[data-testid="hero-lead-cover-image"][data-slug="prime-view"]',
          );
          await expect(leadImage).toBeVisible();
          await expect(leadImage).toHaveAttribute('fetchpriority', 'high');
          await expect(leadImage).toHaveAttribute('loading', 'eager');

          const imgBox = await leadImage.boundingBox();
          expect(imgBox).not.toBeNull();
          expect(imgBox!.width).toBeGreaterThan(200);
          expect(imgBox!.height).toBeGreaterThan(100);

          await expect(heroLeadCard.locator('.terraco-skeleton')).toHaveCount(0);

          const section = page.locator('#lancamentos-selecionados');
          await expect(section).toBeVisible();
          await expect(
            section.getByRole('heading', {
              level: 2,
              name: 'Lançamentos selecionados em BH',
            }),
          ).toBeVisible();
          await expect(section.locator('app-launch-card img[data-slug="prime-view"]')).toHaveCount(
            0,
          );
          await expect(section.locator('app-launch-card').first()).toBeVisible();

          await heroLeadCard.getByRole('link', { name: 'Conhecer Prime View' }).click();
          await page.waitForURL((url) => url.pathname === '/lancamentos/prime-view');
          await expect(page.getByRole('heading', { level: 1, name: 'Prime View' })).toBeVisible();
        },
        { baseURL },
      );

      expect(hydrationWarnings).toEqual([]);
    } finally {
      page.off('console', onConsole);
    }
  });

  test('emits verified 1200x630 JPEG social previews across all 14 sitemap routes and strips tags on 404', async ({
    request,
  }) => {
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g))
      .map((match) => match[1])
      .filter((loc): loc is string => loc !== undefined);
    expect(locs).toHaveLength(14);

    const extractMeta = (html: string, attr: 'name' | 'property', key: string): string | null => {
      const pattern = new RegExp(
        `<meta[^>]+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]+content="([^"]*)"|<meta[^>]+content="([^"]*)"[^>]+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`,
        'i',
      );
      const match = html.match(pattern);
      return match ? (match[1] ?? match[2] ?? null) : null;
    };

    const checkedImageUrls = new Set<string>();
    const bairroImages = new Set<string>();
    const bairroAlts = new Set<string>();

    for (const loc of locs) {
      const pathname = new URL(loc).pathname || '/';
      const res = await request.get(pathname);
      expect(res.status(), `Route ${pathname} should return 200`).toBe(200);
      const html = await res.text();

      const ogImage = extractMeta(html, 'property', 'og:image');
      const twitterImage = extractMeta(html, 'name', 'twitter:image');
      const ogWidth = extractMeta(html, 'property', 'og:image:width');
      const ogHeight = extractMeta(html, 'property', 'og:image:height');
      const ogAlt = extractMeta(html, 'property', 'og:image:alt');
      const ogTitle = extractMeta(html, 'property', 'og:title');
      const twitterTitle = extractMeta(html, 'name', 'twitter:title');

      expect(ogImage, `${pathname} og:image`).toMatch(
        /^https:\/\/meuterraco\.com\.br\/images\/og\/.+\.jpg$/,
      );
      expect(twitterImage, `${pathname} twitter:image`).toBe(ogImage);
      expect(ogWidth, `${pathname} og:image:width`).toBe('1200');
      expect(ogHeight, `${pathname} og:image:height`).toBe('630');
      expect(ogAlt?.trim().length ?? 0, `${pathname} og:image:alt`).toBeGreaterThan(0);
      expect(ogTitle?.trim().length ?? 0, `${pathname} og:title`).toBeGreaterThan(0);
      expect(twitterTitle, `${pathname} twitter:title`).toBe(ogTitle);

      if (pathname.startsWith('/bairros/')) {
        bairroImages.add(ogImage!);
        bairroAlts.add(ogAlt!);
      }

      if (pathname === '/privacidade' || pathname === '/termos') {
        expect(ogTitle).not.toContain('Seu próximo canto');
        expect(extractMeta(html, 'property', 'og:description')).not.toContain('visita marcada');
        expect(extractMeta(html, 'name', 'twitter:description')).not.toContain('zero enrolação');
      }

      if (ogImage && !checkedImageUrls.has(ogImage)) {
        checkedImageUrls.add(ogImage);
        const imagePath = new URL(ogImage).pathname;
        const imgRes = await request.get(imagePath);
        expect(imgRes.status(), `OG image ${imagePath} should return 200`).toBe(200);
        expect(imgRes.headers()['content-type'], `OG image ${imagePath} content-type`).toContain(
          'image/jpeg',
        );
        const buffer = await imgRes.body();
        expect(buffer.length, `OG image ${imagePath} size < 200KB`).toBeLessThanOrEqual(200 * 1024);
        const metadata = await sharp(buffer).metadata();
        expect(metadata.format).toBe('jpeg');
        expect(metadata.width).toBe(1200);
        expect(metadata.height).toBe(630);
      }
    }

    expect(bairroImages.size).toBe(5);
    expect(bairroAlts.size).toBe(5);

    const notFoundRes = await request.get('/rota-inexistente-404');
    expect(notFoundRes.status()).toBe(404);
    const notFoundHtml = await notFoundRes.text();
    expect(extractMeta(notFoundHtml, 'name', 'robots')).toBe('noindex, nofollow');
    expect(notFoundHtml).not.toMatch(/property="og:/i);
    expect(notFoundHtml).not.toMatch(/name="twitter:/i);
    expect(notFoundHtml).not.toMatch(/rel="canonical"/i);
  });

  test('routes neighborhood chips to /bairros/:slug guides, annotates parameterized catalog links nofollow, and emits X-Robots-Tag on filtered /lancamentos', async ({
    page,
    request,
  }) => {
    const extractParameterizedCatalogAnchors = (html: string): string[] =>
      Array.from(html.matchAll(/<a\b[^>]*href="\/lancamentos\?[^"]*"[^>]*>/gi)).map(
        (match) => match[0],
      );

    // 1. Homepage SSR HTML: hero chips route to /bairros/:slug and every /lancamentos?... anchor carries rel="nofollow"
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const homeHtml = await homeRes.text();
    for (const slug of ['estoril', 'prado', 'santa-efigenia', 'serrano']) {
      expect(homeHtml).toContain(`href="/bairros/${slug}"`);
    }
    const homeParameterizedAnchors = extractParameterizedCatalogAnchors(homeHtml);
    expect(homeParameterizedAnchors.length).toBeGreaterThan(0);
    for (const anchorTag of homeParameterizedAnchors) {
      expect(anchorTag, `Expected rel="nofollow" on ${anchorTag}`).toMatch(
        /\brel="[^"]*\bnofollow\b[^"]*"/i,
      );
    }

    // 2. /bairros SSR HTML: zero /lancamentos?... anchors; Ver lançamentos links point to /bairros/:slug#bairro-lancamentos
    const bairrosRes = await request.get('/bairros');
    expect(bairrosRes.status()).toBe(200);
    const bairrosHtml = await bairrosRes.text();
    expect(extractParameterizedCatalogAnchors(bairrosHtml)).toHaveLength(0);
    expect(bairrosHtml).toContain('href="/bairros/estoril#bairro-lancamentos"');
    expect(bairrosHtml).toContain('href="/bairros/buritis#bairro-lancamentos"');

    // 3. /bairros/estoril and /bairros/buritis SSR HTML: parameterized /lancamentos?... links have rel="nofollow", clean /lancamentos stays followable
    for (const bairroSlug of ['estoril', 'buritis']) {
      const detailRes = await request.get(`/bairros/${bairroSlug}`);
      expect(detailRes.status()).toBe(200);
      const detailHtml = await detailRes.text();
      const parameterized = extractParameterizedCatalogAnchors(detailHtml);
      expect(parameterized.length).toBeGreaterThan(0);
      for (const anchorTag of parameterized) {
        expect(anchorTag, `Expected rel="nofollow" on ${bairroSlug}: ${anchorTag}`).toMatch(
          /\brel="[^"]*\bnofollow\b[^"]*"/i,
        );
      }
      const cleanCatalogAnchors = Array.from(
        detailHtml.matchAll(/<a\b[^>]*href="\/lancamentos"[^>]*>/gi),
      ).map((match) => match[0]);
      expect(cleanCatalogAnchors.length).toBeGreaterThan(0);
      for (const anchorTag of cleanCatalogAnchors) {
        expect(anchorTag).not.toMatch(/\brel="[^"]*\bnofollow\b[^"]*"/i);
      }
    }

    // 4. Parameterized /lancamentos requests return HTTP 200, X-Robots-Tag: noindex, follow, and canonical /lancamentos
    for (const filteredPath of [
      '/lancamentos?q=Estoril',
      '/lancamentos?tipologia=2%20quartos',
      '/lancamentos?objetivo=Investir',
    ]) {
      const res = await request.get(filteredPath);
      expect(res.status(), filteredPath).toBe(200);
      expect(res.headers()['x-robots-tag'], filteredPath).toBe('noindex, follow');
      const html = await res.text();
      expect(html, filteredPath).toContain(
        '<link rel="canonical" href="https://meuterraco.com.br/lancamentos">',
      );
    }

    // 5. Unparameterized /lancamentos returns HTTP 200 without X-Robots-Tag
    const cleanRes = await request.get('/lancamentos');
    expect(cleanRes.status()).toBe(200);
    expect(cleanRes.headers()['x-robots-tag']).toBeUndefined();

    // 6. Client-side click on homepage hero neighborhood chip navigates instantly to filtered /lancamentos?bairro=Estoril
    await page.goto('/', { waitUntil: 'networkidle' });
    await instant(page, async () => {
      await page
        .getByRole('navigation', { name: 'Atalhos de busca em BH' })
        .getByRole('link', { name: 'Buscar lançamentos em Estoril' })
        .click();
      await page.waitForURL(
        (url) => url.pathname === '/lancamentos' && url.searchParams.get('bairro') === 'Estoril',
      );
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
  });
});
