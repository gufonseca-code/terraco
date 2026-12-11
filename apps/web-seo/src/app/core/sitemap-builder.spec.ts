import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { buildSitemapXml, formatLastMod } from './sitemap-builder';

describe('sitemap-builder', () => {
  const siteUrl = 'https://meuterraco.com.br';

  it('emits distinct content-derived <lastmod> dates for all five BAIRROS_BH neighborhoods', () => {
    const xml = buildSitemapXml(siteUrl, LANCAMENTOS, BAIRROS_BH);
    const bairroDates = new Set<string>();

    for (const bairro of BAIRROS_BH) {
      const expected = formatLastMod(bairro.updatedAt);
      expect(expected).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      bairroDates.add(expected as string);
      expect(xml).toContain(
        `<loc>${siteUrl}/bairros/${bairro.slug}</loc>\n    <lastmod>${expected}</lastmod>`,
      );
    }

    expect(bairroDates.size).toBe(BAIRROS_BH.length);
  });

  it('omits <lastmod> on undated launch and bairro entries even when defaultLastMod is provided', () => {
    const lancamentos: Lancamento[] = [
      { ...LANCAMENTOS[0], slug: 'dated-launch', published: true, updatedAt: '2026-11-20' },
      { ...LANCAMENTOS[0], slug: 'undated-launch', published: true, updatedAt: undefined },
    ];
    const bairros: BairroGuide[] = [
      { ...BAIRROS_BH[0], slug: 'dated-bairro', published: true, updatedAt: '2026-10-02' },
      { ...BAIRROS_BH[0], slug: 'undated-bairro', published: true, updatedAt: null },
    ];

    const xml = buildSitemapXml(siteUrl, lancamentos, bairros, {
      defaultLastMod: '2026-12-05',
    });

    expect(xml).toContain(
      `<loc>${siteUrl}/lancamentos/dated-launch</loc>\n    <lastmod>2026-11-20</lastmod>`,
    );
    expect(xml).toContain(`<loc>${siteUrl}/lancamentos/undated-launch</loc>\n    <image:image>`);
    expect(xml).toContain(
      `<loc>${siteUrl}/bairros/dated-bairro</loc>\n    <lastmod>2026-10-02</lastmod>`,
    );
    expect(xml).toContain(`<loc>${siteUrl}/bairros/undated-bairro</loc>\n  </url>`);
  });

  it('derives hub <lastmod> from content and falls back to defaultLastMod only when content is undated', () => {
    const xml = buildSitemapXml(siteUrl, [], [], { defaultLastMod: '2026-12-01' });
    expect(xml).toContain(`<loc>${siteUrl}</loc>\n    <lastmod>2026-12-01</lastmod>`);
    expect(xml).toContain(`<loc>${siteUrl}/lancamentos</loc>\n    <lastmod>2026-12-01</lastmod>`);
    expect(xml).toContain(`<loc>${siteUrl}/bairros</loc>\n    <lastmod>2026-12-01</lastmod>`);
  });
});
