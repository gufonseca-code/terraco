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
  EXPECTED_ARD_SPEC_VERSION,
  EXPECTED_BAIRRO_SLUGS,
  EXPECTED_BURITIS_TITLE,
  EXPECTED_LAUNCH_SLUGS,
  EXPECTED_OFF_PLAN_LAUNCH_SLUGS,
  EXPECTED_PREORDER_AVAILABILITY,
  EXPECTED_WEBMCP_TOOLS,
  computeRetryDelayMs,
  evaluateArdManifestResponse,
  evaluateLaunchJsonLdResponse,
  evaluateLlmsTxtResponse,
  evaluatePageTitleResponse,
  evaluateSitemapResponse,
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
        capabilities: [
          'list_launches',
          'get_launch_details',
          'compare_launches',
          'simulate_bank_financing',
          'simulate_payment_flow',
        ],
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

function buildValidSitemap(canonicalOrigin = DEFAULT_CANONICAL_ORIGIN) {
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
    .map((loc) => `  <url><loc>${loc}</loc></url>`)
    .join('\n')}\n</urlset>`;
}

function buildLaunchHtml(availability = EXPECTED_PREORDER_AVAILABILITY) {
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

  return `<!doctype html><html><head><title>Prime View</title><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body></body></html>`;
}

describe('verify-live-production', () => {
  it('parses CLI arguments and environment defaults', () => {
    const defaults = parseCliArgs([], {});
    assert.equal(defaults.origin, DEFAULT_ORIGIN);
    assert.equal(defaults.canonicalOrigin, DEFAULT_CANONICAL_ORIGIN);
    assert.equal(defaults.retries, 1);
    assert.equal(defaults.cacheBust, false);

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

  it('detects stale llms.txt, incomplete sitemap, InStock offers, and wrong Buritis title', () => {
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
      body: '<urlset><url><loc>https://meuterraco.com.br/</loc></url></urlset>',
    });
    assert.equal(incompleteSitemap.ok, false);
    assert.ok(incompleteSitemap.errors.some((err) => err.includes('/lancamentos/prime-view')));

    const inStockLaunch = evaluateLaunchJsonLdResponse({
      url: 'https://meuterraco.com.br/lancamentos/prime-view',
      status: 200,
      body: buildLaunchHtml('https://schema.org/InStock'),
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

  it('stays in sync with repository catalog, WebMCP registry, and ARD builder', async () => {
    const [{ launches, bairros }, webmcpSource, builderSource] = await Promise.all([
      loadCatalog(),
      readFile(WEBMCP_PROVIDERS_PATH, 'utf8'),
      readFile(AI_DISCOVERY_BUILDER_PATH, 'utf8'),
    ]);

    const publishedLaunchSlugs = launches
      .filter((item) => item.published !== false)
      .map((item) => item.slug);
    const publishedBairroSlugs = bairros
      .filter((item) => item.published !== false)
      .map((item) => item.slug);
    const registeredTools = extractWebMcpToolNames(webmcpSource);
    const buritis = bairros.find((item) => item.slug === 'buritis');

    assert.deepEqual(EXPECTED_LAUNCH_SLUGS, publishedLaunchSlugs);
    assert.deepEqual(EXPECTED_BAIRRO_SLUGS, publishedBairroSlugs);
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

    const handler = (req, res) => {
      const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      requestsSeen.push(req.url ?? '/');

      if (mode === 'flaky-once') {
        attemptCount += 1;
        // Total probes per attempt: ard, ai-catalog, llms, sitemap, buritis + 4 launches = 9
        if (attemptCount <= 9) {
          res.writeHead(503, { 'Content-Type': 'text/plain' });
          res.end('rolling out');
          return;
        }
      }

      if (parsedUrl.pathname === '/.well-known/ard.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(buildValidArdManifest()));
        return;
      }

      if (parsedUrl.pathname === '/.well-known/ai-catalog.json') {
        const payload = buildValidArdManifest();
        if (mode === 'divergent-catalog') {
          payload.entries[1].capabilities = ['list_launches'];
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
        return;
      }

      if (parsedUrl.pathname === '/llms.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(buildValidLlmsTxt());
        return;
      }

      if (parsedUrl.pathname === '/sitemap.xml') {
        res.writeHead(200, { 'Content-Type': 'application/xml' });
        res.end(buildValidSitemap());
        return;
      }

      if (parsedUrl.pathname === '/bairros/buritis') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          `<!doctype html><html><head><title>${EXPECTED_BURITIS_TITLE}</title></head></html>`,
        );
        return;
      }

      if (
        EXPECTED_OFF_PLAN_LAUNCH_SLUGS.some((slug) => parsedUrl.pathname === `/lancamentos/${slug}`)
      ) {
        const availability =
          mode === 'instock-launch' ? 'https://schema.org/InStock' : EXPECTED_PREORDER_AVAILABILITY;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildLaunchHtml(availability));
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
        nowImpl: () => 1700000000000,
      });

      assert.equal(result.ok, true);
      assert.equal(result.attempts, 1);
      assert.equal(result.results.length, 9);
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
      const primeView = result.results.find((entry) =>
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
