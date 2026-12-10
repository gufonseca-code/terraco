import { type Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCachedServerCollectionReader,
  createServerCollectionCacheStore,
  createServerCollectionReader,
} from './server-admin-firestore';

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
  let orderByMock: ReturnType<typeof vi.fn>;
  let whereMock: ReturnType<typeof vi.fn>;
  let collectionGetMock: ReturnType<typeof vi.fn>;
  let collectionMock: ReturnType<typeof vi.fn>;
  let getDbMock: ReturnType<typeof vi.fn<() => Firestore>>;

  beforeEach(() => {
    docGetMock = vi.fn();
    docMock = vi.fn(() => ({ get: docGetMock }));
    queryGetMock = vi.fn();
    orderByMock = vi.fn(() => ({ get: queryGetMock }));
    whereMock = vi.fn(() => ({ orderBy: orderByMock }));
    collectionGetMock = vi.fn();
    collectionMock = vi.fn(() => ({
      doc: docMock,
      where: whereMock,
      get: collectionGetMock,
    }));
    getDbMock = vi.fn(() => ({ collection: collectionMock }) as unknown as Firestore);
  });

  it('falls back to a filtered and sorted full-collection scan when fallbackToCollectionScan is enabled', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index building'));
    collectionGetMock.mockResolvedValueOnce({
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

    expect(collectionGetMock).toHaveBeenCalledTimes(1);
    expect(items.map((item) => item.slug)).toEqual(['first', 'second']);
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

describe('createCachedServerCollectionReader', () => {
  it('isolates cache stores between collections and prevents stale in-flight slug writes after clear()', async () => {
    let resolveInFlightSlug!: (value: {
      exists: boolean;
      id: string;
      data: () => Record<string, unknown>;
    }) => void;
    const docGetA = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInFlightSlug = resolve;
          }),
      )
      .mockResolvedValueOnce({
        exists: true,
        id: 'alpha',
        data: () => ({ title: 'Alpha Fresh', published: true }),
      });
    const docGetB = vi.fn().mockResolvedValueOnce({
      exists: true,
      id: 'alpha',
      data: () => ({ title: 'Collection B Alpha', published: true }),
    });

    const getDbA = vi.fn(
      () =>
        ({
          collection: vi.fn(() => ({
            doc: vi.fn(() => ({ get: docGetA })),
            where: vi.fn(() => ({ orderBy: vi.fn(() => ({ get: vi.fn() })) })),
            get: vi.fn(),
          })),
        }) as unknown as Firestore,
    );
    const getDbB = vi.fn(
      () =>
        ({
          collection: vi.fn(() => ({
            doc: vi.fn(() => ({ get: docGetB })),
            where: vi.fn(() => ({ orderBy: vi.fn(() => ({ get: vi.fn() })) })),
            get: vi.fn(),
          })),
        }) as unknown as Firestore,
    );

    const storeA = createServerCollectionCacheStore<TestDoc>();
    const storeB = createServerCollectionCacheStore<TestDoc>();

    const readerA = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets-a',
      normalize: normalizeTestDoc,
      cacheStore: storeA,
      getDb: getDbA,
    });
    const readerB = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets-b',
      normalize: normalizeTestDoc,
      cacheStore: storeB,
      getDb: getDbB,
    });

    // Populate storeB first.
    const itemB1 = await readerB.loadBySlug('alpha');
    expect(itemB1?.title).toBe('Collection B Alpha');
    expect(docGetB).toHaveBeenCalledTimes(1);

    // Start in-flight read on storeA, then clear storeA before resolution.
    const stalePromise = readerA.loadBySlug('alpha');
    storeA.clear();

    resolveInFlightSlug({
      exists: true,
      id: 'alpha',
      data: () => ({ title: 'Alpha Stale', published: true }),
    });
    const stale = await stalePromise;
    expect(stale?.title).toBe('Alpha Stale');

    // Subsequent read on storeA must fetch fresh value (stale result was not cached).
    const fresh = await readerA.loadBySlug('alpha');
    expect(fresh?.title).toBe('Alpha Fresh');
    expect(docGetA).toHaveBeenCalledTimes(2);

    // storeB remains cached and unaffected by storeA.clear().
    const itemB2 = await readerB.loadBySlug('alpha');
    expect(itemB2?.title).toBe('Collection B Alpha');
    expect(docGetB).toHaveBeenCalledTimes(1);
  });
});
