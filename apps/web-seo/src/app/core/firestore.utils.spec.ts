import {
  filterAndSortPublished,
  isFirestorePermissionDenied,
  mergeCatalogBySlug,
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

  describe('isFirestorePermissionDenied', () => {
    it('returns true for permission-denied Firestore error codes', () => {
      expect(isFirestorePermissionDenied({ code: 'permission-denied' })).toBe(true);
      expect(isFirestorePermissionDenied({ code: 'firestore/permission-denied' })).toBe(true);
      expect(
        isFirestorePermissionDenied(
          Object.assign(new Error('denied'), { code: 'permission-denied' }),
        ),
      ).toBe(true);
    });

    it('returns false for other errors or non-objects', () => {
      expect(isFirestorePermissionDenied({ code: 'unavailable' })).toBe(false);
      expect(isFirestorePermissionDenied(new Error('timeout'))).toBe(false);
      expect(isFirestorePermissionDenied(null)).toBe(false);
      expect(isFirestorePermissionDenied(undefined)).toBe(false);
      expect(isFirestorePermissionDenied('permission-denied')).toBe(false);
    });
  });

  describe('filterAndSortPublished', () => {
    it('excludes items with published === false and sorts by order ascending (default 999)', () => {
      const result = filterAndSortPublished([
        { slug: 'no-order', published: true },
        { slug: 'second', published: true, order: 20 },
        { slug: 'hidden', published: false, order: 1 },
        { slug: 'first', order: 5 },
      ]);
      expect(result.map((item) => item.slug)).toEqual(['first', 'second', 'no-order']);
    });
  });

  describe('mergeCatalogBySlug', () => {
    it('merges remote items over static initialData by slug and sorts by order', () => {
      const staticItems = [
        { slug: 'a', label: 'Static A', order: 2, published: true },
        { slug: 'b', label: 'Static B', order: 1, published: true },
        { slug: 'draft', label: 'Static Draft', order: 0, published: false },
      ];
      const remoteItems = [
        { slug: 'a', label: 'Remote A', order: 0, published: true },
        { slug: 'c', label: 'Remote C', order: 5, published: true },
      ];

      const merged = mergeCatalogBySlug(staticItems, remoteItems);
      expect(merged).toEqual([
        { slug: 'a', label: 'Remote A', order: 0, published: true },
        { slug: 'b', label: 'Static B', order: 1, published: true },
        { slug: 'c', label: 'Remote C', order: 5, published: true },
      ]);
    });

    it('falls back to initialData when both published static and remote lists are empty', () => {
      const staticItems = [{ slug: 'draft', published: false }];
      expect(mergeCatalogBySlug(staticItems, [])).toEqual(staticItems);
    });
  });
});
