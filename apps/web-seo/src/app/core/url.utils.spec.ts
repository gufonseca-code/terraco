import { describe, expect, it } from 'vitest';
import { SITE_URL } from './site.config';
import { buildCanonicalUrl, toAbsoluteUrl } from './url.utils';

describe('url.utils', () => {
  describe('toAbsoluteUrl', () => {
    it('resolves relative paths with or without leading slash against SITE_URL by default', () => {
      expect(toAbsoluteUrl('/images/hero.jpg')).toBe(`${SITE_URL}/images/hero.jpg`);
      expect(toAbsoluteUrl('images/hero.jpg')).toBe(`${SITE_URL}/images/hero.jpg`);
      expect(toAbsoluteUrl('  /images/hero.jpg  ')).toBe(`${SITE_URL}/images/hero.jpg`);
    });

    it('preserves absolute http and https URLs without duplicating baseUrl', () => {
      expect(toAbsoluteUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
      expect(toAbsoluteUrl('http://cdn.example.com/a.jpg')).toBe('http://cdn.example.com/a.jpg');
      expect(toAbsoluteUrl('  HTTPS://cdn.example.com/a.jpg  ')).toBe(
        'HTTPS://cdn.example.com/a.jpg',
      );
    });

    it('returns an empty string for blank inputs', () => {
      expect(toAbsoluteUrl('')).toBe('');
      expect(toAbsoluteUrl('   ')).toBe('');
    });

    it('supports custom baseUrl and strips trailing slashes', () => {
      expect(toAbsoluteUrl('/images/test.webp', 'https://staging.example.com/')).toBe(
        'https://staging.example.com/images/test.webp',
      );
      expect(toAbsoluteUrl('images/test.webp', 'https://staging.example.com///')).toBe(
        'https://staging.example.com/images/test.webp',
      );
    });
  });

  describe('buildCanonicalUrl', () => {
    it('returns SITE_URL without trailing slash for root or blank paths', () => {
      expect(buildCanonicalUrl('/')).toBe(SITE_URL);
      expect(buildCanonicalUrl('')).toBe(SITE_URL);
      expect(buildCanonicalUrl('   ')).toBe(SITE_URL);
    });

    it('normalizes relative route paths with or without leading slash', () => {
      expect(buildCanonicalUrl('/lancamentos')).toBe(`${SITE_URL}/lancamentos`);
      expect(buildCanonicalUrl('bairros/estoril')).toBe(`${SITE_URL}/bairros/estoril`);
      expect(buildCanonicalUrl('  /bairros/prado  ')).toBe(`${SITE_URL}/bairros/prado`);
    });

    it('supports custom baseUrl and strips trailing slashes', () => {
      expect(buildCanonicalUrl('/', 'https://staging.example.com/')).toBe(
        'https://staging.example.com',
      );
      expect(buildCanonicalUrl('/termos', 'https://staging.example.com/')).toBe(
        'https://staging.example.com/termos',
      );
    });
  });
});
