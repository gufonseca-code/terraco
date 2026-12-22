import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  validateNotFoundHtml,
  validatePrerenderedHtml,
  verifyPrerenderRoutes,
} from './verify-prerender-routes.mjs';

function buildFullValidHtml({
  title = 'Terraço — Seu próximo canto, sem burocracia',
  description = 'Curadoria de lançamentos imobiliários residenciais, com informações claras e atendimento direto no WhatsApp.',
  canonical = 'https://meuterraco.com.br',
  robots = 'index, follow',
  ogImage = 'https://meuterraco.com.br/images/lancamentos/prime-view/cover.webp',
  twitterCard = 'summary_large_image',
  jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'RealEstateAgent', name: 'Terraço' },
      { '@type': 'WebSite', name: 'Terraço' },
    ],
  },
} = {}) {
  const jsonLdScript =
    jsonLd === null
      ? ''
      : `  <script type="application/ld+json">${typeof jsonLd === 'string' ? jsonLd : JSON.stringify(jsonLd)}</script>`;
  return [
    '<!doctype html>',
    '<html lang="pt-BR">',
    '<head>',
    '  <meta charset="utf-8" />',
    `  <title>${title}</title>`,
    description !== null ? `  <meta name="description" content="${description}" />` : '',
    robots !== null ? `  <meta name="robots" content="${robots}" />` : '',
    canonical !== null ? `  <link rel="canonical" href="${canonical}" />` : '',
    '  <meta property="og:type" content="website" />',
    '  <meta property="og:locale" content="pt_BR" />',
    '  <meta property="og:site_name" content="Terraço" />',
    canonical !== null ? `  <meta property="og:url" content="${canonical}" />` : '',
    `  <meta property="og:title" content="${title}" />`,
    description !== null ? `  <meta property="og:description" content="${description}" />` : '',
    ogImage !== null ? `  <meta property="og:image" content="${ogImage}" />` : '',
    '  <meta property="og:image:width" content="1024" />',
    '  <meta property="og:image:height" content="614" />',
    '  <meta property="og:image:alt" content="Fachada do residencial Prime View" />',
    twitterCard !== null ? `  <meta name="twitter:card" content="${twitterCard}" />` : '',
    `  <meta name="twitter:title" content="${title}" />`,
    description !== null ? `  <meta name="twitter:description" content="${description}" />` : '',
    ogImage !== null ? `  <meta name="twitter:image" content="${ogImage}" />` : '',
    jsonLdScript,
    '</head>',
    '<body>',
    '  <main><h1>Lançamentos em BH</h1></main>',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

const VALID_HTML = buildFullValidHtml();

describe('validatePrerenderedHtml', () => {
  it('accepts valid prerendered HTML including multiline titles', () => {
    const html = [
      '<!doctype html>',
      '<html><head>',
      '<title>\n  Savassi, Belo Horizonte | Terraço\n</title>',
      '<meta content="index, follow" name="robots">',
      '<meta name="description" content="Guia sem noindex no conteúdo">',
      '</head><body><main>Conteúdo válido</main></body></html>',
    ].join('\n');

    assert.deepEqual(validatePrerenderedHtml(html), []);
  });

  it('rejects missing <title> tag', () => {
    const html = '<!doctype html><html><head></head><body><main>Ok</main></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /missing <title>/i);
  });

  it('rejects empty or whitespace-only <title> tag', () => {
    const html = '<!doctype html><html><head><title>   \n\t </title></head><body></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /empty <title>/i);
  });

  it('rejects 404 <title> text (including multiline)', () => {
    const html = [
      '<!doctype html>',
      '<html><head>',
      '<title>\n  Página não encontrada | Terraço\n</title>',
      '</head><body></body></html>',
    ].join('\n');
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /404 <title>/i);
  });

  it('rejects robots noindex meta tag in standard attribute order', () => {
    const html =
      '<html><head><title>Ok</title><meta name="robots" content="noindex, nofollow"></head></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /noindex/i);
  });

  it('allows robots noindex, follow when allowNoindex is true', () => {
    const html =
      '<html><head><title>Comparar lançamentos | Terraço</title><meta name="robots" content="noindex, follow"></head></html>';
    assert.deepEqual(validatePrerenderedHtml(html, { allowNoindex: true }), []);
  });

  it('rejects robots noindex meta tag with reversed attributes, single quotes, extra whitespace, and uppercase', () => {
    const html = [
      '<html><head><title>Ok</title>',
      "<META  CONTENT = 'follow, NOINDEX'   NAME = 'ROBOTS' />",
      '</head></html>',
    ].join('\n');
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /noindex/i);
  });

  it('rejects <app-not-found-page> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-not-found-page></app-not-found-page></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-not-found-page>/i);
  });

  it('rejects <app-page-error-fallback> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-page-error-fallback class="block"></app-page-error-fallback></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-page-error-fallback>/i);
  });

  it('rejects <app-error-state> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-error-state></app-error-state></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-error-state>/i);
  });

  it('rejects role="alert" error markers (double and single quotes)', () => {
    const doubleQuoted =
      '<html><head><title>Ok</title></head><body><section role="alert">Erro</section></body></html>';
    const singleQuoted =
      "<html><head><title>Ok</title></head><body><section role='alert'>Erro</section></body></html>";

    assert.match(validatePrerenderedHtml(doubleQuoted)[0], /role="alert"/i);
    assert.match(validatePrerenderedHtml(singleQuoted)[0], /role="alert"/i);
  });
});

describe('verifyPrerenderRoutes', () => {
  it('validates prerendered HTML files and flags 404/error routes in a fixture directory', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-prerender-verify-'));
    try {
      const serverRoutesPath = path.join(tempDir, 'app.routes.server.ts');
      const distBrowserDir = path.join(tempDir, 'browser');

      await writeFile(
        serverRoutesPath,
        [
          'export const serverRoutes = [',
          "  { path: '', renderMode: RenderMode.Prerender },",
          "  { path: 'broken', renderMode: RenderMode.Prerender },",
          "  { path: '404', renderMode: RenderMode.Prerender },",
          '];',
        ].join('\n'),
      );

      await mkdir(path.join(distBrowserDir, 'broken'), { recursive: true });
      await mkdir(path.join(distBrowserDir, '.well-known'), { recursive: true });

      await writeFile(path.join(distBrowserDir, 'index.html'), VALID_HTML);
      await writeFile(
        path.join(distBrowserDir, 'broken', 'index.html'),
        [
          '<!doctype html>',
          '<html><head>',
          '<title>Página não encontrada | Terraço</title>',
          '<meta name="robots" content="noindex, nofollow">',
          '</head><body>',
          '<app-not-found-page><app-page-error-fallback></app-page-error-fallback></app-not-found-page>',
          '</body></html>',
        ].join('\n'),
      );

      await writeFile(
        path.join(distBrowserDir, '404.html'),
        '<!doctype html><html><head><title>Página não encontrada | Terraço</title><meta name="robots" content="noindex, nofollow" /></head><body>404</body></html>',
      );
      await writeFile(
        path.join(distBrowserDir, 'sitemap.xml'),
        [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset>',
          '  <url><loc>https://meuterraco.com.br</loc></url>',
          '  <url><loc>https://meuterraco.com.br/broken</loc></url>',
          '</urlset>',
        ].join('\n'),
      );
      await writeFile(path.join(distBrowserDir, 'robots.txt'), 'User-agent: *\nAllow: /\n');
      await writeFile(path.join(distBrowserDir, 'llms.txt'), '# Terraço\n');
      await writeFile(path.join(distBrowserDir, '.well-known', 'ard.json'), '{}\n');
      await writeFile(path.join(distBrowserDir, '_headers'), '/*\n  X-Frame-Options: DENY\n');

      const result = await verifyPrerenderRoutes({
        serverRoutesPath,
        distBrowserDir,
        resolvers: new Map(),
      });

      assert.equal(result.verified.length, 1);
      assert.equal(result.verified[0].route, '/');
      assert.equal(result.failures.length, 1);
      assert.equal(result.failures[0].route, '/broken');
      assert.match(result.failures[0].reason, /404 <title>/i);
      assert.match(result.failures[0].reason, /noindex/i);
      assert.match(result.failures[0].reason, /<app-not-found-page>/i);
      assert.match(result.failures[0].reason, /<app-page-error-fallback>/i);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});

describe('validatePrerenderedHtml (full SEO metadata & JSON-LD audit)', () => {
  it('accepts valid home HTML with complete metadata and @graph', () => {
    assert.deepEqual(validatePrerenderedHtml(VALID_HTML, { route: '' }), []);
  });

  it('rejects titles outside 15-70 characters', () => {
    const tooShort = buildFullValidHtml({ title: 'Curto' });
    const tooLong = buildFullValidHtml({ title: 'A'.repeat(71) });

    assert.ok(
      validatePrerenderedHtml(tooShort, { route: '' }).some((r) => /<title> length/i.test(r)),
    );
    assert.ok(
      validatePrerenderedHtml(tooLong, { route: '' }).some((r) => /<title> length/i.test(r)),
    );
  });

  it('rejects missing or out-of-bounds meta description', () => {
    const missing = buildFullValidHtml({ description: null });
    const tooShort = buildFullValidHtml({ description: 'Descrição curta demais.' });
    const tooLong = buildFullValidHtml({ description: 'D'.repeat(261) });

    assert.ok(
      validatePrerenderedHtml(missing, { route: '' }).some((r) =>
        /missing <meta name="description">/i.test(r),
      ),
    );
    assert.ok(
      validatePrerenderedHtml(tooShort, { route: '' }).some((r) => /description.*length/i.test(r)),
    );
    assert.ok(
      validatePrerenderedHtml(tooLong, { route: '' }).some((r) => /description.*length/i.test(r)),
    );
  });

  it('rejects missing or mismatched canonical URL and missing social tags', () => {
    const wrongCanonical = buildFullValidHtml({ canonical: 'https://meuterraco.com.br/other' });
    const missingSocial = buildFullValidHtml({ ogImage: null, twitterCard: null });

    assert.ok(
      validatePrerenderedHtml(wrongCanonical, { route: '' }).some((r) =>
        /canonical URL mismatch/i.test(r),
      ),
    );

    const socialErrors = validatePrerenderedHtml(missingSocial, { route: '' });
    assert.ok(socialErrors.some((r) => /missing <meta property="og:image">/i.test(r)));
    assert.ok(socialErrors.some((r) => /missing <meta name="twitter:card">/i.test(r)));
    assert.ok(socialErrors.some((r) => /missing <meta name="twitter:image">/i.test(r)));
  });

  it('rejects invalid JSON-LD and empty ItemList on catalog and neighborhood pages', () => {
    const brokenJsonLd = buildFullValidHtml({ jsonLd: '{not-valid-json' });
    assert.ok(
      validatePrerenderedHtml(brokenJsonLd, { route: '' }).some((r) => /invalid JSON-LD/i.test(r)),
    );

    const emptyCatalog = buildFullValidHtml({
      canonical: 'https://meuterraco.com.br/lancamentos',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            mainEntity: { '@type': 'ItemList', numberOfItems: 0, itemListElement: [] },
          },
          { '@type': 'BreadcrumbList', itemListElement: [] },
        ],
      },
    });
    assert.ok(
      validatePrerenderedHtml(emptyCatalog, { route: 'lancamentos' }).some((r) =>
        /CollectionPage ItemList must be non-empty/i.test(r),
      ),
    );

    const emptyBairro = buildFullValidHtml({
      canonical: 'https://meuterraco.com.br/bairros/estoril',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'BreadcrumbList', itemListElement: [] },
          { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Q?' }] },
          { '@type': 'ItemList', numberOfItems: 0, itemListElement: [] },
        ],
      },
    });
    assert.ok(
      validatePrerenderedHtml(emptyBairro, {
        route: 'bairros/estoril',
        requireNonEmptyItemList: true,
      }).some((r) => /neighborhood ItemList must be non-empty/i.test(r)),
    );
    assert.deepEqual(
      validatePrerenderedHtml(emptyBairro, {
        route: 'bairros/estoril',
        requireNonEmptyItemList: false,
      }),
      [],
    );
  });
});

describe('validateNotFoundHtml', () => {
  it('requires a non-empty <title> and robots noindex directive on 404.html', () => {
    const valid404 =
      '<!doctype html><html><head><title>Página não encontrada | Terraço</title><meta name="robots" content="noindex, nofollow" /></head><body>404</body></html>';
    const indexable404 =
      '<!doctype html><html><head><title>Página não encontrada | Terraço</title><meta name="robots" content="index, follow" /></head><body>404</body></html>';

    assert.deepEqual(validateNotFoundHtml(valid404), []);
    assert.ok(validateNotFoundHtml(indexable404).some((r) => /must contain "noindex"/i.test(r)));
  });
});
