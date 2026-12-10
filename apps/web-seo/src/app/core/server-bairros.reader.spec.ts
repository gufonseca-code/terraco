import { type Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SLUG_CACHE_ENTRIES,
  clearServerBairrosCache,
  createServerBairrosReader,
} from './server-bairros.reader';
import { clearServerLaunchesCache, createServerLaunchesReader } from './server-launches.reader';

function makeBairroDoc(slug: string, nome: string, order = 0) {
  return {
    id: slug,
    exists: true,
    data: () => ({
      slug,
      nome,
      published: true,
      order,
    }),
  };
}

describe('createServerBairrosReader', () => {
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
    clearServerBairrosCache();
    clearServerLaunchesCache();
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

  it('executes a single indexed query in loadList() and normalizes results', async () => {
    queryGetMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'estoril',
          data: () => ({
            slug: 'estoril',
            nome: 'Estoril (Live)',
            published: true,
            order: 0,
          }),
        },
      ],
    });

    const reader = createServerBairrosReader(getDbMock);
    const items = await reader.loadList();

    expect(getDbMock).toHaveBeenCalledTimes(1);
    expect(collectionMock).toHaveBeenCalledWith('bairros');
    expect(whereMock).toHaveBeenCalledWith('published', '==', true);
    expect(orderByMock).toHaveBeenCalledWith('order', 'asc');
    expect(orderedLimitMock).toHaveBeenCalledWith(200);
    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(fallbackGetMock).not.toHaveBeenCalled();
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items).toHaveLength(1);
    expect(items[0]?.slug).toBe('estoril');
    expect(items[0]?.nome).toBe('Estoril (Live)');
  });

  it('falls back to a bounded published-only query when the composite-indexed query rejects with missing index', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: missing index'));
    fallbackGetMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'buritis',
          data: () => ({ slug: 'buritis', nome: 'Buritis', published: true, order: 2 }),
        },
        {
          id: 'draft-bairro',
          data: () => ({ slug: 'draft-bairro', nome: 'Draft', published: false, order: 0 }),
        },
        {
          id: 'missing-published',
          data: () => ({ slug: 'missing-published', nome: 'Missing', order: 0 }),
        },
        {
          id: 'estoril',
          data: () => ({ slug: 'estoril', nome: 'Estoril', published: true, order: 1 }),
        },
      ],
    });

    const reader = createServerBairrosReader(getDbMock);
    const items = await reader.loadList();

    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(orderedLimitMock).toHaveBeenCalledWith(200);
    expect(fallbackLimitMock).toHaveBeenCalledWith(200);
    expect(fallbackGetMock).toHaveBeenCalledTimes(1);
    expect(collectionGetMock).not.toHaveBeenCalled();
    expect(items.map((item) => item.slug)).toEqual(['estoril', 'buritis']);
  });

  it('rejects malformed slugs in loadBySlug() without touching Firestore', async () => {
    const reader = createServerBairrosReader(getDbMock);
    const invalidSlugs = [
      '',
      'estoril/internal/canary-doc',
      'estoril%2Finternal%2Fcanary-doc',
      '.',
      '..',
      ' estoril',
      'estoril ',
      'estoril bh',
    ];

    for (const slug of invalidSlugs) {
      await expect(reader.loadBySlug(slug)).resolves.toBeUndefined();
    }

    expect(getDbMock).not.toHaveBeenCalled();
    expect(collectionMock).not.toHaveBeenCalled();
    expect(docMock).not.toHaveBeenCalled();
    expect(docGetMock).not.toHaveBeenCalled();
  });

  it('resolves a valid published neighborhood slug case-insensitively', async () => {
    docGetMock.mockResolvedValueOnce({
      exists: true,
      id: 'estoril',
      data: () => ({
        slug: 'estoril',
        nome: 'Estoril',
        published: true,
        order: 0,
      }),
    });

    const reader = createServerBairrosReader(getDbMock);
    const result = await reader.loadBySlug('Estoril');

    expect(collectionMock).toHaveBeenCalledWith('bairros');
    expect(docMock).toHaveBeenCalledWith('estoril');
    expect(result?.slug).toBe('estoril');
    expect(result?.nome).toBe('Estoril');
  });

  it('returns undefined when document is missing or unpublished', async () => {
    docGetMock
      .mockResolvedValueOnce({ exists: false })
      .mockResolvedValueOnce({
        exists: true,
        id: 'draft-bairro',
        data: () => ({
          slug: 'draft-bairro',
          nome: 'Draft Bairro',
          published: false,
        }),
      })
      .mockResolvedValueOnce({
        exists: true,
        id: 'omitted-published',
        data: () => ({
          slug: 'omitted-published',
          nome: 'Omitted Published',
        }),
      });

    const reader = createServerBairrosReader(getDbMock);
    await expect(reader.loadBySlug('inexistente')).resolves.toBeUndefined();
    await expect(reader.loadBySlug('draft-bairro')).resolves.toBeUndefined();
    await expect(reader.loadBySlug('omitted-published')).resolves.toBeUndefined();
  });

  it('coalesces 10 concurrent loadList calls across separate reader instances into 1 Firestore query and returns isolated shallow array copies', async () => {
    let resolveQuery!: (value: { docs: ReturnType<typeof makeBairroDoc>[] }) => void;
    queryGetMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQuery = resolve;
        }),
    );

    const promises = Array.from({ length: 10 }, () =>
      createServerBairrosReader(getDbMock).loadList(),
    );

    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(whereMock).toHaveBeenCalledWith('published', '==', true);
    expect(orderByMock).toHaveBeenCalledWith('order', 'asc');

    resolveQuery({
      docs: [makeBairroDoc('estoril', 'Estoril', 1)],
    });

    const results = await Promise.all(promises);
    expect(results).toHaveLength(10);
    for (const list of results) {
      expect(list).toHaveLength(1);
      expect(list[0]?.slug).toBe('estoril');
    }

    // Mutating one caller's returned array must not corrupt shared cache state.
    results[0]?.pop();
    const cachedAgain = await createServerBairrosReader(getDbMock).loadList();
    expect(cachedAgain).toHaveLength(1);
    expect(queryGetMock).toHaveBeenCalledTimes(1);
  });

  it('warms loadBySlug from loadList so a 5-neighborhood prerender sequence issues 1 list RPC and 0 document RPCs', async () => {
    const slugs = ['estoril', 'buritis', 'savassi', 'funcionarios', 'lourdes'];
    queryGetMock.mockResolvedValueOnce({
      docs: slugs.map((slug, index) => makeBairroDoc(slug, slug.toUpperCase(), index)),
    });

    // 1. getPrerenderParams() reads list
    const prerenderParams = await createServerBairrosReader(getDbMock).loadList();
    expect(prerenderParams.map((b) => b.slug)).toEqual(slugs);

    // 2. /bairros route resolver reads list using a fresh SSR reader instance
    const listPageItems = await createServerBairrosReader(getDbMock).loadList();
    expect(listPageItems).toHaveLength(5);

    // 3. 5 /bairros/:slug detail routes read by slug using fresh SSR reader instances
    const details = await Promise.all(
      slugs.map((slug) => createServerBairrosReader(getDbMock).loadBySlug(slug)),
    );
    expect(details.map((b) => b?.slug)).toEqual(slugs);

    // Total Firestore RPCs: 1 list query + 0 document reads (down from 2 + 5 = 7 RPCs).
    expect(queryGetMock).toHaveBeenCalledTimes(1);
    expect(docMock).not.toHaveBeenCalled();
    expect(docGetMock).not.toHaveBeenCalled();
  });

  it('coalesces 10 concurrent loadBySlug calls for the same slug across reader instances into 1 Firestore document read', async () => {
    let resolveDoc!: (value: ReturnType<typeof makeBairroDoc>) => void;
    docGetMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDoc = resolve;
        }),
    );

    const promises = Array.from({ length: 10 }, () =>
      createServerBairrosReader(getDbMock).loadBySlug('Buritis'),
    );

    expect(docGetMock).toHaveBeenCalledTimes(1);
    expect(docMock).toHaveBeenCalledWith('buritis');

    resolveDoc(makeBairroDoc('buritis', 'Buritis', 2));

    const results = await Promise.all(promises);
    expect(results).toHaveLength(10);
    for (const item of results) {
      expect(item?.slug).toBe('buritis');
      expect(item?.nome).toBe('Buritis');
    }

    // Subsequent call within TTL reuses cached slug entry.
    const cached = await createServerBairrosReader(getDbMock).loadBySlug('buritis');
    expect(cached?.nome).toBe('Buritis');
    expect(docGetMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes loadList and loadBySlug from Firestore at the TTL boundary when SWR is disabled', async () => {
    let currentTime = 1_000;
    const now = () => currentTime;
    const reader = createServerBairrosReader({
      ttlMs: 5_000,
      staleWhileRevalidateMs: 0,
      now,
      getDb: getDbMock,
    });

    queryGetMock
      .mockResolvedValueOnce({
        docs: [makeBairroDoc('estoril', 'Estoril v1', 0)],
      })
      .mockResolvedValueOnce({
        docs: [makeBairroDoc('estoril', 'Estoril v2', 0)],
      });

    const firstList = await reader.loadList();
    expect(firstList[0]?.nome).toBe('Estoril v1');
    expect(queryGetMock).toHaveBeenCalledTimes(1);

    // Still fresh just before TTL.
    currentTime = 5_999;
    const cachedList = await reader.loadList();
    expect(cachedList[0]?.nome).toBe('Estoril v1');
    expect(queryGetMock).toHaveBeenCalledTimes(1);

    // Expired at TTL boundary.
    currentTime = 6_000;
    const refreshedList = await reader.loadList();
    expect(refreshedList[0]?.nome).toBe('Estoril v2');
    expect(queryGetMock).toHaveBeenCalledTimes(2);

    // Clear complete listCache so loadBySlug exercises standalone slug TTL expiration.
    clearServerBairrosCache();
    docGetMock
      .mockResolvedValueOnce(makeBairroDoc('savassi', 'Savassi v1', 1))
      .mockResolvedValueOnce(makeBairroDoc('savassi', 'Savassi v2', 1));

    const slugV1 = await reader.loadBySlug('savassi');
    expect(slugV1?.nome).toBe('Savassi v1');
    expect(docGetMock).toHaveBeenCalledTimes(1);

    currentTime = 10_999;
    const slugStillFresh = await reader.loadBySlug('savassi');
    expect(slugStillFresh?.nome).toBe('Savassi v1');
    expect(docGetMock).toHaveBeenCalledTimes(1);

    currentTime = 11_000;
    const slugV2 = await reader.loadBySlug('savassi');
    expect(slugV2?.nome).toBe('Savassi v2');
    expect(docGetMock).toHaveBeenCalledTimes(2);
  });

  it('serves stale list immediately during the default SWR window and refreshes in the background', async () => {
    let currentTime = 1_000;
    const now = () => currentTime;
    const reader = createServerBairrosReader({ ttlMs: 5_000, now, getDb: getDbMock });

    let resolveRefresh!: (value: { docs: ReturnType<typeof makeBairroDoc>[] }) => void;
    queryGetMock
      .mockResolvedValueOnce({
        docs: [makeBairroDoc('estoril', 'Estoril v1', 0)],
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRefresh = resolve;
          }),
      );

    const initial = await reader.loadList();
    expect(initial[0]?.nome).toBe('Estoril v1');

    // Past TTL but within default SWR window: returns stale immediately and triggers 1 background refresh.
    currentTime = 6_000;
    const stale = await reader.loadList();
    expect(stale[0]?.nome).toBe('Estoril v1');
    expect(queryGetMock).toHaveBeenCalledTimes(2);

    resolveRefresh({
      docs: [makeBairroDoc('estoril', 'Estoril v2', 0)],
    });
    await Promise.resolve();
    await Promise.resolve();

    const fresh = await reader.loadList();
    expect(fresh[0]?.nome).toBe('Estoril v2');
    expect(queryGetMock).toHaveBeenCalledTimes(2);
  });

  it('clears in-flight state without caching errors on failed reads and recovers on the next call', async () => {
    queryGetMock.mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index missing'));
    fallbackGetMock.mockRejectedValueOnce(new Error('firestore unavailable'));

    const reader = createServerBairrosReader(getDbMock);
    await expect(reader.loadList()).rejects.toThrow('firestore unavailable');

    queryGetMock.mockResolvedValueOnce({
      docs: [makeBairroDoc('estoril', 'Estoril Recovered', 0)],
    });

    const recoveredList = await reader.loadList();
    expect(recoveredList[0]?.nome).toBe('Estoril Recovered');

    // Clear complete listCache so loadBySlug exercises Firestore doc error recovery.
    clearServerBairrosCache();
    docGetMock.mockRejectedValueOnce(new Error('slug read timeout'));
    await expect(reader.loadBySlug('lourdes')).rejects.toThrow('slug read timeout');

    docGetMock.mockResolvedValueOnce(makeBairroDoc('lourdes', 'Lourdes Recovered', 3));
    const recoveredSlug = await reader.loadBySlug('lourdes');
    expect(recoveredSlug?.nome).toBe('Lourdes Recovered');
  });

  it('evicts oldest slug entries with FIFO policy when exceeding 200 entries', async () => {
    const reader = createServerBairrosReader(getDbMock);
    docGetMock.mockResolvedValue({ exists: false });

    const totalSlugs = MAX_SLUG_CACHE_ENTRIES + 5;
    for (let i = 0; i < totalSlugs; i += 1) {
      await reader.loadBySlug(`unknown-bairro-${i}`);
    }

    expect(docGetMock).toHaveBeenCalledTimes(totalSlugs);

    // Newest entry (204) should still be cached.
    await reader.loadBySlug(`unknown-bairro-${totalSlugs - 1}`);
    expect(docGetMock).toHaveBeenCalledTimes(totalSlugs);

    // Entry 5 (oldest remaining in 200-entry window) should still be cached.
    await reader.loadBySlug('unknown-bairro-5');
    expect(docGetMock).toHaveBeenCalledTimes(totalSlugs);

    // Entry 0 was evicted by FIFO, so reading it triggers a new Firestore call.
    await reader.loadBySlug('unknown-bairro-0');
    expect(docGetMock).toHaveBeenCalledTimes(totalSlugs + 1);
  });

  it('invalidates cached and in-flight bairros reads on clearServerBairrosCache without affecting launches cache', async () => {
    // Seed launches cache first using a separate mock DB.
    const launchesQueryGetMock = vi.fn().mockResolvedValueOnce({
      docs: [
        {
          id: 'prime-view',
          exists: true,
          data: () => ({ slug: 'prime-view', nome: 'Prime View', published: true, order: 0 }),
        },
      ],
    });
    const launchesGetDbMock = vi.fn(
      () =>
        ({
          collection: vi.fn(() => ({
            where: vi.fn(() => ({
              orderBy: vi.fn(() => ({ limit: vi.fn(() => ({ get: launchesQueryGetMock })) })),
            })),
            doc: vi.fn(() => ({ get: vi.fn() })),
            get: vi.fn(),
          })),
        }) as unknown as Firestore,
    );

    const launchesReader = createServerLaunchesReader({ getDb: launchesGetDbMock });
    const launchesBefore = await launchesReader.loadList();
    expect(launchesBefore).toHaveLength(1);
    expect(launchesQueryGetMock).toHaveBeenCalledTimes(1);

    // Start an in-flight bairros loadList, then clear bairros cache before it resolves.
    let resolveInFlightBairros!: (value: { docs: ReturnType<typeof makeBairroDoc>[] }) => void;
    queryGetMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInFlightBairros = resolve;
          }),
      )
      .mockResolvedValueOnce({
        docs: [makeBairroDoc('estoril', 'Estoril Fresh', 0)],
      });

    const stalePromise = createServerBairrosReader(getDbMock).loadList();
    clearServerBairrosCache();

    // Resolving the pre-clear in-flight request must NOT repopulate the bairros cache.
    resolveInFlightBairros({
      docs: [makeBairroDoc('estoril', 'Estoril Stale', 0)],
    });
    const staleResult = await stalePromise;
    expect(staleResult[0]?.nome).toBe('Estoril Stale');

    // Next bairros call must fetch fresh data from Firestore.
    const freshResult = await createServerBairrosReader(getDbMock).loadList();
    expect(freshResult[0]?.nome).toBe('Estoril Fresh');
    expect(queryGetMock).toHaveBeenCalledTimes(2);

    // Launches cache must remain completely unaffected.
    const launchesAfter = await createServerLaunchesReader({ getDb: launchesGetDbMock }).loadList();
    expect(launchesAfter[0]?.slug).toBe('prime-view');
    expect(launchesQueryGetMock).toHaveBeenCalledTimes(1);
  });
});
