import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { verifyLiveSeo } from './verify-live-seo.mjs';

function makeResponse(body, { status = 200, headers = {} } = {}) {
  const normalizedHeaders = new Map(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    status,
    headers: {
      get(name) {
        return normalizedHeaders.get(name.toLowerCase()) ?? null;
      },
    },
    async text() {
      return body;
    },
  };
}

function makeValidHtml({ title, description, canonical, jsonLd }) {
  return [
    '<!doctype html>',
    '<html lang="pt-BR"><head>',
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    '<meta name="robots" content="index, follow" />',
    `<link rel="canonical" href="${canonical}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="pt_BR" />',
    '<meta property="og:site_name" content="Terraço" />',
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    '<meta property="og:image" content="https://meuterraco.com.br/images/lancamentos/prime-view/cover.webp" />',
    '<meta property="og:image:width" content="1024" />',
    '<meta property="og:image:height" content="614" />',
    '<meta property="og:image:alt" content="Prime View" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    '<meta name="twitter:image" content="https://meuterraco.com.br/images/lancamentos/prime-view/cover.webp" />',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : '',
    '</head><body><main>Ok</main></body></html>',
  ].join('\n');
}

describe('verifyLiveSeo (offline mocked fetch)', () => {
  const baseUrl = 'https://meuterraco.com.br';

  function buildMockFetch(overrides = {}) {
    const routes = {
      'https://meuterraco.com.br/lancamentos/': makeResponse('', {
        status: 301,
        headers: { Location: '/lancamentos' },
      }),
      'https://meuterraco.com.br/bairros/': makeResponse('', {
        status: 301,
        headers: { Location: '/bairros' },
      }),
      'https://meuterraco.com.br/privacidade/': makeResponse('', {
        status: 301,
        headers: { Location: '/privacidade' },
      }),
      'https://www.meuterraco.com.br/': makeResponse('', {
        status: 301,
        headers: { Location: 'https://meuterraco.com.br/' },
      }),
      'https://meuterraco.com.br/robots.txt': makeResponse(
        'User-Agent: *\nAllow: /\n\nSitemap: https://meuterraco.com.br/sitemap.xml\n',
      ),
      'https://meuterraco.com.br/sitemap.xml': makeResponse(
        '<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>https://meuterraco.com.br</loc></url><url><loc>https://meuterraco.com.br/privacidade</loc></url></urlset>',
      ),
      'https://meuterraco.com.br/llms.txt': makeResponse(
        '# Terraço\n- [Prime View](https://meuterraco.com.br/lancamentos/prime-view)\n- [Estoril](https://meuterraco.com.br/bairros/estoril)\n',
      ),
      'https://meuterraco.com.br/.well-known/ard.json': makeResponse(
        JSON.stringify({ specVersion: '1.0', entries: [{}, {}, {}] }),
      ),
      'https://meuterraco.com.br/': makeResponse(
        makeValidHtml({
          title: 'Terraço — Seu próximo canto, sem burocracia',
          description:
            'Curadoria de lançamentos imobiliários residenciais, com informações claras e atendimento direto no WhatsApp.',
          canonical: 'https://meuterraco.com.br',
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [{ '@type': 'RealEstateAgent' }, { '@type': 'WebSite' }],
          },
        }),
      ),
      'https://meuterraco.com.br/privacidade': makeResponse(
        makeValidHtml({
          title: 'Política de Privacidade | Terraço',
          description:
            'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.',
          canonical: 'https://meuterraco.com.br/privacidade',
        }),
      ),
      'https://meuterraco.com.br/rota-inexistente-seo-parity-check': makeResponse(
        '<!doctype html><html><head><title>Página não encontrada | Terraço</title><meta name="robots" content="noindex, nofollow" /></head><body>404</body></html>',
        { status: 404 },
      ),
      ...overrides,
    };

    return async (url) => {
      if (!(url in routes)) {
        return makeResponse('Not Found', { status: 404 });
      }
      return routes[url];
    };
  }

  it('passes when redirects, static SEO artifacts, routes, and 404 match parity expectations', async () => {
    const result = await verifyLiveSeo({
      baseUrl,
      fetchImpl: buildMockFetch(),
      routes: ['', 'privacidade'],
      bairrosWithLaunches: new Set(),
      publishedLaunches: [{ slug: 'prime-view' }],
      publishedBairros: [{ slug: 'estoril' }],
      checkWwwRedirect: true,
    });

    assert.deepEqual(result.failures, []);
    assert.ok(result.checks.length >= 10);
  });

  it('reports failures on redirect drift, missing sitemap URLs, broken metadata, and indexable 404', async () => {
    const result = await verifyLiveSeo({
      baseUrl,
      fetchImpl: buildMockFetch({
        'https://meuterraco.com.br/lancamentos/': makeResponse('ok', { status: 200 }),
        'https://meuterraco.com.br/sitemap.xml': makeResponse('<urlset></urlset>'),
        'https://meuterraco.com.br/privacidade': makeResponse(
          '<html><head><title>Curto</title></head></html>',
        ),
        'https://meuterraco.com.br/rota-inexistente-seo-parity-check': makeResponse(
          '<html><head><title>Home</title><meta name="robots" content="index, follow" /></head></html>',
          { status: 200 },
        ),
      }),
      routes: ['', 'privacidade'],
      bairrosWithLaunches: new Set(),
      publishedLaunches: [{ slug: 'prime-view' }],
      publishedBairros: [{ slug: 'estoril' }],
      checkWwwRedirect: true,
    });

    const failedNames = result.failures.map((f) => f.name);
    assert.ok(failedNames.includes('redirect /lancamentos/'));
    assert.ok(failedNames.includes('/sitemap.xml'));
    assert.ok(failedNames.includes('route /privacidade'));
    assert.ok(failedNames.includes('404 /rota-inexistente-seo-parity-check'));
  });
});
