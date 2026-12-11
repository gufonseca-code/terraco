import {
  formatImageDimensions,
  formatImageDownloadLabel,
  formatPriceOrConsult,
  getImageFormatLabel,
  isSameOriginUrl,
  normalizeSearchText,
} from './format.utils';

describe('format.utils', () => {
  describe('normalizeSearchText', () => {
    it('removes diacritics, lowercases, and trims whitespace', () => {
      expect(normalizeSearchText('  Santa Efigênia  ')).toBe('santa efigenia');
      expect(normalizeSearchText('Lançamento São Paulo')).toBe('lancamento sao paulo');
    });

    it('returns empty string for whitespace-only input', () => {
      expect(normalizeSearchText('   ')).toBe('');
    });
  });

  describe('formatPriceOrConsult', () => {
    it('formats positive finite numbers as BRL currency without decimals', () => {
      const formatted = formatPriceOrConsult(450000);
      expect(formatted).toContain('R$');
      expect(formatted).toContain('450.000');
    });

    it('returns fallback for undefined, zero, negative, or non-finite values', () => {
      expect(formatPriceOrConsult(undefined)).toBe('Sob consulta');
      expect(formatPriceOrConsult(0)).toBe('Sob consulta');
      expect(formatPriceOrConsult(-100)).toBe('Sob consulta');
      expect(formatPriceOrConsult(Number.NaN)).toBe('Sob consulta');
      expect(formatPriceOrConsult(undefined, 'A definir')).toBe('A definir');
    });
  });

  describe('image download label helpers', () => {
    it('detects common image extensions and ignores query strings', () => {
      expect(getImageFormatLabel('/images/planta.webp?v=2')).toBe('WebP');
      expect(getImageFormatLabel('/images/planta.jpg')).toBe('JPG');
      expect(getImageFormatLabel('/images/planta.png#view')).toBe('PNG');
      expect(getImageFormatLabel('/images/planta')).toBeNull();
    });

    it('formats valid positive integer dimensions', () => {
      expect(formatImageDimensions(1600, 1200)).toBe('1600×1200 px');
      expect(formatImageDimensions(0, 1200)).toBeNull();
      expect(formatImageDimensions(undefined, 1200)).toBeNull();
    });

    it('composes base label with format and optional dimensions', () => {
      expect(formatImageDownloadLabel('Baixar imagem', '/images/a.webp', 1600, 1200)).toBe(
        'Baixar imagem (WebP · 1600×1200 px)',
      );
      expect(formatImageDownloadLabel('Baixar imagem', '/images/a.webp')).toBe(
        'Baixar imagem (WebP)',
      );
      expect(formatImageDownloadLabel('Baixar imagem', '/images/a')).toBe('Baixar imagem');
    });

    it('checks whether URLs are same-origin', () => {
      expect(isSameOriginUrl('/images/a.webp', 'https://terracoconsultoria.com.br')).toBe(true);
      expect(
        isSameOriginUrl(
          'https://terracoconsultoria.com.br/images/a.webp',
          'https://terracoconsultoria.com.br',
        ),
      ).toBe(true);
      expect(
        isSameOriginUrl('https://cdn.example.com/a.webp', 'https://terracoconsultoria.com.br'),
      ).toBe(false);
    });
  });
});
