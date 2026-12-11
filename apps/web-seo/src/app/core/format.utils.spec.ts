import {
  formatPriceOrConsult,
  normalizeNeighborhoodKey,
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

  describe('normalizeNeighborhoodKey', () => {
    it('normalizes hyphenated slugs, underscores, diacritics, and extra whitespace identically', () => {
      expect(normalizeNeighborhoodKey('santa-efigenia')).toBe('santa efigenia');
      expect(normalizeNeighborhoodKey('Santa Efigênia')).toBe('santa efigenia');
      expect(normalizeNeighborhoodKey('  Santa_Efigênia-- ')).toBe('santa efigenia');
      expect(normalizeNeighborhoodKey('Estoril / Buritis')).toBe('estoril / buritis');
      expect(normalizeNeighborhoodKey('   ')).toBe('');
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
});
