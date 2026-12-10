import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getMock,
  docMock,
  orderedGetMock,
  orderedLimitMock,
  orderByMock,
  fallbackGetMock,
  fallbackLimitMock,
  whereMock,
  collectionGetMock,
  collectionMock,
  getFirestoreMock,
  getAppsMock,
  initializeAppMock,
} = vi.hoisted(() => {
  const get = vi.fn();
  const doc = vi.fn(() => ({ get }));
  const orderedGet = vi.fn();
  const orderedLimit = vi.fn(() => ({ get: orderedGet }));
  const orderBy = vi.fn(() => ({ limit: orderedLimit }));
  const fallbackGet = vi.fn();
  const fallbackLimit = vi.fn(() => ({ get: fallbackGet }));
  const where = vi.fn(() => ({ orderBy, limit: fallbackLimit }));
  const collectionGet = vi.fn();
  const collection = vi.fn(() => ({ doc, where, get: collectionGet }));
  const getFirestore = vi.fn(() => ({ collection }));
  const getApps = vi.fn(() => []);
  const initializeApp = vi.fn(() => ({ name: 'terraco-ssr-admin' }));
  return {
    getMock: get,
    docMock: doc,
    orderedGetMock: orderedGet,
    orderedLimitMock: orderedLimit,
    orderByMock: orderBy,
    fallbackGetMock: fallbackGet,
    fallbackLimitMock: fallbackLimit,
    whereMock: where,
    collectionGetMock: collectionGet,
    collectionMock: collection,
    getFirestoreMock: getFirestore,
    getAppsMock: getApps,
    initializeAppMock: initializeApp,
  };
});

vi.mock('firebase-admin/app', () => ({
  applicationDefault: vi.fn(() => ({})),
  getApps: getAppsMock,
  initializeApp: initializeAppMock,
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: getFirestoreMock,
}));

import {
  MAX_SLUG_CACHE_ENTRIES,
  clearServerLaunchesCache,
  createServerLaunchesReader,
} from './server-launches.reader';

function makeDocSnapshot(id: string, data: Record<string, unknown>) {
  return {
    id,
    exists: true,
    data: () => data,
  };
}

describe('createServerLaunchesReader', () => {
  beforeEach(() => {
    clearServerLaunchesCache();
    vi.clearAllMocks();
  });

  it('rejects malformed slugs without touching Firestore', async () => {
    const reader = createServerLaunchesReader();
    const invalidSlugs = [
      '',
      'prime-view/internal/canary-doc',
      'prime-view%2Finternal%2Fcanary-doc',
      '..',
      '../leads/doc',
      ' prime-view',
      'prime-view ',
      'prime view',
      'prime_view',
    ];

    for (const slug of invalidSlugs) {
      await expect(reader.loadBySlug(slug)).resolves.toBeUndefined();
    }

    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(collectionMock).not.toHaveBeenCalled();
    expect(docMock).not.toHaveBeenCalled();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('resolves a valid published launch slug case-insensitively and shares cache key', async () => {
    getMock.mockResolvedValueOnce({
      exists: true,
      id: 'prime-view',
      data: () => ({
        slug: 'prime-view',
        nome: 'Prime View',
        published: true,
      }),
    });

    const reader = createServerLaunchesReader();
    const result = await reader.loadBySlug('Prime-View');
    const cached = await reader.loadBySlug('prime-view');

    expect(collectionMock).toHaveBeenCalledWith('launches');
    expect(docMock).toHaveBeenCalledWith('prime-view');
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(result?.slug).toBe('prime-view');
    expect(result?.nome).toBe('Prime View');
    expect(cached?.nome).toBe('Prime View');
  });

  it('filters out published: false and missing published documents during composite-index fallback', async () => {
    orderedGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index building'));
    fallbackGetMock.mockResolvedValueOnce({
      docs: [
        makeDocSnapshot('horizon', { slug: 'horizon', nome: 'Horizon', published: true, order: 2 }),
        makeDocSnapshot('draft', { slug: 'draft', nome: 'Draft', published: false, order: 0 }),
        makeDocSnapshot('missing-flag', { slug: 'missing-flag', nome: 'Missing', order: 0 }),
        makeDocSnapshot('prime-view', {
          slug: 'prime-view',
          nome: 'Prime View',
          published: true,
          order: 1,
        }),
      ],
    });

    const reader = createServerLaunchesReader();
    const items = await reader.loadList();

    expect(orderedLimitMock).toHaveBeenCalledWith(200);
    expect(fallbackLimitMock).toHaveBeenCalledWith(200);
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);
  });

  it('returns undefined when document is unpublished or omits published', async () => {
    getMock.mockResolvedValueOnce({
      exists: true,
      id: 'draft-launch',
      data: () => ({
        slug: 'draft-launch',
        nome: 'Draft Launch',
      }),
    });

    const reader = createServerLaunchesReader();
    await expect(reader.loadBySlug('draft-launch')).resolves.toBeUndefined();
  });

  it('coalesces 10 concurrent loadList calls across reader instances into 1 Firestore read and returns shallow copies', async () => {
    let resolveQuery!: (value: { docs: ReturnType<typeof makeDocSnapshot>[] }) => void;
    orderedGetMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQuery = resolve;
        }),
    );

    const promises = Array.from({ length: 10 }, () => createServerLaunchesReader().loadList());

    expect(orderedGetMock).toHaveBeenCalledTimes(1);
    expect(whereMock).toHaveBeenCalledWith('published', '==', true);
    expect(orderByMock).toHaveBeenCalledWith('order', 'asc');

    resolveQuery({
      docs: [
        makeDocSnapshot('prime-view', {
          slug: 'prime-view',
          nome: 'Prime View',
          published: true,
          order: 1,
        }),
      ],
    });

    const results = await Promise.all(promises);
    expect(results).toHaveLength(10);
    for (const list of results) {
      expect(list).toHaveLength(1);
      expect(list[0]?.slug).toBe('prime-view');
    }

    // Mutating one caller's returned array must not corrupt shared cache state.
    results[0]?.pop();
    const cachedAgain = await createServerLaunchesReader().loadList();
    expect(cachedAgain).toHaveLength(1);
    expect(orderedGetMock).toHaveBeenCalledTimes(1);
  });

  it('warms slug cache from fresh loadList results without extra Firestore reads', async () => {
    orderedGetMock.mockResolvedValueOnce({
      docs: [
        makeDocSnapshot('prime-view', {
          slug: 'prime-view',
          nome: 'Prime View',
          published: true,
          order: 1,
        }),
      ],
    });

    const reader = createServerLaunchesReader();
    await reader.loadList();

    const detail = await createServerLaunchesReader().loadBySlug('prime-view');
    expect(detail?.nome).toBe('Prime View');
    expect(docMock).not.toHaveBeenCalled();
    expect(getMock).not.toHaveBeenCalled();
  });

  it('coalesces 10 concurrent loadBySlug calls for the same slug into 1 Firestore read', async () => {
    let resolveDoc!: (value: ReturnType<typeof makeDocSnapshot>) => void;
    getMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDoc = resolve;
        }),
    );

    const promises = Array.from({ length: 10 }, () =>
      createServerLaunchesReader().loadBySlug('horizon'),
    );

    expect(getMock).toHaveBeenCalledTimes(1);

    resolveDoc(
      makeDocSnapshot('horizon', {
        slug: 'horizon',
        nome: 'Horizon',
        published: true,
      }),
    );

    const results = await Promise.all(promises);
    for (const item of results) {
      expect(item?.slug).toBe('horizon');
      expect(item?.nome).toBe('Horizon');
    }

    // Subsequent call within TTL reuses cached slug entry.
    const cached = await createServerLaunchesReader().loadBySlug('horizon');
    expect(cached?.nome).toBe('Horizon');
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes loadList and loadBySlug after TTL expiration when SWR is disabled', async () => {
    let currentTime = 1_000;
    const now = () => currentTime;
    const reader = createServerLaunchesReader({ ttlMs: 5_000, staleWhileRevalidateMs: 0, now });

    orderedGetMock
      .mockResolvedValueOnce({
        docs: [
          makeDocSnapshot('prime-view', {
            slug: 'prime-view',
            nome: 'Prime View v1',
            published: true,
          }),
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          makeDocSnapshot('prime-view', {
            slug: 'prime-view',
            nome: 'Prime View v2',
            published: true,
          }),
        ],
      });

    const firstList = await reader.loadList();
    expect(firstList[0]?.nome).toBe('Prime View v1');
    expect(orderedGetMock).toHaveBeenCalledTimes(1);

    // Still fresh just before TTL.
    currentTime = 5_999;
    const cachedList = await reader.loadList();
    expect(cachedList[0]?.nome).toBe('Prime View v1');
    expect(orderedGetMock).toHaveBeenCalledTimes(1);

    // Expired at TTL boundary.
    currentTime = 6_000;
    const refreshedList = await reader.loadList();
    expect(refreshedList[0]?.nome).toBe('Prime View v2');
    expect(orderedGetMock).toHaveBeenCalledTimes(2);

    // Clear complete listCache so loadBySlug exercises standalone slug TTL expiration.
    clearServerLaunchesCache();
    getMock
      .mockResolvedValueOnce(
        makeDocSnapshot('upside-square', {
          slug: 'upside-square',
          nome: 'Upside v1',
          published: true,
        }),
      )
      .mockResolvedValueOnce(
        makeDocSnapshot('upside-square', {
          slug: 'upside-square',
          nome: 'Upside v2',
          published: true,
        }),
      );

    const slugV1 = await reader.loadBySlug('upside-square');
    expect(slugV1?.nome).toBe('Upside v1');
    expect(getMock).toHaveBeenCalledTimes(1);

    currentTime = 11_000;
    const slugV2 = await reader.loadBySlug('upside-square');
    expect(slugV2?.nome).toBe('Upside v2');
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('serves stale list immediately during the default SWR window and refreshes in the background', async () => {
    let currentTime = 1_000;
    const now = () => currentTime;
    const reader = createServerLaunchesReader({ ttlMs: 5_000, now });

    let resolveRefresh!: (value: { docs: ReturnType<typeof makeDocSnapshot>[] }) => void;
    orderedGetMock
      .mockResolvedValueOnce({
        docs: [
          makeDocSnapshot('prime-view', {
            slug: 'prime-view',
            nome: 'Prime View v1',
            published: true,
          }),
        ],
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          }),
      );

    const initial = await reader.loadList();
    expect(initial[0]?.nome).toBe('Prime View v1');

    // Past TTL but within default SWR window: returns stale immediately and starts 1 background refresh.
    currentTime = 6_000;
    const stale = await reader.loadList();
    expect(stale[0]?.nome).toBe('Prime View v1');
    expect(orderedGetMock).toHaveBeenCalledTimes(2);

    resolveRefresh({
      docs: [
        makeDocSnapshot('prime-view', {
          slug: 'prime-view',
          nome: 'Prime View v2',
          published: true,
        }),
      ],
    });
    await Promise.resolve();
    await Promise.resolve();

    const fresh = await reader.loadList();
    expect(fresh[0]?.nome).toBe('Prime View v2');
    expect(orderedGetMock).toHaveBeenCalledTimes(2);
  });

  it('clears in-flight promises without caching errors on failed reads', async () => {
    orderedGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index missing'));
    fallbackGetMock.mockRejectedValueOnce(new Error('firestore unavailable'));

    const reader = createServerLaunchesReader();
    await expect(reader.loadList()).rejects.toThrow('firestore unavailable');

    orderedGetMock.mockResolvedValueOnce({
      docs: [
        makeDocSnapshot('prime-view', {
          slug: 'prime-view',
          nome: 'Prime View Recovered',
          published: true,
        }),
      ],
    });

    const recovered = await reader.loadList();
    expect(recovered[0]?.nome).toBe('Prime View Recovered');

    // Clear complete listCache so loadBySlug exercises Firestore doc error recovery.
    clearServerLaunchesCache();
    getMock.mockRejectedValueOnce(new Error('slug read timeout'));
    await expect(reader.loadBySlug('brumadinho-165')).rejects.toThrow('slug read timeout');

    getMock.mockResolvedValueOnce(
      makeDocSnapshot('brumadinho-165', {
        slug: 'brumadinho-165',
        nome: 'Brumadinho 165',
        published: true,
      }),
    );

    const recoveredSlug = await reader.loadBySlug('brumadinho-165');
    expect(recoveredSlug?.nome).toBe('Brumadinho 165');
  });

  it('evicts oldest slug entries with FIFO policy when exceeding 200 entries', async () => {
    const reader = createServerLaunchesReader();
    getMock.mockResolvedValue({ exists: false });

    const totalSlugs = MAX_SLUG_CACHE_ENTRIES + 5;
    for (let i = 0; i < totalSlugs; i += 1) {
      await reader.loadBySlug(`missing-slug-${i}`);
    }

    expect(getMock).toHaveBeenCalledTimes(totalSlugs);

    // Entry 204 (newest) should still be cached.
    await reader.loadBySlug(`missing-slug-${totalSlugs - 1}`);
    expect(getMock).toHaveBeenCalledTimes(totalSlugs);

    // Entry 5 (oldest remaining in 200-entry window) should still be cached.
    await reader.loadBySlug('missing-slug-5');
    expect(getMock).toHaveBeenCalledTimes(totalSlugs);

    // Entry 0 was evicted by FIFO, so reading it triggers a new Firestore call.
    await reader.loadBySlug('missing-slug-0');
    expect(getMock).toHaveBeenCalledTimes(totalSlugs + 1);
  });
});
