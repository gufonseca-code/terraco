import { expect, test } from '@playwright/test';
import { BAIRROS_BH, type BairroGuide } from '../apps/web-seo/src/app/core/bairros.data';
import { LANCAMENTOS, type Lancamento } from '../apps/web-seo/src/app/core/lancamentos.data';
import { LEGAL_REVISIONS } from '../apps/web-seo/src/app/core/legal.data';
import { buildSitemapXml, formatLastMod } from '../apps/web-seo/src/app/core/sitemap-builder';

test.describe('Sitemap generation', () => {
  const siteUrl = 'https://meuterraco.com.br';
  const publishedLaunches = LANCAMENTOS.filter((item) => item.published !== false);
  const publishedBairros = BAIRROS_BH.filter((item) => item.published !== false);
  const expectedLocs = [
    siteUrl,
    `${siteUrl}/lancamentos`,
    ...publishedLaunches.map((item) => `${siteUrl}/lancamentos/${item.slug}`),
    `${siteUrl}/bairros`,
    ...publishedBairros.map((item) => `${siteUrl}/bairros/${item.slug}`),
    `${siteUrl}/privacidade`,
    `${siteUrl}/termos`,
  ];
  const expectedImageLocs = publishedLaunches.map((item) => `${siteUrl}${item.imagem}`);
  const expectedLaunchPaths = publishedLaunches.map((item) => `/lancamentos/${item.slug}`);

  test('formats valid updatedAt values as YYYY-MM-DD and omits invalid or empty values', () => {
    expect(formatLastMod('2026-12-04T15:30:00.000Z')).toBe('2026-12-04');
    expect(formatLastMod('2026-05-09')).toBe('2026-05-09');
    expect(formatLastMod(undefined)).toBeUndefined();
    expect(formatLastMod(null)).toBeUndefined();
    expect(formatLastMod('   ')).toBeUndefined();
    expect(formatLastMod('not-a-date')).toBeUndefined();
  });

  test('builds XML with all 14 default URLs, <lastmod> on all URLs, and <image:image> on launch pages', () => {
    const xml = buildSitemapXml(siteUrl, LANCAMENTOS, BAIRROS_BH, {
      defaultLastMod: '2026-12-05',
    });

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    );

    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((match) => match[1]);
    expect(locs).toEqual(expectedLocs);
    expect(locs).toHaveLength(expectedLocs.length);

    const lastmods = Array.from(xml.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)).map(
      (match) => match[1],
    );
    expect(lastmods).toHaveLength(expectedLocs.length);
    expect(xml).toContain(
      `<loc>${siteUrl}/privacidade</loc>\n    <lastmod>${LEGAL_REVISIONS.privacidade.lastMod}</lastmod>`,
    );
    expect(xml).toContain(
      `<loc>${siteUrl}/termos</loc>\n    <lastmod>${LEGAL_REVISIONS.termos.lastMod}</lastmod>`,
    );
    const latestLaunchLastMod =
      publishedLaunches
        .map((item) => formatLastMod(item.updatedAt))
        .filter((d): d is string => Boolean(d))
        .sort()
        .at(-1) ?? '2026-12-05';
    const latestBairroLastMod =
      publishedBairros
        .map((item) => formatLastMod(item.updatedAt))
        .filter((d): d is string => Boolean(d))
        .sort()
        .at(-1) ?? '2026-12-05';
    const expectedNonLegalLastmods = [
      latestLaunchLastMod > latestBairroLastMod ? latestLaunchLastMod : latestBairroLastMod,
      latestLaunchLastMod,
      ...publishedLaunches.map((item) => formatLastMod(item.updatedAt) ?? '2026-12-05'),
      latestBairroLastMod,
      ...publishedBairros.map((item) => formatLastMod(item.updatedAt) ?? '2026-12-05'),
    ];
    const nonLegalLastmods = lastmods.slice(0, -2);
    expect(nonLegalLastmods).toEqual(expectedNonLegalLastmods);

    const imageLocs = Array.from(xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)).map(
      (match) => match[1],
    );
    expect(imageLocs).toEqual(expectedImageLocs);

    expect(xml).not.toContain('<changefreq>');
    expect(xml).not.toContain('<priority>');
  });

  test('uses item updatedAt when present and falls back to defaultLastMod when absent', () => {
    const baseLancamento = LANCAMENTOS[0];
    const baseBairro = BAIRROS_BH[0];
    if (!baseLancamento || !baseBairro) {
      throw new Error('Expected seed launch and bairro fixtures.');
    }
    const lancamentos: Lancamento[] = [
      {
        ...baseLancamento,
        slug: 'com-data',
        published: true,
        updatedAt: '2026-11-20T18:45:00.000Z',
      },
      {
        ...baseLancamento,
        slug: 'sem-data',
        published: true,
        updatedAt: undefined,
      },
    ];
    const bairros: BairroGuide[] = [
      {
        ...baseBairro,
        slug: 'savassi',
        published: true,
        updatedAt: '2026-10-02T09:00:00.000Z',
      },
      {
        ...baseBairro,
        slug: 'lourdes',
        published: true,
        updatedAt: null,
      },
    ];

    const xml = buildSitemapXml(siteUrl, lancamentos, bairros, {
      defaultLastMod: '2026-12-05',
    });

    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos/com-data</loc>\n    <lastmod>2026-11-20</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos/sem-data</loc>\n    <lastmod>2026-12-05</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros/savassi</loc>\n    <lastmod>2026-10-02</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros/lourdes</loc>\n    <lastmod>2026-12-05</lastmod>',
    );
  });

  test('omits <lastmod> on entries without updatedAt when defaultLastMod is not provided', () => {
    const baseLancamento = LANCAMENTOS[0];
    const baseBairro = BAIRROS_BH[0];
    if (!baseLancamento || !baseBairro) {
      throw new Error('Expected seed launch and bairro fixtures.');
    }
    const lancamentos: Lancamento[] = [
      {
        ...baseLancamento,
        slug: 'com-data',
        published: true,
        updatedAt: '2026-11-20T18:45:00.000Z',
      },
      {
        ...baseLancamento,
        slug: 'sem-data',
        published: true,
        updatedAt: undefined,
      },
    ];
    const bairros: BairroGuide[] = [
      {
        ...baseBairro,
        slug: 'estoril',
        published: true,
        updatedAt: undefined,
      },
    ];

    const xml = buildSitemapXml(siteUrl, lancamentos, bairros);

    expect(xml).toContain(
      '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-11-20</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos</loc>\n    <lastmod>2026-11-20</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos/com-data</loc>\n    <lastmod>2026-11-20</lastmod>',
    );
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros</loc>\n  </url>');
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros/estoril</loc>\n  </url>');
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos/sem-data</loc>\n    <image:image>',
    );
    expect(xml).toContain(
      `<loc>https://meuterraco.com.br/privacidade</loc>\n    <lastmod>${LEGAL_REVISIONS.privacidade.lastMod}</lastmod>`,
    );
    expect(xml).toContain(
      `<loc>https://meuterraco.com.br/termos</loc>\n    <lastmod>${LEGAL_REVISIONS.termos.lastMod}</lastmod>`,
    );
    const lastmods = Array.from(xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map(
      (match) => match[1],
    );
    expect(lastmods).toEqual([
      '2026-11-20',
      '2026-11-20',
      '2026-11-20',
      LEGAL_REVISIONS.privacidade.lastMod,
      LEGAL_REVISIONS.termos.lastMod,
    ]);
  });

  test('excludes unpublished launches and neighborhoods', () => {
    const baseLancamento = LANCAMENTOS[0];
    const baseBairro = BAIRROS_BH[0];
    if (!baseLancamento || !baseBairro) {
      throw new Error('Expected seed launch and bairro fixtures.');
    }
    const lancamentos: Lancamento[] = [
      { ...baseLancamento, slug: 'publicado', published: true },
      { ...baseLancamento, slug: 'rascunho', published: false },
    ];
    const bairros: BairroGuide[] = [
      { ...baseBairro, slug: 'bairro-publicado', published: true },
      { ...baseBairro, slug: 'bairro-oculto', published: false },
    ];

    const xml = buildSitemapXml(siteUrl, lancamentos, bairros);

    expect(xml).toContain('https://meuterraco.com.br/lancamentos/publicado');
    expect(xml).not.toContain('https://meuterraco.com.br/lancamentos/rascunho');
    expect(xml).toContain('https://meuterraco.com.br/bairros/bairro-publicado');
    expect(xml).not.toContain('https://meuterraco.com.br/bairros/bairro-oculto');
  });

  test('serves dynamic /sitemap.xml with 14 URLs, <lastmod>, <image:image>, and cache headers from SSR server', async ({
    request,
  }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/xml');
    expect(res.headers()['cache-control']).toBe(
      'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
    );

    const xml = await res.text();
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    );

    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((match) => match[1]);
    expect(locs).toEqual(expectedLocs);
    expect(locs).toHaveLength(expectedLocs.length);

    const urlBlocks = Array.from(xml.matchAll(/<url>([\s\S]*?)<\/url>/g))
      .map((match) => match[1])
      .filter((block): block is string => block !== undefined);
    expect(urlBlocks).toHaveLength(expectedLocs.length);

    const staticLocs = [
      'https://meuterraco.com.br',
      'https://meuterraco.com.br/lancamentos',
      'https://meuterraco.com.br/bairros',
      'https://meuterraco.com.br/privacidade',
      'https://meuterraco.com.br/termos',
    ];

    for (const loc of staticLocs) {
      const block = urlBlocks.find((entry) => entry.includes(`<loc>${loc}</loc>`));
      expect(block).toBeDefined();
      expect(block).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    }

    expect(xml).toContain(
      `<loc>${siteUrl}/privacidade</loc>\n    <lastmod>${LEGAL_REVISIONS.privacidade.lastMod}</lastmod>`,
    );
    expect(xml).toContain(
      `<loc>${siteUrl}/termos</loc>\n    <lastmod>${LEGAL_REVISIONS.termos.lastMod}</lastmod>`,
    );

    const lastmods = Array.from(xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map(
      (match) => match[1],
    );
    for (const date of lastmods) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    if (process.env.FIRESTORE_EMULATOR_HOST) {
      for (const launchPath of expectedLaunchPaths) {
        const block = urlBlocks.find((entry) =>
          entry.includes(`<loc>${siteUrl}${launchPath}</loc>`),
        );
        expect(block).toBeDefined();
        expect(block).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
      }
    }

    const imageLocs = Array.from(xml.matchAll(/<image:loc>(https:\/\/[^<]+)<\/image:loc>/g)).map(
      (match) => match[1],
    );
    expect(imageLocs).toEqual(expectedImageLocs);
    expect(xml).not.toContain('<changefreq>');
    expect(xml).not.toContain('<priority>');
  });
});
