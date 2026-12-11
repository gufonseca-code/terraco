import {
  pickNonEmptyArray,
  pickNonEmptyString,
  serializeTimestamp,
  withTimeout,
} from './firestore.utils';

describe('firestore.utils', () => {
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

  describe('pickNonEmptyArray', () => {
    it('returns remote array when non-empty', () => {
      expect(pickNonEmptyArray(['a', 'b'], ['fallback'])).toEqual(['a', 'b']);
    });

    it('returns fallback or empty array when remote is empty or not an array', () => {
      expect(pickNonEmptyArray([], ['fallback'])).toEqual(['fallback']);
      expect(pickNonEmptyArray(null, ['fallback'])).toEqual(['fallback']);
      expect(pickNonEmptyArray(undefined)).toEqual([]);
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
