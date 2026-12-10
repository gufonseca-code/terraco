import { describe, expect, it } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { buildSitemapXml, formatLastMod } from './sitemap-builder';

describe('sitemap-builder', () => {
  const siteUrl = 'https://meuterraco.com.br';

  describe('formatLastMod', () => {
    it('formats ISO timestamps and YYYY-MM-DD strings', () => {
      expect(formatLastMod('2026-12-04T15:30:00.000Z')).toBe('2026-12-04');
      expect(formatLastMod('2026-05-09')).toBe('2026-05-09');
      expect(formatLastMod('  2026-05-09  ')).toBe('2026-05-09');
    });

    it('returns undefined for missing, blank, or invalid dates', () => {
      expect(formatLastMod(undefined)).toBeUndefined();
      expect(formatLastMod(null)).toBeUndefined();
      expect(formatLastMod('')).toBeUndefined();
      expect(formatLastMod('   ')).toBeUndefined();
      expect(formatLastMod('not-a-date')).toBeUndefined();
      expect(formatLastMod('2026-02-30')).toBeUndefined();
    });
  });

  describe('buildSitemapXml', () => {
    it('omits <lastmod> on static routes and items without updatedAt when defaultLastMod is not passed', () => {
      const undatedLaunches = LANCAMENTOS.map((item) => ({ ...item, updatedAt: undefined }));
      const xml = buildSitemapXml(siteUrl, undatedLaunches, BAIRROS_BH);

      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      );
      expect(xml).not.toContain('<lastmod>');
      expect(xml).toContain('<loc>https://meuterraco.com.br</loc>');
      expect(xml).toContain('<loc>https://meuterraco.com.br/lancamentos/prime-view</loc>');
      expect(xml).toContain('<loc>https://meuterraco.com.br/bairros/estoril</loc>');
      expect(xml).toContain(
        '<image:loc>https://meuterraco.com.br/images/lancamentos/prime-view/cover.webp</image:loc>',
      );
    });

    it('emits <lastmod> only for entries with a valid updatedAt and omits it for static and undated entries', () => {
      const baseLaunch = LANCAMENTOS[0];
      const baseBairro = BAIRROS_BH[0];
      if (!baseLaunch || !baseBairro) {
        throw new Error('Expected LANCAMENTOS[0] and BAIRROS_BH[0] fixtures');
      }
      const lancamentos: Lancamento[] = [
        {
          ...baseLaunch,
          slug: 'com-data',
          published: true,
          updatedAt: '2026-11-20T18:45:00.000Z',
        },
        {
          ...baseLaunch,
          slug: 'sem-data',
          published: true,
          updatedAt: undefined,
        },
        {
          ...baseLaunch,
          slug: 'data-invalida',
          published: true,
          updatedAt: 'not-a-date',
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
          slug: 'estoril',
          published: true,
          updatedAt: null,
        },
      ];

      const xml = buildSitemapXml(siteUrl, lancamentos, bairros);

      expect(xml).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/com-data</loc>\n    <lastmod>2026-11-20</lastmod>',
      );
      expect(xml).toContain(
        '<loc>https://meuterraco.com.br/bairros/savassi</loc>\n    <lastmod>2026-10-02</lastmod>',
      );
      expect(xml).toContain('<loc>https://meuterraco.com.br</loc>\n  </url>');
      expect(xml).toContain('<loc>https://meuterraco.com.br/lancamentos</loc>\n  </url>');
      expect(xml).toContain('<loc>https://meuterraco.com.br/bairros/estoril</loc>\n  </url>');
      expect(xml).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/sem-data</loc>\n    <image:image>',
      );
      expect(xml).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/data-invalida</loc>\n    <image:image>',
      );

      const lastmods = Array.from(xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map((m) => m[1]);
      expect(lastmods).toEqual(['2026-11-20', '2026-10-02']);
    });

    it('uses defaultLastMod only when a caller explicitly passes a valid date', () => {
      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const lancamentos: Lancamento[] = [
        {
          ...baseLaunch,
          slug: 'com-data',
          published: true,
          updatedAt: '2026-11-20T18:45:00.000Z',
        },
        {
          ...baseLaunch,
          slug: 'sem-data',
          published: true,
          updatedAt: undefined,
        },
      ];

      const xmlWithValidDefault = buildSitemapXml(siteUrl, lancamentos, [], {
        defaultLastMod: '2026-12-05',
      });
      expect(xmlWithValidDefault).toContain(
        '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-12-05</lastmod>',
      );
      expect(xmlWithValidDefault).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/com-data</loc>\n    <lastmod>2026-11-20</lastmod>',
      );
      expect(xmlWithValidDefault).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/sem-data</loc>\n    <lastmod>2026-12-05</lastmod>',
      );

      const xmlWithInvalidDefault = buildSitemapXml(siteUrl, lancamentos, [], {
        defaultLastMod: 'invalid-date',
      });
      expect(xmlWithInvalidDefault).toContain('<loc>https://meuterraco.com.br</loc>\n  </url>');
      expect(xmlWithInvalidDefault).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/com-data</loc>\n    <lastmod>2026-11-20</lastmod>',
      );
      expect(xmlWithInvalidDefault).toContain(
        '<loc>https://meuterraco.com.br/lancamentos/sem-data</loc>\n    <image:image>',
      );
    });

    it('excludes unpublished launches and neighborhoods', () => {
      const baseLaunch = LANCAMENTOS[0];
      const baseBairro = BAIRROS_BH[0];
      if (!baseLaunch || !baseBairro) {
        throw new Error('Expected LANCAMENTOS[0] and BAIRROS_BH[0] fixtures');
      }
      const lancamentos: Lancamento[] = [
        { ...baseLaunch, slug: 'publicado', published: true },
        { ...baseLaunch, slug: 'rascunho', published: false },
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
  });
});
