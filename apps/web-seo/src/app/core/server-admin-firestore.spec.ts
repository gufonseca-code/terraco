import { type Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRESTORE_LIST_LIMIT } from './firestore.utils';
import { createServerCollectionReader } from './server-admin-firestore';

interface TestDoc {
  slug: string;
  title: string;
  published?: boolean;
  order?: number;
}

function normalizeTestDoc(slug: string, raw: Record<string, unknown>): TestDoc {
  return {
    slug: typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug,
    title: typeof raw['title'] === 'string' ? raw['title'] : '',
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
  };
}

describe('createServerCollectionReader', () => {
  let docGetMock: ReturnType<typeof vi.fn>;
  let docMock: ReturnType<typeof vi.fn>;
  let queryGetMock: ReturnType<typeof vi.fn>;
  let orderedLimitMock: ReturnType<typeof vi.fn>;
  let orderByMock: ReturnType<typeof vi.fn>;
  let fallbackGetMock: ReturnType<typeof vi.fn>;
  let fallbackLimitMock: ReturnType<typeof vi.fn>;
  let whereMock: ReturnType<typeof vi.fn>;
  let collectionGetMock: ReturnType<typeof vi.fn>;
  let collectionMock: ReturnType<typeof vi.fn>;
  let getDbMock: ReturnType<typeof vi.fn<() => Firestore>>;

  beforeEach(() => {
    docGetMock = vi.fn();
    docMock = vi.fn(() => ({ get: docGetMock }));
    queryGetMock = vi.fn();
    orderedLimitMock = vi.fn(() => ({ get: queryGetMock }));
    orderByMock = vi.fn(() => ({ limit: orderedLimitMock }));
    fallbackGetMock = vi.fn();
    fallbackLimitMock = vi.fn(() => ({ get: fallbackGetMock }));
    whereMock = vi.fn(() => ({ orderBy: orderByMock, limit: fallbackLimitMock }));
    collectionGetMock = vi.fn();
    collectionMock = vi.fn(() => ({
      doc: docMock,
      where: whereMock,
      get: collectionGetMock,
    }));
    getDbMock = vi.fn(() => ({ collection: collectionMock }) as unknown as Firestore);
  });

  it('falls back to a bounded published-only query when fallbackToCollectionScan is enabled and index is missing', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index building'));
    fallbackGetMock.mockResolvedValueOnce({
      docs: [
        { id: 'second', data: () => ({ title: 'Second', published: true, order: 2 }) },
        { id: 'draft', data: () => ({ title: 'Draft', published: false, order: 0 }) },
        { id: 'missing-published', data: () => ({ title: 'Missing Published', order: 0 }) },
        { id: 'first', data: () => ({ title: 'First', published: true, order: 1 }) },
      ],
    });

    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      fallbackToCollectionScan: true,
      getDb: getDbMock,
    });

    const items = await reader.loadList();

    expect(orderedLimitMock).toHaveBeenCalledWith(FIRESTORE_LIST_LIMIT);
    expect(fallbackLimitMock).toHaveBeenCalledWith(FIRESTORE_LIST_LIMIT);
    expect(whereMock).toHaveBeenNthCalledWith(1, 'published', '==', true);
    expect(whereMock).toHaveBeenNthCalledWith(2, 'published', '==', true);
    expect(fallbackGetMock).toHaveBeenCalledTimes(1);
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items.map((item) => item.slug)).toEqual(['first', 'second']);
  });

  it('triggers bounded fallback on Admin SDK gRPC code 9 errors and respects custom maxListItems', async () => {
    queryGetMock.mockRejectedValueOnce(Object.assign(new Error('index required'), { code: 9 }));
    fallbackGetMock.mockResolvedValueOnce({
      docs: [{ id: 'first', data: () => ({ title: 'First', published: true, order: 1 }) }],
    });

    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      fallbackToCollectionScan: true,
      maxListItems: 25,
      getDb: getDbMock,
    });

    const items = await reader.loadList();

    expect(orderedLimitMock).toHaveBeenCalledWith(25);
    expect(fallbackLimitMock).toHaveBeenCalledWith(25);
    expect(fallbackGetMock).toHaveBeenCalledTimes(1);
    expect(items.map((item) => item.slug)).toEqual(['first']);
  });

  it('propagates non-index errors immediately without running fallback even when fallbackToCollectionScan is true', async () => {
    queryGetMock.mockRejectedValueOnce(
      Object.assign(new Error('UNAVAILABLE: service down'), { code: 14 }),
    );

    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      fallbackToCollectionScan: true,
      getDb: getDbMock,
    });

    await expect(reader.loadList()).rejects.toThrow('UNAVAILABLE');
    expect(fallbackGetMock).not.toHaveBeenCalled();
    expect(collectionGetMock).not.toHaveBeenCalled();
  });

  it('propagates indexed query errors when fallbackToCollectionScan is false', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: missing index'));

    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      fallbackToCollectionScan: false,
      getDb: getDbMock,
    });

    await expect(reader.loadList()).rejects.toThrow('FAILED_PRECONDITION');
    expect(fallbackGetMock).not.toHaveBeenCalled();
    expect(collectionGetMock).not.toHaveBeenCalled();
  });

  it('lowercases and validates slugs via shared normalizeSlug', async () => {
    docGetMock.mockResolvedValueOnce({
      exists: true,
      id: 'hello-world',
      data: () => ({ title: 'Hello World', published: true }),
    });

    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      getDb: getDbMock,
    });

    const result = await reader.loadBySlug('Hello-World');
    expect(docMock).toHaveBeenCalledWith('hello-world');
    expect(result?.title).toBe('Hello World');
  });

  it('rejects non-string or malformed slugs without calling getDb', async () => {
    const reader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      getDb: getDbMock,
    });

    await expect(reader.loadBySlug(undefined as unknown as string)).resolves.toBeUndefined();
    await expect(reader.loadBySlug('invalid_slug')).resolves.toBeUndefined();
    await expect(reader.loadBySlug('../escape')).resolves.toBeUndefined();
    expect(getDbMock).not.toHaveBeenCalled();
  });
});
