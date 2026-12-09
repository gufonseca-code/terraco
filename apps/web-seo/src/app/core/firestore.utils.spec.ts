import {
  MAX_SLUG_LENGTH,
  SAFE_SLUG_PATTERN,
  isFiniteNumber,
  isNonEmptyString,
  isPublishedDocument,
  isRecord,
  isValidSlug,
  normalizeSlug,
  pickNonEmptyString,
  pickValidArray,
  serializeTimestamp,
  withTimeout,
} from './firestore.utils';

describe('firestore.utils', () => {
  describe('isValidSlug', () => {
    it('accepts valid lowercase kebab-case slugs', () => {
      expect(SAFE_SLUG_PATTERN.test('prime-view')).toBe(true);
      expect(isValidSlug('prime-view')).toBe(true);
      expect(isValidSlug('brumadinho-165')).toBe(true);
      expect(isValidSlug('estoril')).toBe(true);
      expect(isValidSlug('a')).toBe(true);
      expect(isValidSlug('a'.repeat(MAX_SLUG_LENGTH))).toBe(true);
    });

    it('rejects empty strings, overly long strings, slashes, encoded slashes, dots, spaces, and uppercase', () => {
      const invalidSlugs = [
        '',
        'a'.repeat(MAX_SLUG_LENGTH + 1),
        'prime-view/internal/canary-doc',
        'prime-view%2Finternal%2Fcanary-doc',
        'prime-view%2finternal%2fcanary-doc',
        '.',
        '..',
        '../leads/secret',
        'prime.view',
        ' prime-view',
        'prime-view ',
        'prime view',
        'Prime-View',
        'PRIME-VIEW',
        'prime_view',
      ];

      for (const slug of invalidSlugs) {
        expect(isValidSlug(slug), `expected "${slug}" to be rejected`).toBe(false);
      }
    });
  });

  describe('normalizeSlug', () => {
    it('lowercases and validates slugs consistently', () => {
      expect(normalizeSlug('prime-view')).toBe('prime-view');
      expect(normalizeSlug('Prime-View')).toBe('prime-view');
      expect(normalizeSlug('ESTORIL')).toBe('estoril');
    });

    it('returns null for non-strings and malformed slugs', () => {
      expect(normalizeSlug(null)).toBeNull();
      expect(normalizeSlug(undefined)).toBeNull();
      expect(normalizeSlug(123)).toBeNull();
      expect(normalizeSlug('')).toBeNull();
      expect(normalizeSlug(' estoril')).toBeNull();
      expect(normalizeSlug('estoril ')).toBeNull();
      expect(normalizeSlug('../secret')).toBeNull();
      expect(normalizeSlug('prime_view')).toBeNull();
    });
  });

  describe('isRecord', () => {
    it('returns true only for non-null plain object records', () => {
      expect(isRecord({})).toBe(true);
      expect(isRecord({ a: 1 })).toBe(true);
      expect(isRecord(null)).toBe(false);
      expect(isRecord(undefined)).toBe(false);
      expect(isRecord([])).toBe(false);
      expect(isRecord('text')).toBe(false);
      expect(isRecord(42)).toBe(false);
    });
  });

  describe('isNonEmptyString & isFiniteNumber', () => {
    it('validates non-empty strings and finite numbers', () => {
      expect(isNonEmptyString('hello')).toBe(true);
      expect(isNonEmptyString('   ')).toBe(false);
      expect(isNonEmptyString(123)).toBe(false);
      expect(isFiniteNumber(0)).toBe(true);
      expect(isFiniteNumber(42.5)).toBe(true);
      expect(isFiniteNumber(Number.NaN)).toBe(false);
      expect(isFiniteNumber(Number.POSITIVE_INFINITY)).toBe(false);
      expect(isFiniteNumber('42')).toBe(false);
    });
  });

  describe('isPublishedDocument', () => {
    it('returns true only when published is strictly true', () => {
      expect(isPublishedDocument({ published: true })).toBe(true);
      expect(isPublishedDocument({ published: false })).toBe(false);
      expect(isPublishedDocument({})).toBe(false);
      expect(isPublishedDocument({ published: 'true' })).toBe(false);
      expect(isPublishedDocument({ published: 1 })).toBe(false);
      expect(isPublishedDocument(null)).toBe(false);
      expect(isPublishedDocument(undefined)).toBe(false);
      expect(isPublishedDocument([])).toBe(false);
    });
  });

  describe('pickNonEmptyString', () => {
    it('returns remote string when non-empty after trim', () => {
      expect(pickNonEmptyString('Estoril', 'Fallback')).toBe('Estoril');
    });

    it('returns fallback or empty string when remote is blank or not a string', () => {
      expect(pickNonEmptyString('   ', 'Fallback')).toBe('Fallback');
      expect(pickNonEmptyString(null, 'Fallback')).toBe('Fallback');
      expect(pickNonEmptyString(undefined)).toBe('');
    });
  });

  describe('pickValidArray', () => {
    it('filters remote array items using the provided type guard', () => {
      expect(pickValidArray(['a', '', null, 42, 'b'], isNonEmptyString, ['fallback'])).toEqual([
        'a',
        'b',
      ]);
    });

    it('returns fallback or empty array when no valid items remain or input is not an array', () => {
      expect(pickValidArray(['', null, 123], isNonEmptyString, ['fallback'])).toEqual(['fallback']);
      expect(pickValidArray([], isNonEmptyString, ['fallback'])).toEqual(['fallback']);
      expect(pickValidArray(null, isNonEmptyString, ['fallback'])).toEqual(['fallback']);
      expect(pickValidArray(undefined, isNonEmptyString)).toEqual([]);
    });
  });

  describe('serializeTimestamp', () => {
    it('preserves null, undefined, and ISO strings', () => {
      expect(serializeTimestamp(null)).toBeNull();
      expect(serializeTimestamp(undefined)).toBeUndefined();
      expect(serializeTimestamp('2026-12-01T00:00:00.000Z')).toBe('2026-12-01T00:00:00.000Z');
    });

    it('converts Firestore-like Timestamp objects with toDate() to ISO string', () => {
      const date = new Date('2026-12-01T12:00:00.000Z');
      expect(serializeTimestamp({ toDate: () => date })).toBe('2026-12-01T12:00:00.000Z');
    });

    it('returns undefined for unsupported values', () => {
      expect(serializeTimestamp(12345)).toBeUndefined();
    });
  });

  describe('withTimeout', () => {
    it('resolves when promise settles before timeout', async () => {
      await expect(withTimeout(Promise.resolve('ok'), 100)).resolves.toBe('ok');
    });

    it('rejects when promise exceeds timeout', async () => {
      const never = new Promise<string>(() => undefined);
      await expect(withTimeout(never, 5)).rejects.toThrow('Firestore read timed out after 5ms');
    });
  });
});
