import { BAIRROS_BH } from './bairros.data';
import { LANCAMENTOS } from './lancamentos.data';
import { buildSitemapXml } from './sitemap-builder';
import { toAbsoluteUrl } from './url.utils';

describe('url.utils', () => {
  describe('toAbsoluteUrl', () => {
    it('returns undefined for empty or whitespace-only inputs', () => {
      expect(toAbsoluteUrl('https://meuterraco.com.br', '')).toBeUndefined();
      expect(toAbsoluteUrl('https://meuterraco.com.br', '   \t\n  ')).toBeUndefined();
    });

    it('preserves absolute http and https URLs and trims surrounding whitespace', () => {
      expect(toAbsoluteUrl('https://meuterraco.com.br', '  https://cdn.example.com/a.webp  ')).toBe(
        'https://cdn.example.com/a.webp',
      );
      expect(toAbsoluteUrl('https://meuterraco.com.br', 'HTTP://example.com/img.png')).toBe(
        'HTTP://example.com/img.png',
      );
    });

    it('normalizes relative paths with or without a leading slash', () => {
      expect(toAbsoluteUrl('https://meuterraco.com.br', '/assets/prime.webp')).toBe(
        'https://meuterraco.com.br/assets/prime.webp',
      );
      expect(toAbsoluteUrl('https://meuterraco.com.br', 'assets/prime.webp')).toBe(
        'https://meuterraco.com.br/assets/prime.webp',
      );
    });

    it('strips trailing slashes from baseUrl before joining', () => {
      expect(toAbsoluteUrl('https://meuterraco.com.br///', '/lancamentos')).toBe(
        'https://meuterraco.com.br/lancamentos',
      );
      expect(toAbsoluteUrl('https://meuterraco.com.br/', 'lancamentos')).toBe(
        'https://meuterraco.com.br/lancamentos',
      );
    });
  });

  describe('buildSitemapXml integration', () => {
    it('omits <image:image> when a launch image is blank and resolves relative images', () => {
      const blankImageLaunch = { ...LANCAMENTOS[0], slug: 'sem-imagem', imagem: '   ' };
      const relativeImageLaunch = {
        ...LANCAMENTOS[0],
        slug: 'com-imagem-relativa',
        imagem: 'assets/launch.webp',
      };

      const xml = buildSitemapXml(
        'https://meuterraco.com.br/',
        [blankImageLaunch, relativeImageLaunch],
        [BAIRROS_BH[0]],
        { defaultLastMod: '2026-01-15' },
      );

      expect(xml).toContain('<loc>https://meuterraco.com.br/lancamentos/sem-imagem</loc>');
      expect(xml).toContain('<image:loc>https://meuterraco.com.br/assets/launch.webp</image:loc>');
      const imageTagCount = (xml.match(/<image:image>/g) ?? []).length;
      expect(imageTagCount).toBe(1);
    });
  });
});
