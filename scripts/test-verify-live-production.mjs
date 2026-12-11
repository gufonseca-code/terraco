import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { loadCatalog } from './catalog-loader.mjs';
import {
  AI_DISCOVERY_BUILDER_PATH,
  WEBMCP_PROVIDERS_PATH,
  extractWebMcpToolNames,
} from './check-discovery-parity.mjs';
import {
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_ORIGIN,
  EXPECTED_AI_SEARCH_CRAWLERS,
  EXPECTED_AI_TRAINING_CRAWLERS,
  EXPECTED_ARD_SPEC_VERSION,
  EXPECTED_BAIRRO_SLUGS,
  EXPECTED_BAIRRO_WITH_LAUNCHES_SLUGS,
  EXPECTED_BURITIS_TITLE,
  EXPECTED_HERO_IMAGE_TESTID,
  EXPECTED_LAUNCH_SLUGS,
  EXPECTED_NOINDEX_DIRECTIVE,
  EXPECTED_OFF_PLAN_LAUNCH_SLUGS,
  EXPECTED_OG_IMAGE_HEIGHT,
  EXPECTED_OG_IMAGE_TYPE,
  EXPECTED_OG_IMAGE_WIDTH,
  EXPECTED_PREORDER_AVAILABILITY,
  EXPECTED_WEBMCP_TOOLS,
  computeRetryDelayMs,
  evaluateArdManifestResponse,
  evaluateBairrosAltResponse,
  evaluateFilteredCatalogNoindexResponse,
  evaluateHeroLcpResponse,
  evaluateLaunchJsonLdResponse,
  evaluateLlmsTxtResponse,
  evaluateOgImageResponse,
  evaluatePageTitleResponse,
  evaluateReleaseHeaderResponse,
  evaluateRobotsTxtResponse,
  evaluateSitemapResponse,
  evaluateUppercaseRedirectResponse,
  parseCliArgs,
  verifyLiveProduction,
} from './verify-live-production.mjs';

function startMockServer(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Failed to bind mock HTTP server')));
        return;
      }
      resolve({
        server,
        origin: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

function buildValidArdManifest(canonicalOrigin = DEFAULT_CANONICAL_ORIGIN) {
  return {
    specVersion: EXPECTED_ARD_SPEC_VERSION,
    entries: [
      {
        identifier: 'urn:air:meuterraco.com.br:web:llms-txt',
        displayName: 'Terraço — llms.txt',
        type: 'text/markdown; profile="urn:air:agent-skills"',
        url: `${canonicalOrigin}/llms.txt`,
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:launches-catalog',
        displayName: 'Terraço — Lançamentos',
        type: 'application/ai-catalog+json',
        data: {
          catalogUrl: `${canonicalOrigin}/lancamentos`,
          launches: EXPECTED_LAUNCH_SLUGS.map((slug) => ({
            slug,
            name: slug,
            url: `${canonicalOrigin}/lancamentos/${slug}`,
          })),
        },
        capabilities: ['list_launches', 'get_launch_details'],
      },
      {
        identifier: 'urn:air:meuterraco.com.br:web:neighborhood-guides',
        displayName: 'Terraço — Bairros',
        type: 'application/ai-catalog+json',
        data: {
          indexUrl: `${canonicalOrigin}/bairros`,
          neighborhoods: EXPECTED_BAIRRO_SLUGS.map((slug) => ({
            slug,
            name: slug,
            url: `${canonicalOrigin}/bairros/${slug}`,
          })),
        },
        capabilities: ['list_neighborhoods', 'get_neighborhood_details'],
      },
    ],
  };
}

function buildValidLlmsTxt(canonicalOrigin = DEFAULT_CANONICAL_ORIGIN) {
  const launchLines = EXPECTED_LAUNCH_SLUGS.map(
    (slug) => `- [${slug}](${canonicalOrigin}/lancamentos/${slug}): Resumo`,
  );
  const bairroLines = EXPECTED_BAIRRO_SLUGS.map(
    (slug) => `- [${slug}](${canonicalOrigin}/bairros/${slug}): Resumo`,
  );

  return [
    '# Terraço',
    ...launchLines,
    ...bairroLines,
    `- [ARD Manifest](${canonicalOrigin}/.well-known/ard.json): ARD v${EXPECTED_ARD_SPEC_VERSION}`,
    `- [AI Catalog](${canonicalOrigin}/.well-known/ai-catalog.json): ARD v${EXPECTED_ARD_SPEC_VERSION}`,
    `- [Sitemap XML](${canonicalOrigin}/sitemap.xml)`,
  ].join('\n');
}

function buildValidSitemap(canonicalOrigin = DEFAULT_CANONICAL_ORIGIN, includeLastMod = true) {
  const urls = [
    canonicalOrigin,
    `${canonicalOrigin}/lancamentos`,
    `${canonicalOrigin}/bairros`,
    `${canonicalOrigin}/privacidade`,
    `${canonicalOrigin}/termos`,
    ...EXPECTED_LAUNCH_SLUGS.map((slug) => `${canonicalOrigin}/lancamentos/${slug}`),
    ...EXPECTED_BAIRRO_SLUGS.map((slug) => `${canonicalOrigin}/bairros/${slug}`),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((loc) =>
      includeLastMod
        ? `  <url><loc>${loc}</loc><lastmod>2026-12-10</lastmod></url>`
        : `  <url><loc>${loc}</loc></url>`,
    )
    .join('\n')}\n</urlset>`;
}

function buildValidRobotsTxt(canonicalOrigin = DEFAULT_CANONICAL_ORIGIN) {
  const searchBlocks = EXPECTED_AI_SEARCH_CRAWLERS.map((bot) => `User-agent: ${bot}\nAllow: /`);
  const trainingBlocks = EXPECTED_AI_TRAINING_CRAWLERS.map(
    (bot) => `User-agent: ${bot}\nDisallow: /`,
  );
  return [
    '# AI Search Crawlers',
    ...searchBlocks,
    '# AI Model Training Crawlers',
    ...trainingBlocks,
    'User-agent: *\nAllow: /',
    `Sitemap: ${canonicalOrigin}/sitemap.xml\n# llms.txt: ${canonicalOrigin}/llms.txt`,
  ].join('\n\n');
}

function buildOgMetaTags(imagePath, canonicalOrigin = DEFAULT_CANONICAL_ORIGIN) {
  return [
    `<meta property="og:image" content="${canonicalOrigin}${imagePath}">`,
    `<meta property="og:image:type" content="${EXPECTED_OG_IMAGE_TYPE}">`,
    `<meta property="og:image:width" content="${EXPECTED_OG_IMAGE_WIDTH}">`,
    `<meta property="og:image:height" content="${EXPECTED_OG_IMAGE_HEIGHT}">`,
  ].join('');
}

function buildLaunchHtml(slug, availability = EXPECTED_PREORDER_AVAILABILITY, ogImagePath) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateListing',
        name: 'Prime View — Estoril, Belo Horizonte',
        offers: {
          '@type': 'Offer',
          priceCurrency: 'BRL',
          price: 484676,
          availability,
        },
      },
    ],
  };

  return `<!doctype html><html><head><title>Prime View</title>${buildOgMetaTags(ogImagePath ?? `/images/og/lancamentos/${slug}.jpg`)}<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body></body></html>`;
}

function buildBairroHtml(
  slug,
  { title, includeOffers, availability = EXPECTED_PREORDER_AVAILABILITY } = {},
) {
  const pageTitle = title ?? `Lançamentos em ${slug} | Terraço`;
  const graph = [
    {
      '@type': 'WebPage',
      name: pageTitle,
    },
  ];
  if (includeOffers) {
    graph.push({
      '@type': 'ItemList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          item: {
            '@type': 'RealEstateListing',
            offers: {
              '@type': 'Offer',
              priceCurrency: 'BRL',
              price: 484676,
              availability,
            },
          },
        },
      ],
    });
  }

  return `<!doctype html><html><head><title>${pageTitle}</title>${buildOgMetaTags(`/images/og/bairros/${slug}.jpg`)}<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script></head><body></body></html>`;
}

function buildHomeHtml({ fetchPriority = 'high', loading = 'eager' } = {}) {
  const fpAttr = fetchPriority ? ` fetchpriority="${fetchPriority}"` : '';
  const loadingAttr = loading ? ` loading="${loading}"` : '';
  return `<!doctype html><html><head><title>Terraço</title></head><body><img data-testid="${EXPECTED_HERO_IMAGE_TESTID}" src="/images/lancamentos/prime-view/cover.webp" alt="Prime View"${fpAttr}${loadingAttr}></body></html>`;
}

function buildBairrosIndexHtml({ emptyAlt = false } = {}) {
  const secondAlt = emptyAlt ? '' : 'Vista aérea do Prado em Belo Horizonte';
  return `<!doctype html><html><head><title>Bairros | Terraço</title></head><body><main><img src="/images/lancamentos/prime-view/cover.webp" alt="Fachada do Prime View no Estoril"><img src="/images/lancamentos/brumadinho-165/localizacao-prado.webp" alt="${secondAlt}"></main><footer><img src="/images/footer-cobogo-backdrop.svg" alt="" aria-hidden="true"></footer></body></html>`;
}

function buildFilteredCatalogHtml(robotsContent = EXPECTED_NOINDEX_DIRECTIVE) {
  return `<!doctype html><html><head><title>Lançamentos | Terraço</title><meta name="robots" content="${robotsContent}"></head><body></body></html>`;
}

describe('verify-live-production', () => {
  it('parses CLI arguments and environment defaults', () => {
    const defaults = parseCliArgs([], {});
    assert.equal(defaults.origin, DEFAULT_ORIGIN);
    assert.equal(defaults.canonicalOrigin, DEFAULT_CANONICAL_ORIGIN);
    assert.equal(defaults.retries, 1);
    assert.equal(defaults.cacheBust, false);
    assert.equal(defaults.expectedRelease, '');

    const custom = parseCliArgs(
      [
        '--origin=http://127.0.0.1:4100',
        '--retries',
        '4',
        '--retry-delay-ms',
        '2000',
        '--backoff-factor=2',
        '--max-retry-delay-ms=10000',
        '--timeout-ms=5000',
        '--expected-release=rev-2026-12-10',
        '--cache-bust',
      ],
      {},
    );
    assert.equal(custom.origin, 'http://127.0.0.1:4100');
    assert.equal(custom.retries, 4);
    assert.equal(custom.retryDelayMs, 2000);
    assert.equal(custom.backoffFactor, 2);
    assert.equal(custom.maxRetryDelayMs, 10000);
    assert.equal(custom.timeoutMs, 5000);
    assert.equal(custom.expectedRelease, 'rev-2026-12-10');
    assert.equal(custom.cacheBust, true);

    assert.equal(computeRetryDelayMs(1, 2000, 2, 10000), 2000);
    assert.equal(computeRetryDelayMs(2, 2000, 2, 10000), 4000);
    assert.equal(computeRetryDelayMs(4, 2000, 2, 10000), 10000);
  });

  it('rejects phantom capabilities and stale specVersion in ARD manifest', () => {
    const staleManifest = buildValidArdManifest();
    staleManifest.specVersion = '0.9';
    staleManifest.entries[1].capabilities.push('search_launches', 'filter_launches');

    const result = evaluateArdManifestResponse({
      url: 'https://meuterraco.com.br/.well-known/ard.json',
      status: 200,
      body: JSON.stringify(staleManifest),
    });

    assert.equal(result.ok, false);
    assert.ok(result.errors.some((err) => err.includes('specVersion mismatch')));
    assert.ok(
      result.errors.some((err) => err.includes('phantom WebMCP capability "search_launches"')),
    );
    assert.ok(
      result.errors.some((err) => err.includes('phantom WebMCP capability "filter_launches"')),
    );
  });

  it('detects stale llms.txt, incomplete sitemap or missing lastmod, InStock offers, and wrong Buritis title', () => {
    const staleLlms = evaluateLlmsTxtResponse({
      url: 'https://meuterraco.com.br/llms.txt',
      status: 200,
      body: '# Terraço\nARD v0.2\n',
    });
    assert.equal(staleLlms.ok, false);
    assert.ok(staleLlms.errors.some((err) => err.includes('ARD version mismatch')));
    assert.ok(staleLlms.errors.some((err) => err.includes('ai-catalog.json')));

    const incompleteSitemap = evaluateSitemapResponse({
      url: 'https://meuterraco.com.br/sitemap.xml',
      status: 200,
      body: '<urlset><url><loc>https://meuterraco.com.br/</loc><lastmod>2026-12-10</lastmod></url></urlset>',
    });
    assert.equal(incompleteSitemap.ok, false);
    assert.ok(incompleteSitemap.errors.some((err) => err.includes('/lancamentos/prime-view')));

    const sitemapMissingLastMod = evaluateSitemapResponse({
      url: 'https://meuterraco.com.br/sitemap.xml',
      status: 200,
      body: buildValidSitemap(DEFAULT_CANONICAL_ORIGIN, false),
    });
    assert.equal(sitemapMissingLastMod.ok, false);
    assert.ok(sitemapMissingLastMod.errors.some((err) => err.includes('missing <lastmod>')));

    const validSitemap = evaluateSitemapResponse({
      url: 'https://meuterraco.com.br/sitemap.xml',
      status: 200,
      body: buildValidSitemap(DEFAULT_CANONICAL_ORIGIN, true),
    });
    assert.equal(validSitemap.ok, true);

    const inStockLaunch = evaluateLaunchJsonLdResponse({
      url: 'https://meuterraco.com.br/lancamentos/prime-view',
      status: 200,
      body: buildLaunchHtml('prime-view', 'https://schema.org/InStock'),
    });
    assert.equal(inStockLaunch.ok, false);
    assert.ok(inStockLaunch.errors.some((err) => err.includes('https://schema.org/PreOrder')));

    const staleBuritis = evaluatePageTitleResponse({
      url: 'https://meuterraco.com.br/bairros/buritis',
      status: 200,
      body: '<html><head><title>Lançamentos no Buritis, Belo Horizonte | Terraço</title></head></html>',
      expectedTitle: EXPECTED_BURITIS_TITLE,
    });
    assert.equal(staleBuritis.ok, false);
    assert.ok(staleBuritis.errors.some((err) => err.includes('<title> mismatch')));
  });

  it('validates pass and fail cases for all 8 SEO invariants and release metadata header', () => {
    // 1. Bairros non-empty alt attributes
    assert.equal(
      evaluateBairrosAltResponse({
        url: 'https://meuterraco.com.br/bairros',
        status: 200,
        body: buildBairrosIndexHtml({ emptyAlt: false }),
      }).ok,
      true,
    );
    const emptyAltRes = evaluateBairrosAltResponse({
      url: 'https://meuterraco.com.br/bairros',
      status: 200,
      body: buildBairrosIndexHtml({ emptyAlt: true }),
    });
    assert.equal(emptyAltRes.ok, false);
    assert.ok(emptyAltRes.errors.some((err) => err.includes('empty or missing alt')));

    // 2. 1200x630 JPEG og:image tags
    assert.equal(
      evaluateOgImageResponse({
        url: 'https://meuterraco.com.br/lancamentos/prime-view',
        status: 200,
        body: buildLaunchHtml('prime-view'),
      }).ok,
      true,
    );
    const webpOgRes = evaluateOgImageResponse({
      url: 'https://meuterraco.com.br/lancamentos/prime-view',
      status: 200,
      body: '<html><head><meta content="https://meuterraco.com.br/images/cover.webp" property="og:image"><meta property="og:image:type" content="image/webp"><meta property="og:image:width" content="800"><meta property="og:image:height" content="480"></head></html>',
    });
    assert.equal(webpOgRes.ok, false);
    assert.ok(webpOgRes.errors.some((err) => err.includes('JPEG asset')));
    assert.ok(webpOgRes.errors.some((err) => err.includes('og:image:width mismatch')));

    // 3. Filtered catalog noindex header + meta robots
    assert.equal(
      evaluateFilteredCatalogNoindexResponse({
        url: 'https://meuterraco.com.br/lancamentos?q=buritis',
        status: 200,
        headers: { 'x-robots-tag': 'noindex, follow' },
        body: buildFilteredCatalogHtml('noindex, follow'),
      }).ok,
      true,
    );
    const missingNoindexRes = evaluateFilteredCatalogNoindexResponse({
      url: 'https://meuterraco.com.br/lancamentos?q=buritis',
      status: 200,
      headers: {},
      body: buildFilteredCatalogHtml('index, follow'),
    });
    assert.equal(missingNoindexRes.ok, false);
    assert.ok(missingNoindexRes.errors.some((err) => err.includes('missing X-Robots-Tag')));
    assert.ok(
      missingNoindexRes.errors.some((err) => err.includes('<meta name="robots"> mismatch')),
    );

    // 4. robots.txt AI crawler directives and /llms.txt reference
    assert.equal(
      evaluateRobotsTxtResponse({
        url: 'https://meuterraco.com.br/robots.txt',
        status: 200,
        body: buildValidRobotsTxt(),
      }).ok,
      true,
    );
    const staleRobotsRes = evaluateRobotsTxtResponse({
      url: 'https://meuterraco.com.br/robots.txt',
      status: 200,
      body: 'User-agent: *\nAllow: /\nSitemap: https://meuterraco.com.br/sitemap.xml\n',
    });
    assert.equal(staleRobotsRes.ok, false);
    assert.ok(staleRobotsRes.errors.some((err) => err.includes('OAI-SearchBot')));
    assert.ok(staleRobotsRes.errors.some((err) => err.includes('GPTBot')));
    assert.ok(staleRobotsRes.errors.some((err) => err.includes('/llms.txt')));

    // 5. Uppercase path HTTP 301 redirect to /lancamentos
    assert.equal(
      evaluateUppercaseRedirectResponse({
        url: 'https://meuterraco.com.br/LANCAMENTOS',
        status: 301,
        headers: { location: '/lancamentos?_cb=123-1' },
      }).ok,
      true,
    );
    const wrongRedirectRes = evaluateUppercaseRedirectResponse({
      url: 'https://meuterraco.com.br/LANCAMENTOS',
      status: 404,
      headers: {},
    });
    assert.equal(wrongRedirectRes.ok, false);
    assert.ok(wrongRedirectRes.errors.some((err) => err.includes('expected HTTP 301')));

    // 6. Homepage desktop hero LCP fetchpriority="high" without loading="lazy"
    assert.equal(
      evaluateHeroLcpResponse({
        url: 'https://meuterraco.com.br/',
        status: 200,
        body: buildHomeHtml({ fetchPriority: 'high', loading: 'eager' }),
      }).ok,
      true,
    );
    const lazyHeroRes = evaluateHeroLcpResponse({
      url: 'https://meuterraco.com.br/',
      status: 200,
      body: buildHomeHtml({ fetchPriority: '', loading: 'lazy' }),
    });
    assert.equal(lazyHeroRes.ok, false);
    assert.ok(lazyHeroRes.errors.some((err) => err.includes('fetchpriority="high"')));
    assert.ok(lazyHeroRes.errors.some((err) => err.includes('loading="lazy"')));

    // 7. Release metadata header
    assert.equal(
      evaluateReleaseHeaderResponse({
        url: 'https://meuterraco.com.br/',
        status: 200,
        headers: { 'x-app-release': 'terraco-build-2026-12-10-001' },
        expectedRelease: 'terraco-build-2026-12-10-001',
      }).ok,
      true,
    );
    const missingReleaseRes = evaluateReleaseHeaderResponse({
      url: 'https://meuterraco.com.br/',
      status: 200,
      headers: {},
    });
    assert.equal(missingReleaseRes.ok, false);
    assert.ok(missingReleaseRes.errors.some((err) => err.includes('missing x-app-release')));
    const mismatchReleaseRes = evaluateReleaseHeaderResponse({
      url: 'https://meuterraco.com.br/',
      status: 200,
      headers: { 'x-app-release': 'old-rev' },
      expectedRelease: 'new-rev',
    });
    assert.equal(mismatchReleaseRes.ok, false);
    assert.ok(mismatchReleaseRes.errors.some((err) => err.includes('release mismatch')));
  });

  it('stays in sync with repository catalog, WebMCP registry, and ARD builder', async () => {
    const [{ launches, bairros }, webmcpSource, builderSource] = await Promise.all([
      loadCatalog(),
      readFile(WEBMCP_PROVIDERS_PATH, 'utf8'),
      readFile(AI_DISCOVERY_BUILDER_PATH, 'utf8'),
    ]);

    const publishedLaunches = launches.filter((item) => item.published !== false);
    const publishedBairros = bairros.filter((item) => item.published !== false);
    const publishedLaunchSlugs = publishedLaunches.map((item) => item.slug);
    const publishedBairroSlugs = publishedBairros.map((item) => item.slug);
    const bairrosWithDirectLaunches = publishedBairros
      .filter((bairro) =>
        publishedLaunches.some((launch) =>
          (bairro.matchBairros ?? [bairro.nome]).some(
            (name) => name.toLowerCase() === launch.bairro.toLowerCase(),
          ),
        ),
      )
      .map((item) => item.slug);
    const registeredTools = extractWebMcpToolNames(webmcpSource);
    const buritis = bairros.find((item) => item.slug === 'buritis');

    assert.deepEqual(EXPECTED_LAUNCH_SLUGS, publishedLaunchSlugs);
    assert.deepEqual(EXPECTED_BAIRRO_SLUGS, publishedBairroSlugs);
    assert.deepEqual(EXPECTED_BAIRRO_WITH_LAUNCHES_SLUGS, bairrosWithDirectLaunches);
    assert.deepEqual(EXPECTED_WEBMCP_TOOLS, registeredTools);
    assert.ok(buritis, 'buritis entry must exist in bairros.data.ts');
    assert.equal(EXPECTED_BURITIS_TITLE, buritis.tituloSeo);
    assert.ok(
      builderSource.includes(`ARD_SPEC_VERSION = '${EXPECTED_ARD_SPEC_VERSION}'`),
      `ai-discovery-builder.ts must declare ARD_SPEC_VERSION = '${EXPECTED_ARD_SPEC_VERSION}'`,
    );
  });

  describe('against live local HTTP server', () => {
    let mode = 'valid';
    let requestsSeen = [];
    let attemptCount = 0;
    let mockServer;
    const bairroWithLaunchesSet = new Set(EXPECTED_BAIRRO_WITH_LAUNCHES_SLUGS);

    const handler = (req, res) => {
      const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      requestsSeen.push(req.url ?? '/');

      if (mode === 'flaky-once') {
        attemptCount += 1;
        // Total unique HTTP fetches per attempt:
        // ard, ai-catalog, llms, sitemap, robots, /, /bairros, /lancamentos?q=buritis, /LANCAMENTOS,
        // + 4 launches + 5 bairros = 18
        if (attemptCount <= 18) {
          res.writeHead(503, { 'Content-Type': 'text/plain' });
          res.end('rolling out');
          return;
        }
      }

      const commonHeaders = {
        'X-App-Release': 'rev-2026-12-10-abc123',
      };

      if (parsedUrl.pathname === '/.well-known/ard.json') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify(buildValidArdManifest()));
        return;
      }

      if (parsedUrl.pathname === '/.well-known/ai-catalog.json') {
        const payload = buildValidArdManifest();
        if (mode === 'divergent-catalog') {
          payload.entries[1].capabilities = ['list_launches'];
        }
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
        return;
      }

      if (parsedUrl.pathname === '/llms.txt') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(buildValidLlmsTxt());
        return;
      }

      if (parsedUrl.pathname === '/sitemap.xml') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'application/xml' });
        res.end(buildValidSitemap());
        return;
      }

      if (parsedUrl.pathname === '/robots.txt') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(buildValidRobotsTxt());
        return;
      }

      if (parsedUrl.pathname === '/LANCAMENTOS') {
        res.writeHead(301, {
          ...commonHeaders,
          Location: `/lancamentos${parsedUrl.search}`,
        });
        res.end();
        return;
      }

      if (parsedUrl.pathname === '/') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildHomeHtml());
        return;
      }

      if (parsedUrl.pathname === '/bairros') {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildBairrosIndexHtml());
        return;
      }

      if (parsedUrl.pathname === '/lancamentos' && parsedUrl.searchParams.has('q')) {
        res.writeHead(200, {
          ...commonHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': EXPECTED_NOINDEX_DIRECTIVE,
        });
        res.end(buildFilteredCatalogHtml());
        return;
      }

      const bairroSlug = EXPECTED_BAIRRO_SLUGS.find(
        (slug) => parsedUrl.pathname === `/bairros/${slug}`,
      );
      if (bairroSlug) {
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          buildBairroHtml(bairroSlug, {
            title: bairroSlug === 'buritis' ? EXPECTED_BURITIS_TITLE : undefined,
            includeOffers: bairroWithLaunchesSet.has(bairroSlug),
          }),
        );
        return;
      }

      const launchSlug = EXPECTED_OFF_PLAN_LAUNCH_SLUGS.find(
        (slug) => parsedUrl.pathname === `/lancamentos/${slug}`,
      );
      if (launchSlug) {
        const availability =
          mode === 'instock-launch' ? 'https://schema.org/InStock' : EXPECTED_PREORDER_AVAILABILITY;
        res.writeHead(200, { ...commonHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildLaunchHtml(launchSlug, availability));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
    };

    before(async () => {
      mockServer = await startMockServer(handler);
    });

    after(async () => {
      await closeServer(mockServer.server);
    });

    it('passes when all live production surfaces match repository expectations', async () => {
      mode = 'valid';
      requestsSeen = [];
      const result = await verifyLiveProduction({
        origin: mockServer.origin,
        cacheBust: true,
        expectedRelease: 'rev-2026-12-10-abc123',
        nowImpl: () => 1700000000000,
      });

      assert.equal(result.ok, true);
      assert.equal(result.attempts, 1);
      // 10 core probes + 8 launch probes (4 PreOrder + 4 OG) + 10 bairro probes (5 OG + 4 PreOrder + 1 Buritis title) = 28
      assert.equal(result.results.length, 28);
      assert.ok(requestsSeen.every((reqUrl) => reqUrl.includes('_cb=1700000000000-1')));
    });

    it('fails when ai-catalog.json diverges from ard.json', async () => {
      mode = 'divergent-catalog';
      const result = await verifyLiveProduction({
        origin: mockServer.origin,
      });

      assert.equal(result.ok, false);
      const catalogResult = result.results.find((entry) =>
        entry.url.endsWith('/.well-known/ai-catalog.json'),
      );
      assert.ok(catalogResult);
      assert.equal(catalogResult.ok, false);
      assert.ok(catalogResult.errors.some((err) => err.includes('diverges')));
    });

    it('fails when an off-plan launch emits InStock instead of PreOrder', async () => {
      mode = 'instock-launch';
      const result = await verifyLiveProduction({
        origin: mockServer.origin,
      });

      assert.equal(result.ok, false);
      const primeView = result.results.find(
        (entry) =>
          entry.label === 'Launch PreOrder JSON-LD (prime-view)' &&
          entry.url.endsWith('/lancamentos/prime-view'),
      );
      assert.ok(primeView);
      assert.equal(primeView.ok, false);
      assert.ok(primeView.errors.some((err) => err.includes('PreOrder')));
    });

    it('retries with backoff and passes once rollout completes', async () => {
      mode = 'flaky-once';
      attemptCount = 0;
      const recordedDelays = [];
      const result = await verifyLiveProduction({
        origin: mockServer.origin,
        retries: 2,
        retryDelayMs: 250,
        backoffFactor: 2,
        sleepImpl: async (ms) => {
          recordedDelays.push(ms);
        },
      });

      assert.equal(result.ok, true);
      assert.equal(result.attempts, 2);
      assert.deepEqual(recordedDelays, [250]);
    });
  });
});
