import { TransferState } from '@angular/core';
import { type Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type FirebaseService } from './firebase.service';
import { FirestoreCatalogRepository } from './firestore-catalog.repository';
import { FIRESTORE_LIST_LIMIT } from './firestore.utils';
import {
  MAX_NEGATIVE_SLUG_CACHE_ENTRIES,
  MAX_SLUG_CACHE_ENTRIES,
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

  function createMockDbHarness() {
    const docGet = vi.fn();
    const doc = vi.fn(() => ({ get: docGet }));
    const queryGet = vi.fn();
    const orderedLimit = vi.fn(() => ({ get: queryGet }));
    const orderBy = vi.fn(() => ({ limit: orderedLimit }));
    const fallbackGet = vi.fn();
    const fallbackLimit = vi.fn(() => ({ get: fallbackGet }));
    const where = vi.fn(() => ({ orderBy, limit: fallbackLimit }));
    const collectionGet = vi.fn();
    const collection = vi.fn(() => ({ doc, where, get: collectionGet }));
    const getDb = vi.fn(() => ({ collection }) as unknown as Firestore);
    return {
      docGet,
      doc,
      queryGet,
      orderedLimit,
      orderBy,
      fallbackGet,
      fallbackLimit,
      where,
      collectionGet,
      collection,
      getDb,
    };
  }

  function makeTestDocSnap(slug: string, title: string, order = 0) {
    return {
      id: slug,
      exists: true,
      data: () => ({ slug, title, published: true, order }),
    };
  }

  async function flushMicrotasks(turns = 4): Promise<void> {
    for (let i = 0; i < turns; i += 1) {
      await Promise.resolve();
    }
  }

  it('coalesces concurrent loadList and loadBySlug calls onto store.listInFlight with 1 list query and 0 doc reads', async () => {
    const harness = createMockDbHarness();
    let resolveList!: (value: { docs: ReturnType<typeof makeTestDocSnap>[] }) => void;
    harness.queryGet.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveList = resolve;
        }),
    );

    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      maxListItems: 10,
      getDb: harness.getDb,
    });

    const listPromise = reader.loadList();
    expect(store.listInFlight).not.toBeNull();

    const knownPromise = reader.loadBySlug('alpha');
    const knownUpperPromise = reader.loadBySlug('Beta');
    const unknownPromise = reader.loadBySlug('does-not-exist');

    expect(harness.queryGet).toHaveBeenCalledTimes(1);
    expect(harness.docGet).not.toHaveBeenCalled();

    resolveList({
      docs: [makeTestDocSnap('alpha', 'Alpha', 1), makeTestDocSnap('beta', 'Beta', 2)],
    });

    const [list, alpha, beta, unknown] = await Promise.all([
      listPromise,
      knownPromise,
      knownUpperPromise,
      unknownPromise,
    ]);

    expect(list.map((item) => item.slug)).toEqual(['alpha', 'beta']);
    expect(alpha?.title).toBe('Alpha');
    expect(beta?.title).toBe('Beta');
    expect(unknown).toBeUndefined();
    expect(harness.queryGet).toHaveBeenCalledTimes(1);
    expect(harness.docGet).not.toHaveBeenCalled();
    expect(store.listCache?.isComplete).toBe(true);
    expect(store.listCache?.bySlug.get('alpha')?.title).toBe('Alpha');
    expect(store.listInFlight).toBeNull();
  });

  it('falls through to baseReader.loadBySlug when listCache is truncated (items.length === maxListItems) and caches misses only in negativeSlugCache', async () => {
    const harness = createMockDbHarness();
    harness.queryGet.mockResolvedValueOnce({
      docs: [makeTestDocSnap('alpha', 'Alpha', 1), makeTestDocSnap('beta', 'Beta', 2)],
    });
    harness.docGet
      .mockResolvedValueOnce(makeTestDocSnap('gamma', 'Gamma Beyond Limit', 3))
      .mockResolvedValueOnce({ exists: false });

    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      maxListItems: 2,
      getDb: harness.getDb,
    });

    const list = await reader.loadList();
    expect(list).toHaveLength(2);
    expect(store.listCache?.isComplete).toBe(false);

    // Item in truncated list resolves from bySlug without doc read.
    const alpha = await reader.loadBySlug('alpha');
    expect(alpha?.title).toBe('Alpha');
    expect(harness.docGet).toHaveBeenCalledTimes(0);

    // Item beyond maxListItems falls through to doc read and is cached in slugCache.
    const gamma = await reader.loadBySlug('gamma');
    expect(gamma?.title).toBe('Gamma Beyond Limit');
    expect(harness.docGet).toHaveBeenCalledTimes(1);
    expect(store.slugCache.has('gamma')).toBe(true);
    expect(store.negativeSlugCache.has('gamma')).toBe(false);

    // Missing slug falls through to doc read and is cached ONLY in negativeSlugCache.
    const missing1 = await reader.loadBySlug('missing-beyond-limit');
    expect(missing1).toBeUndefined();
    expect(harness.docGet).toHaveBeenCalledTimes(2);
    expect(store.negativeSlugCache.has('missing-beyond-limit')).toBe(true);
    expect(store.slugCache.has('missing-beyond-limit')).toBe(false);

    // Second lookup hits negativeSlugCache with 0 extra doc reads.
    const missing2 = await reader.loadBySlug('missing-beyond-limit');
    expect(missing2).toBeUndefined();
    expect(harness.docGet).toHaveBeenCalledTimes(2);
  });

  it('prevents 250 unique 404 probes from evicting valid entries in slugCache (both with warm complete list and standalone)', async () => {
    const harness = createMockDbHarness();
    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      getDb: harness.getDb,
    });

    // Scenario A: warm, non-truncated list cache resolves 250 unique 404 probes with 0 doc reads and 0 evictions.
    harness.queryGet.mockResolvedValueOnce({
      docs: [makeTestDocSnap('valid-1', 'Valid 1', 1), makeTestDocSnap('valid-2', 'Valid 2', 2)],
    });
    await reader.loadList();
    expect(store.slugCache.size).toBe(2);

    for (let i = 0; i < 250; i += 1) {
      await expect(reader.loadBySlug(`probe-warm-${i}`)).resolves.toBeUndefined();
    }
    expect(harness.docGet).not.toHaveBeenCalled();
    expect(store.slugCache.has('valid-1')).toBe(true);
    expect(store.slugCache.has('valid-2')).toBe(true);
    expect(store.negativeSlugCache.size).toBe(0);

    // Scenario B: without list cache, 250 unique 404 probes populate negativeSlugCache (bounded) without evicting slugCache.
    store.clear();
    harness.docGet.mockResolvedValueOnce(makeTestDocSnap('valid-solo', 'Valid Solo', 1));
    const solo = await reader.loadBySlug('valid-solo');
    expect(solo?.title).toBe('Valid Solo');
    expect(store.slugCache.size).toBe(1);

    harness.docGet.mockResolvedValue({ exists: false });
    for (let i = 0; i < 250; i += 1) {
      await expect(reader.loadBySlug(`probe-cold-${i}`)).resolves.toBeUndefined();
    }

    expect(store.slugCache.size).toBe(1);
    expect(store.slugCache.has('valid-solo')).toBe(true);
    expect(store.negativeSlugCache.size).toBe(MAX_NEGATIVE_SLUG_CACHE_ENTRIES);
    expect(store.slugCache.size).toBeLessThanOrEqual(MAX_SLUG_CACHE_ENTRIES);

    // Valid slug still resolves from slugCache with 0 extra doc reads.
    const callsBefore = harness.docGet.mock.calls.length;
    const soloAgain = await reader.loadBySlug('valid-solo');
    expect(soloAgain?.title).toBe('Valid Solo');
    expect(harness.docGet).toHaveBeenCalledTimes(callsBefore);
  });

  it('serves stale listCache and positive slugCache immediately during staleWhileRevalidateMs, coalesces 1 background refresh, and awaits live read past hard expiry', async () => {
    const harness = createMockDbHarness();
    let currentTime = 1_000;
    const now = () => currentTime;
    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      ttlMs: 5_000,
      staleWhileRevalidateMs: 10_000,
      now,
      getDb: harness.getDb,
    });

    // 1. Seed listCache at t=1_000 (fresh until 6_000, staleUntil 16_000).
    let resolveBgList!: (value: { docs: ReturnType<typeof makeTestDocSnap>[] }) => void;
    harness.queryGet
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Alpha v1', 1)] })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBgList = resolve;
          }),
      )
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Alpha v3', 1)] });

    const listV1 = await reader.loadList();
    expect(listV1[0]?.title).toBe('Alpha v1');
    expect(harness.queryGet).toHaveBeenCalledTimes(1);

    // 2. Within SWR window (t=7_000): multiple calls return stale immediately and start at most 1 background refresh.
    currentTime = 7_000;
    const [staleA, staleB, staleSlug] = await Promise.all([
      reader.loadList(),
      reader.loadList(),
      reader.loadBySlug('alpha'),
    ]);
    expect(staleA[0]?.title).toBe('Alpha v1');
    expect(staleB[0]?.title).toBe('Alpha v1');
    expect(staleSlug?.title).toBe('Alpha v1');
    expect(harness.queryGet).toHaveBeenCalledTimes(2);
    expect(harness.docGet).not.toHaveBeenCalled();

    // Complete background refresh -> next call serves v2 immediately.
    resolveBgList({ docs: [makeTestDocSnap('alpha', 'Alpha v2', 1)] });
    await flushMicrotasks();

    const listV2 = await reader.loadList();
    expect(listV2[0]?.title).toBe('Alpha v2');
    expect(harness.queryGet).toHaveBeenCalledTimes(2);

    // 3. Past hard expiry (t=7_000 + 5_000 + 10_000 = 22_000): awaits live read and returns v3.
    currentTime = 22_000;
    const listV3 = await reader.loadList();
    expect(listV3[0]?.title).toBe('Alpha v3');
    expect(harness.queryGet).toHaveBeenCalledTimes(3);

    // 4. Verify positive slugCache SWR independently (no listCache).
    store.clear();
    let resolveBgSlug!: (value: ReturnType<typeof makeTestDocSnap>) => void;
    harness.docGet
      .mockResolvedValueOnce(makeTestDocSnap('solo', 'Solo v1', 1))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBgSlug = resolve;
          }),
      )
      .mockResolvedValueOnce(makeTestDocSnap('solo', 'Solo v3', 1));

    currentTime = 30_000;
    expect((await reader.loadBySlug('solo'))?.title).toBe('Solo v1');
    expect(harness.docGet).toHaveBeenCalledTimes(1);

    // Within SWR window (t=36_000): returns v1 immediately and coalesces 1 background doc refresh.
    currentTime = 36_000;
    const [slugStale1, slugStale2] = await Promise.all([
      reader.loadBySlug('solo'),
      reader.loadBySlug('solo'),
    ]);
    expect(slugStale1?.title).toBe('Solo v1');
    expect(slugStale2?.title).toBe('Solo v1');
    expect(harness.docGet).toHaveBeenCalledTimes(2);

    resolveBgSlug(makeTestDocSnap('solo', 'Solo v2', 1));
    await flushMicrotasks();

    expect((await reader.loadBySlug('solo'))?.title).toBe('Solo v2');
    expect(harness.docGet).toHaveBeenCalledTimes(2);

    // Past hard expiry (t=36_000 + 5_000 + 10_000 = 51_000): awaits live read and returns v3.
    currentTime = 51_000;
    expect((await reader.loadBySlug('solo'))?.title).toBe('Solo v3');
    expect(harness.docGet).toHaveBeenCalledTimes(3);
  });

  it('prevents stale background SWR refreshes from writing back after store.clear()', async () => {
    const harness = createMockDbHarness();
    let currentTime = 1_000;
    const now = () => currentTime;
    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      ttlMs: 5_000,
      staleWhileRevalidateMs: 10_000,
      now,
      getDb: harness.getDb,
    });

    let resolveBgList!: (value: { docs: ReturnType<typeof makeTestDocSnap>[] }) => void;
    harness.queryGet
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Alpha v1', 1)] })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBgList = resolve;
          }),
      )
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Alpha Fresh After Clear', 1)] });

    await reader.loadList();

    currentTime = 7_000;
    const stale = await reader.loadList();
    expect(stale[0]?.title).toBe('Alpha v1');
    expect(store.listInFlight).not.toBeNull();

    // Clear cache before background refresh resolves.
    store.clear();
    resolveBgList({ docs: [makeTestDocSnap('alpha', 'Alpha Stale Bg', 1)] });
    await flushMicrotasks();

    expect(store.listCache).toBeNull();
    expect(store.slugCache.size).toBe(0);

    const fresh = await reader.loadList();
    expect(fresh[0]?.title).toBe('Alpha Fresh After Clear');
    expect(harness.queryGet).toHaveBeenCalledTimes(3);
  });

  it('does not cache failed listInFlight or background refresh errors and preserves FirestoreCatalogRepository static fallback', async () => {
    const harness = createMockDbHarness();
    let currentTime = 1_000;
    const now = () => currentTime;
    const store = createServerCollectionCacheStore<TestDoc>();
    const reader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      cacheStore: store,
      ttlMs: 5_000,
      staleWhileRevalidateMs: 10_000,
      now,
      getDb: harness.getDb,
    });

    // 1. Failed concurrent listInFlight propagates to loadBySlug and triggers static fallback in FirestoreCatalogRepository.
    let rejectList!: (error: Error) => void;
    harness.queryGet.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectList = reject;
        }),
    );

    const staticItem: TestDoc = { slug: 'alpha', title: 'Static Alpha', published: true, order: 1 };
    const repo = new FirestoreCatalogRepository<TestDoc, TestDoc>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: {} as FirebaseService,
      serverReader: reader,
      normalize: normalizeTestDoc,
      toSummary: (item) => item,
      loadStaticFallback: async () => [staticItem],
      browserReadPolicy: 'firestore-first',
    });

    const listPromise = reader.loadList();
    const detailFallbackPromise = repo.loadBySlug('alpha');

    rejectList(new Error('UNAVAILABLE: Firestore outage'));

    await expect(listPromise).rejects.toThrow('UNAVAILABLE');
    const fallbackDetail = await detailFallbackPromise;
    expect(fallbackDetail?.title).toBe('Static Alpha');
    expect(store.listInFlight).toBeNull();
    expect(store.listCache).toBeNull();
    expect(store.slugCache.size).toBe(0);
    expect(store.negativeSlugCache.size).toBe(0);

    // 2. Background SWR refresh failure is swallowed cleanly without caching error and recovers on next attempt.
    harness.queryGet
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Live Alpha v1', 1)] })
      .mockRejectedValueOnce(new Error('UNAVAILABLE: transient background error'))
      .mockResolvedValueOnce({ docs: [makeTestDocSnap('alpha', 'Live Alpha v2', 1)] });

    const liveV1 = await reader.loadList();
    expect(liveV1[0]?.title).toBe('Live Alpha v1');

    // Trigger failing background refresh in SWR window.
    currentTime = 7_000;
    const staleWhileFailing = await reader.loadList();
    expect(staleWhileFailing[0]?.title).toBe('Live Alpha v1');
    await flushMicrotasks();
    expect(store.listInFlight).toBeNull();
    expect(store.negativeSlugCache.size).toBe(0);

    // Next request in SWR window retries background refresh and succeeds.
    currentTime = 8_000;
    const staleBeforeRecovery = await reader.loadList();
    expect(staleBeforeRecovery[0]?.title).toBe('Live Alpha v1');
    await flushMicrotasks();

    const recovered = await reader.loadList();
    expect(recovered[0]?.title).toBe('Live Alpha v2');
  });

  it('benchmark: cuts Firestore RPCs and avoids blocking refresh latency compared to uncached/blocking baseline', async () => {
    const simulatedNetworkLatencyMs = 20;
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const makeDelayedHarness = () => {
      const harness = createMockDbHarness();
      let listCalls = 0;
      harness.queryGet.mockImplementation(async () => {
        listCalls += 1;
        await delay(simulatedNetworkLatencyMs);
        return {
          docs: [
            makeTestDocSnap('alpha', `Alpha v${listCalls}`, 1),
            makeTestDocSnap('beta', `Beta v${listCalls}`, 2),
          ],
        };
      });
      harness.docGet.mockImplementation(async () => {
        await delay(simulatedNetworkLatencyMs);
        return { exists: false };
      });
      return harness;
    };

    // Baseline ("before"): raw uncached reader (no coalescing, no list miss isolation, blocking reads).
    const beforeHarness = makeDelayedHarness();
    const baselineReader = createServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      getDb: beforeHarness.getDb,
    });
    await Promise.all([
      baselineReader.loadList(),
      baselineReader.loadBySlug('alpha'),
      baselineReader.loadBySlug('unknown-1'),
      baselineReader.loadBySlug('unknown-2'),
    ]);
    const beforeRpcCount =
      beforeHarness.queryGet.mock.calls.length + beforeHarness.docGet.mock.calls.length;

    // Upgraded ("after"): cached SWR reader with list-in-flight coalescing and authoritative misses.
    const afterHarness = makeDelayedHarness();
    let currentTime = 1_000;
    const swrReader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      ttlMs: 5_000,
      staleWhileRevalidateMs: 10_000,
      now: () => currentTime,
      getDb: afterHarness.getDb,
    });
    await Promise.all([
      swrReader.loadList(),
      swrReader.loadBySlug('alpha'),
      swrReader.loadBySlug('unknown-1'),
      swrReader.loadBySlug('unknown-2'),
    ]);
    const afterRpcCount =
      afterHarness.queryGet.mock.calls.length + afterHarness.docGet.mock.calls.length;

    // Cold-start coalescing reduces 4 RPCs (1 list + 3 docs) down to 1 list RPC + 0 doc RPCs.
    expect(beforeRpcCount).toBe(4);
    expect(afterRpcCount).toBe(1);
    expect(afterHarness.docGet).not.toHaveBeenCalled();

    // Compare blocking expiry refresh (staleWhileRevalidateMs: 0) vs non-blocking SWR refresh.
    const blockingHarness = makeDelayedHarness();
    let blockingTime = 1_000;
    const blockingReader = createCachedServerCollectionReader<TestDoc>({
      collection: 'widgets',
      normalize: normalizeTestDoc,
      ttlMs: 5_000,
      staleWhileRevalidateMs: 0,
      now: () => blockingTime,
      getDb: blockingHarness.getDb,
    });
    await blockingReader.loadList();
    blockingTime = 6_000;
    const blockingStart = performance.now();
    await blockingReader.loadList();
    const blockingElapsedMs = performance.now() - blockingStart;

    currentTime = 6_000;
    const swrStart = performance.now();
    const swrStaleResult = await swrReader.loadList();
    const swrElapsedMs = performance.now() - swrStart;

    expect(swrStaleResult[0]?.title).toBe('Alpha v1');
    expect(swrElapsedMs).toBeLessThan(blockingElapsedMs);
    expect(swrElapsedMs).toBeLessThan(simulatedNetworkLatencyMs);

    // Wait for background SWR refresh to settle so no timers remain open.
    await delay(simulatedNetworkLatencyMs + 10);
    const swrFreshResult = await swrReader.loadList();
    expect(swrFreshResult[0]?.title).toBe('Alpha v2');
  });
});
