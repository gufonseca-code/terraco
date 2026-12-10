import { TransferState, makeStateKey } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  collectionMock,
  docMock,
  documentIdMock,
  getDocMock,
  getDocsMock,
  limitMock,
  orderByMock,
  queryMock,
  whereMock,
} = vi.hoisted(() => ({
  collectionMock: vi.fn((_db: unknown, name: string) => ({ __collection: name })),
  docMock: vi.fn((_db: unknown, name: string, slug: string) => ({ __collection: name, slug })),
  documentIdMock: vi.fn(() => '__documentId__'),
  getDocMock: vi.fn(),
  getDocsMock: vi.fn(),
  limitMock: vi.fn((count: number) => ({ __limit: count })),
  orderByMock: vi.fn((field: string, dir: string) => ({ __orderBy: [field, dir] })),
  queryMock: vi.fn((...args: unknown[]) => ({ __query: args })),
  whereMock: vi.fn((field: string, op: string, value: unknown) => ({
    __where: [field, op, value],
  })),
}));

vi.mock('firebase/firestore', () => ({
  collection: collectionMock,
  doc: docMock,
  documentId: documentIdMock,
  getDoc: getDocMock,
  getDocs: getDocsMock,
  limit: limitMock,
  orderBy: orderByMock,
  query: queryMock,
  where: whereMock,
}));

import { type FirebaseService } from './firebase.service';
import {
  FirestoreCatalogRepository,
  type ServerCatalogReader,
} from './firestore-catalog.repository';
import { FIRESTORE_LIST_LIMIT, FIRESTORE_READ_TIMEOUT_MS } from './firestore.utils';

interface RepoItem {
  slug: string;
  name: string;
  details?: string;
  tags?: string[];
  published?: boolean;
  order?: number;
  ogImage?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
}

interface RepoSummary {
  slug: string;
  name: string;
}

const LIST_STATE_KEY = makeStateKey<RepoSummary[]>('terraco:firestore:widgets:list');
const DETAIL_STATE_KEY = makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:alpha');

const STATIC_ITEMS: RepoItem[] = [
  { slug: 'alpha', name: 'Alpha Static', published: true, order: 1 },
];

const MULTI_STATIC_ITEMS: RepoItem[] = [
  { slug: 'alpha', name: 'Alpha Static', details: 'Alpha details', published: true, order: 1 },
  { slug: 'beta', name: 'Beta Static', details: 'Beta details', published: true, order: 2 },
];

function toSummary(item: RepoItem | RepoSummary): RepoSummary {
  return { slug: item.slug, name: item.name };
}

function normalize(slug: string, raw: Record<string, unknown>): RepoItem {
  const tags = Array.isArray(raw['tags'])
    ? raw['tags'].filter((item): item is string => typeof item === 'string')
    : undefined;
  return {
    slug: typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug,
    name: typeof raw['name'] === 'string' ? raw['name'] : '',
    ...(typeof raw['details'] === 'string' ? { details: raw['details'] } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
  };
}

describe('FirestoreCatalogRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('applies identical isPublishedDocument filtering in browser detail reads (true, false, missing)', async () => {
    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    getDocMock
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'live-doc',
        data: () => ({ slug: 'live-doc', name: 'Live', published: true }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'draft-doc',
        data: () => ({ slug: 'draft-doc', name: 'Draft', published: false }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'missing-flag',
        data: () => ({ slug: 'missing-flag', name: 'Missing Flag' }),
      });

    await expect(repo.loadBySlug('Live-Doc')).resolves.toMatchObject({
      slug: 'live-doc',
      name: 'Live',
    });
    await expect(repo.loadBySlug('draft-doc')).resolves.toBeUndefined();
    await expect(repo.loadBySlug('missing-flag')).resolves.toBeUndefined();
  });

  it('applies composite-index fallback with isPublishedDocument filtering on browser list reads', async () => {
    getDocsMock
      .mockRejectedValueOnce(new Error('FAILED_PRECONDITION: index building'))
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'second',
            data: () => ({ slug: 'second', name: 'Second', published: true, order: 2 }),
          },
          {
            id: 'draft',
            data: () => ({ slug: 'draft', name: 'Draft', published: false, order: 0 }),
          },
          {
            id: 'missing-flag',
            data: () => ({ slug: 'missing-flag', name: 'Missing', order: 0 }),
          },
          {
            id: 'first',
            data: () => ({ slug: 'first', name: 'First', published: true, order: 1 }),
          },
        ],
      });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const items = await repo.loadList();
    expect(items).toEqual([
      { slug: 'first', name: 'First' },
      { slug: 'second', name: 'Second' },
    ]);
    expect(getDocsMock).toHaveBeenCalledTimes(2);
    expect(getDocsMock).toHaveBeenNthCalledWith(1, {
      __query: [
        { __collection: 'widgets' },
        { __where: ['published', '==', true] },
        { __orderBy: ['order', 'asc'] },
        { __limit: FIRESTORE_LIST_LIMIT },
      ],
    });
    expect(getDocsMock).toHaveBeenNthCalledWith(2, {
      __query: [
        { __collection: 'widgets' },
        { __where: ['published', '==', true] },
        { __limit: FIRESTORE_LIST_LIMIT },
      ],
    });
    expect(whereMock).toHaveBeenNthCalledWith(2, 'published', '==', true);
    expect(limitMock).toHaveBeenNthCalledWith(1, FIRESTORE_LIST_LIMIT);
    expect(limitMock).toHaveBeenNthCalledWith(2, FIRESTORE_LIST_LIMIT);
  });

  it('respects custom maxListItems on primary and index-fallback queries', async () => {
    getDocsMock
      .mockRejectedValueOnce(
        Object.assign(new Error('index missing'), { code: 'failed-precondition' }),
      )
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'first',
            data: () => ({ slug: 'first', name: 'First', published: true, order: 1 }),
          },
        ],
      });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
      maxListItems: 50,
    });

    await repo.loadList();
    expect(limitMock).toHaveBeenNthCalledWith(1, 50);
    expect(limitMock).toHaveBeenNthCalledWith(2, 50);
  });

  it('invokes only one query and settles within a single timeout window when Firestore hangs', async () => {
    vi.useFakeTimers();
    getDocsMock.mockImplementationOnce(() => new Promise(() => undefined));

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    let settled = false;
    const loadPromise = repo.loadList().then((result) => {
      settled = true;
      return result;
    });

    await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS - 1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const items = await loadPromise;

    expect(settled).toBe(true);
    expect(items).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(getDocsMock).toHaveBeenCalledTimes(1);
  });

  it('invokes only one query on UNAVAILABLE errors without running index fallback', async () => {
    getDocsMock.mockRejectedValueOnce(
      Object.assign(new Error('UNAVAILABLE: service down'), { code: 'unavailable' }),
    );

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const items = await repo.loadList();

    expect(items).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(getDocsMock).toHaveBeenCalledTimes(1);
  });

  it('caps total wait time at one timeout window when index fallback runs after a slow primary failure', async () => {
    vi.useFakeTimers();
    getDocsMock
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            setTimeout(() => {
              reject(Object.assign(new Error('index missing'), { code: 'failed-precondition' }));
            }, 3000);
          }),
      )
      .mockImplementationOnce(() => new Promise(() => undefined));

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    let settled = false;
    const loadPromise = repo.loadList().then((result) => {
      settled = true;
      return result;
    });

    // Primary rejects at 3000ms, leaving 500ms budget for fallback.
    await vi.advanceTimersByTimeAsync(3000);
    expect(getDocsMock).toHaveBeenCalledTimes(2);
    expect(settled).toBe(false);

    // Fallback times out at 3500ms total.
    await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS - 3000);
    const items = await loadPromise;

    expect(settled).toBe(true);
    expect(items).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
  });

  it('skips index fallback when FAILED_PRECONDITION arrives with no timeout budget remaining', async () => {
    vi.useFakeTimers();
    const start = 10_000;
    vi.setSystemTime(start);

    getDocsMock.mockImplementationOnce(async () => {
      vi.setSystemTime(start + FIRESTORE_READ_TIMEOUT_MS);
      throw Object.assign(new Error('index missing'), { code: 'failed-precondition' });
    });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const items = await repo.loadList();

    expect(items).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(getDocsMock).toHaveBeenCalledTimes(1);
  });

  it('does not cache null in detailCache or TransferState on transient server error for unknown slug', async () => {
    const transferState = new TransferState();
    const detailKey = makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:new-slug');
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi
        .fn()
        .mockRejectedValueOnce(new Error('transient timeout'))
        .mockResolvedValueOnce({
          slug: 'new-slug',
          name: 'Recovered Slug',
          published: true,
        }),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    await expect(repo.loadBySlug('new-slug')).resolves.toBeUndefined();
    expect(transferState.hasKey(detailKey)).toBe(false);

    const recovered = await repo.loadBySlug('new-slug');
    expect(recovered?.name).toBe('Recovered Slug');
    expect(serverReader.loadBySlug).toHaveBeenCalledTimes(2);
    expect(transferState.get(detailKey, null)?.name).toBe('Recovered Slug');
  });

  it('does not cache null in detailCache on transient browser error for unknown slug', async () => {
    getDocMock.mockRejectedValueOnce(new Error('network timeout')).mockResolvedValueOnce({
      exists: () => true,
      id: 'new-slug',
      data: () => ({ slug: 'new-slug', name: 'Recovered Browser', published: true }),
    });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    await expect(repo.loadBySlug('new-slug')).resolves.toBeUndefined();
    const recovered = await repo.loadBySlug('new-slug');
    expect(recovered?.name).toBe('Recovered Browser');
    expect(getDocMock).toHaveBeenCalledTimes(2);
  });

  it('tracks concurrent loadBySlug calls synchronously so isLoadingDetail stays true until all finish', async () => {
    let resolveFirst!: (value: unknown) => void;
    let resolveSecond!: (value: unknown) => void;
    getDocMock
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSecond = resolve;
        }),
      );

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    expect(repo.isLoadingDetail()).toBe(false);

    const first = repo.loadBySlug('first-dynamic');
    expect(repo.isLoadingDetail()).toBe(true);

    const second = repo.loadBySlug('second-dynamic');
    expect(repo.isLoadingDetail()).toBe(true);

    await vi.waitFor(() => {
      expect(getDocMock).toHaveBeenCalledTimes(2);
    });

    resolveFirst({
      exists: () => true,
      id: 'first-dynamic',
      data: () => ({ slug: 'first-dynamic', name: 'First Dynamic', published: true }),
    });
    await expect(first).resolves.toMatchObject({ slug: 'first-dynamic' });
    expect(repo.isLoadingDetail()).toBe(true);

    resolveSecond({
      exists: () => true,
      id: 'second-dynamic',
      data: () => ({ slug: 'second-dynamic', name: 'Second Dynamic', published: true }),
    });
    await expect(second).resolves.toMatchObject({ slug: 'second-dynamic' });
    expect(repo.isLoadingDetail()).toBe(false);
  });

  it('resolves bundled slugs via one static fallback import in loadBySlugs with 0 Firestore calls', async () => {
    const getFirestoreMock = vi.fn().mockResolvedValue({});
    const loadStaticFallbackMock = vi.fn().mockResolvedValue([
      { slug: 'alpha', name: 'Alpha Static', published: true, order: 1 },
      { slug: 'beta', name: 'Beta Static', published: true, order: 2 },
    ]);

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: getFirestoreMock } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: loadStaticFallbackMock,
      browserReadPolicy: 'static-first',
    });

    const items = await repo.loadBySlugs(['alpha', 'BETA', 'alpha', 'invalid/slug']);

    expect(items.map((item) => item.slug)).toEqual(['alpha', 'beta']);
    expect(loadStaticFallbackMock).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(getDocMock).not.toHaveBeenCalled();
    expect(getDocsMock).not.toHaveBeenCalled();
    expect(repo.isLoadingDetail()).toBe(false);
  });

  it('batches unknown slugs in loadBySlugs using documentId() in queries (max 30 per chunk) without getDoc calls', async () => {
    const getFirestoreMock = vi.fn().mockResolvedValue({});
    const loadStaticFallbackMock = vi.fn().mockResolvedValue(STATIC_ITEMS);

    const dynamicSlugs = Array.from({ length: 32 }, (_, idx) => `dyn-${idx + 1}`);
    getDocsMock
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'dyn-1',
            data: () => ({ slug: 'dyn-1', name: 'Dynamic 1', published: true }),
          },
          {
            id: 'dyn-2',
            data: () => ({ slug: 'dyn-2', name: 'Dynamic Draft', published: false }),
          },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'dyn-31',
            data: () => ({ slug: 'dyn-31', name: 'Dynamic 31', published: true }),
          },
          {
            id: 'dyn-32',
            data: () => ({ slug: 'dyn-32', name: 'Dynamic 32', published: true }),
          },
        ],
      });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: getFirestoreMock } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: loadStaticFallbackMock,
      browserReadPolicy: 'static-first',
    });

    const items = await repo.loadBySlugs(['alpha', ...dynamicSlugs]);

    expect(items.map((item) => item.slug)).toEqual(['alpha', 'dyn-1', 'dyn-31', 'dyn-32']);
    expect(loadStaticFallbackMock).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).toHaveBeenCalledTimes(1);
    expect(getDocMock).not.toHaveBeenCalled();
    expect(getDocsMock).toHaveBeenCalledTimes(2);
    expect(getDocsMock).toHaveBeenNthCalledWith(1, {
      __query: [
        { __collection: 'widgets' },
        { __where: ['__documentId__', 'in', dynamicSlugs.slice(0, 30)] },
        { __where: ['published', '==', true] },
      ],
    });
    expect(getDocsMock).toHaveBeenNthCalledWith(2, {
      __query: [
        { __collection: 'widgets' },
        { __where: ['__documentId__', 'in', dynamicSlugs.slice(30)] },
        { __where: ['published', '==', true] },
      ],
    });
    expect(repo.getBySlug('dyn-2')).toBeUndefined();
    expect(repo.isLoadingDetail()).toBe(false);
  });

  it('tracks typed per-slug load states (idle, loading, loaded, not-found, error) and supports retryBySlug', async () => {
    let resolvePending!: (value: RepoItem | undefined) => void;
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi
        .fn()
        .mockReturnValueOnce(
          new Promise<RepoItem | undefined>((resolve) => {
            resolvePending = resolve;
          }),
        )
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('transient timeout'))
        .mockResolvedValueOnce({
          slug: 'flaky-slug',
          name: 'Flaky Recovered',
          published: true,
        }),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    expect(repo.getDetailStatus('live-slug')).toBe('idle');

    const loadPromise = repo.loadBySlug('live-slug');
    expect(repo.getDetailStatus('live-slug')).toBe('loading');

    resolvePending({ slug: 'live-slug', name: 'Live Item', published: true });
    await loadPromise;
    expect(repo.getDetailStatus('live-slug')).toBe('loaded');

    await repo.loadBySlug('missing-slug');
    expect(repo.getDetailStatus('missing-slug')).toBe('not-found');

    await expect(repo.loadBySlug('flaky-slug')).resolves.toBeUndefined();
    expect(repo.getDetailStatus('flaky-slug')).toBe('error');

    const recovered = await repo.retryBySlug('flaky-slug');
    expect(recovered?.name).toBe('Flaky Recovered');
    expect(repo.getDetailStatus('flaky-slug')).toBe('loaded');
  });

  it('serializes detail error status into TransferState on SSR and hydrates error state on browser without flashing 404', async () => {
    const transferState = new TransferState();
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockRejectedValueOnce(new Error('deadline exceeded')),
    };

    const serverRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    await expect(serverRepo.loadBySlug('outage-slug')).resolves.toBeUndefined();
    expect(serverRepo.getDetailStatus('outage-slug')).toBe('error');

    // Hydrate in browser with the same TransferState snapshot.
    const browserRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    expect(browserRepo.getDetailStatus('outage-slug')).toBe('error');
    await expect(browserRepo.loadBySlug('outage-slug')).resolves.toBeUndefined();
    expect(browserRepo.getDetailStatus('outage-slug')).toBe('error');
    expect(getDocMock).not.toHaveBeenCalled();

    // Explicit retry clears error state and fetches from Firestore.
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      id: 'outage-slug',
      data: () => ({ slug: 'outage-slug', name: 'Back Online', published: true }),
    });

    const retried = await browserRepo.retryBySlug('outage-slug');
    expect(retried?.name).toBe('Back Online');
    expect(browserRepo.getDetailStatus('outage-slug')).toBe('loaded');
    expect(getDocMock).toHaveBeenCalledTimes(1);
  });

  it('sets listError when fetchListFromFirestore fails and static fallback is empty, then recovers on retryList', async () => {
    getDocsMock.mockRejectedValueOnce(new Error('UNAVAILABLE')).mockResolvedValueOnce({
      docs: [
        {
          id: 'first',
          data: () => ({ slug: 'first', name: 'First Recovered', published: true, order: 1 }),
        },
      ],
    });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => [],
      browserReadPolicy: 'firestore-first',
    });

    expect(repo.listError()).toBe(false);
    await expect(repo.loadList()).resolves.toEqual([]);
    expect(repo.listError()).toBe(true);

    const recovered = await repo.retryList();
    expect(recovered).toEqual([{ slug: 'first', name: 'First Recovered' }]);
    expect(repo.listError()).toBe(false);
  });

  it('clears cached static fallback promise on rejection so retryList resolves catalog and clears listError', async () => {
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(STATIC_ITEMS);
    getDocsMock.mockRejectedValueOnce(new Error('UNAVAILABLE'));

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
    });

    await expect(repo.loadList()).resolves.toEqual([]);
    expect(repo.listError()).toBe(true);
    expect(loadStaticFallback).toHaveBeenCalledTimes(1);
    expect(getDocsMock).toHaveBeenCalledTimes(1);

    const recovered = await repo.retryList();
    expect(recovered).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(repo.listError()).toBe(false);
    expect(loadStaticFallback).toHaveBeenCalledTimes(2);
  });

  it('falls back to Firestore when static-first chunk fails and succeeds without setting listError', async () => {
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'));
    getDocsMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'live-1',
          data: () => ({ slug: 'live-1', name: 'Live 1', published: true, order: 1 }),
        },
      ],
    });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
    });

    const items = await repo.loadList();
    expect(items).toEqual([{ slug: 'live-1', name: 'Live 1' }]);
    expect(repo.listError()).toBe(false);
    expect(getDocsMock).toHaveBeenCalledTimes(1);
  });

  it('commits detail error status without rejecting when both static-first and Firestore fail on loadBySlug', async () => {
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(STATIC_ITEMS);
    getDocMock.mockRejectedValueOnce(new Error('UNAVAILABLE'));

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
    });

    await expect(repo.loadBySlug('alpha')).resolves.toBeUndefined();
    expect(repo.getDetailStatus('alpha')).toBe('error');

    const recovered = await repo.retryBySlug('alpha');
    expect(recovered).toMatchObject({ slug: 'alpha', name: 'Alpha Static' });
    expect(repo.getDetailStatus('alpha')).toBe('loaded');
  });

  it('commits listError and detail error when Firestore fails and static fallback also rejects in firestore-first mode', async () => {
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValue(new Error('FallbackChunkFailed'));
    getDocsMock.mockRejectedValueOnce(new Error('UNAVAILABLE'));
    getDocMock.mockRejectedValueOnce(new Error('UNAVAILABLE'));

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'firestore-first',
    });

    await expect(repo.loadList()).resolves.toEqual([]);
    expect(repo.listError()).toBe(true);

    await expect(repo.loadBySlug('alpha')).resolves.toBeUndefined();
    expect(repo.getDetailStatus('alpha')).toBe('error');
  });

  it('keeps listError true and sets isLoadingList true while retryList is in flight', async () => {
    let resolveStatic!: (items: readonly RepoItem[]) => void;
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockImplementationOnce(
        () =>
          new Promise<readonly RepoItem[]>((resolve) => {
            resolveStatic = resolve;
          }),
      );

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
    });

    await repo.loadList();
    expect(repo.listError()).toBe(true);
    expect(repo.isLoadingList()).toBe(false);

    const retryPromise = repo.retryList();
    expect(repo.isLoadingList()).toBe(true);
    expect(repo.listError()).toBe(true);

    resolveStatic(STATIC_ITEMS);
    const items = await retryPromise;
    expect(items).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(repo.isLoadingList()).toBe(false);
    expect(repo.listError()).toBe(false);
  });

  it('commits listError when static-first chunk fails and Firestore offline cache resolves with an empty snapshot', async () => {
    const loadStaticFallback = vi
      .fn<() => Promise<readonly RepoItem[]>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(STATIC_ITEMS);
    getDocsMock.mockResolvedValueOnce({
      docs: [],
      metadata: { fromCache: true },
    });

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
    });

    await expect(repo.loadList()).resolves.toEqual([]);
    expect(repo.listError()).toBe(true);

    // Subsequent passive loadList() preserves hydrated/active error state until explicit retryList().
    await expect(repo.loadList()).resolves.toEqual([]);
    expect(repo.listError()).toBe(true);
    expect(loadStaticFallback).toHaveBeenCalledTimes(1);

    const recovered = await repo.retryList();
    expect(recovered).toEqual([{ slug: 'alpha', name: 'Alpha Static' }]);
    expect(repo.listError()).toBe(false);
    expect(loadStaticFallback).toHaveBeenCalledTimes(2);
  });

  it('prunes duplicate list summaries and applies projectTransferDetail in TransferState on SSR without extra browser Firestore reads', async () => {
    const transferState = new TransferState();
    const listKey = makeStateKey<RepoSummary[]>('terraco:firestore:widgets:list');
    const detailKey = makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:alpha');

    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([
        { slug: 'alpha', name: 'Alpha Live', published: true, order: 1 },
        { slug: 'beta', name: 'Beta Live', published: true, order: 2 },
      ]),
      loadBySlug: vi.fn().mockResolvedValue({
        slug: 'alpha',
        name: 'Alpha Live',
        published: true,
        order: 1,
      }),
    };

    const serverRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      projectTransferDetail: (item) => {
        const projected: RepoItem = { ...item };
        delete projected.published;
        delete projected.order;
        return projected;
      },
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    await serverRepo.loadList();
    await serverRepo.loadBySlug('alpha');

    // List TransferState excludes 'alpha' because 'alpha' is already serialized as detail.
    expect(transferState.get(listKey, [])).toEqual([{ slug: 'beta', name: 'Beta Live' }]);
    // Detail TransferState omits stripped metadata fields.
    const serializedDetail = transferState.get(detailKey, null);
    expect(serializedDetail).toEqual({ slug: 'alpha', name: 'Alpha Live' });
    expect(serializedDetail?.order).toBeUndefined();
    expect(serializedDetail?.published).toBeUndefined();

    // Browser hydration resolves detail and upserts summary with 0 Firestore reads.
    const getFirestoreMock = vi.fn().mockResolvedValue({});
    const browserRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState,
      firebase: { getFirestore: getFirestoreMock } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const hydrated = await browserRepo.loadBySlug('alpha');
    expect(hydrated).toEqual({ slug: 'alpha', name: 'Alpha Live' });
    expect(browserRepo.items().map((item) => item.slug)).toEqual(['beta', 'alpha']);
    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(getDocMock).not.toHaveBeenCalled();
  });

  it('merges missing static fallback fields on SSR loadBySlug, preserves present Firestore values, and caches static fallback loads', async () => {
    const transferState = new TransferState();
    const alphaKey = makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:alpha');
    const betaKey = makeStateKey<RepoItem | null>('terraco:firestore:widgets:detail:beta');

    const loadStaticFallback = vi.fn().mockResolvedValue([
      {
        slug: 'alpha',
        name: 'Alpha Static',
        published: true,
        order: 1,
        ogImage: '/images/og/alpha.jpg',
        ogImageWidth: 1200,
        ogImageHeight: 630,
      },
      {
        slug: 'beta',
        name: 'Beta Static',
        published: true,
        order: 2,
        ogImage: '/images/og/beta.jpg',
        ogImageWidth: 1200,
        ogImageHeight: 630,
      },
    ]);

    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi
        .fn()
        .mockResolvedValueOnce({
          slug: 'alpha',
          name: 'Alpha Live',
          published: true,
          order: 1,
        })
        .mockResolvedValueOnce({
          slug: 'beta',
          name: 'Beta Live',
          published: true,
          order: 2,
          ogImage: 'https://cdn.example.com/beta-live.jpg',
          ogImageWidth: 1600,
          ogImageHeight: 900,
        }),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback,
      browserReadPolicy: 'static-first',
      mergeStaticFallback: (remote, fallback) => ({
        ...remote,
        ogImage: remote.ogImage?.trim() || fallback.ogImage,
        ogImageWidth: remote.ogImageWidth ?? fallback.ogImageWidth,
        ogImageHeight: remote.ogImageHeight ?? fallback.ogImageHeight,
      }),
    });

    const alpha = await repo.loadBySlug('alpha');
    expect(alpha).toMatchObject({
      slug: 'alpha',
      name: 'Alpha Live',
      ogImage: '/images/og/alpha.jpg',
      ogImageWidth: 1200,
      ogImageHeight: 630,
    });
    expect(transferState.get(alphaKey, null)).toMatchObject({
      ogImage: '/images/og/alpha.jpg',
      ogImageWidth: 1200,
      ogImageHeight: 630,
    });

    const beta = await repo.loadBySlug('beta');
    expect(beta).toMatchObject({
      slug: 'beta',
      name: 'Beta Live',
      ogImage: 'https://cdn.example.com/beta-live.jpg',
      ogImageWidth: 1600,
      ogImageHeight: 900,
    });
    expect(transferState.get(betaKey, null)).toMatchObject({
      ogImage: 'https://cdn.example.com/beta-live.jpg',
      ogImageWidth: 1600,
      ogImageHeight: 900,
    });

    expect(loadStaticFallback).toHaveBeenCalledTimes(1);
  });

  it('invokes optional mergeStaticDefaults on SSR and browser detail reads while leaving opt-out callers untouched', async () => {
    const staticWithDefaults: RepoItem[] = [
      { slug: 'alpha', name: 'Alpha Static', tags: ['static-tag'], published: true, order: 1 },
    ];
    const mergeStaticDefaults = vi.fn((item: RepoItem, staticItem: RepoItem): RepoItem => ({
      ...item,
      tags: item.tags?.length ? item.tags : staticItem.tags,
    }));

    // 1. SSR detail read merges missing defaults when hook is configured.
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue({
        slug: 'alpha',
        name: 'Alpha Live SSR',
        published: true,
      }),
    };
    const ssrRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      mergeStaticDefaults,
      loadStaticFallback: async () => staticWithDefaults,
      browserReadPolicy: 'static-first',
    });

    const ssrItem = await ssrRepo.loadBySlug('alpha');
    expect(ssrItem).toMatchObject({
      slug: 'alpha',
      name: 'Alpha Live SSR',
      tags: ['static-tag'],
    });
    expect(mergeStaticDefaults).toHaveBeenCalledTimes(1);

    // 2. Opt-out callers do not load static fallback on SSR detail hit.
    const optOutLoadStatic = vi.fn().mockResolvedValue(staticWithDefaults);
    const optOutRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: optOutLoadStatic,
      browserReadPolicy: 'static-first',
    });

    const optOutItem = await optOutRepo.loadBySlug('alpha');
    expect(optOutItem?.tags).toBeUndefined();
    expect(optOutLoadStatic).not.toHaveBeenCalled();

    // 3. Browser single-doc and batch Firestore reads invoke mergeStaticDefaults.
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      id: 'alpha',
      data: () => ({ slug: 'alpha', name: 'Alpha Browser Single', published: true }),
    });
    const browserSingleRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      mergeStaticDefaults,
      loadStaticFallback: async () => staticWithDefaults,
      browserReadPolicy: 'firestore-first',
    });

    const browserSingle = await browserSingleRepo.loadBySlug('alpha');
    expect(browserSingle).toMatchObject({
      slug: 'alpha',
      name: 'Alpha Browser Single',
      tags: ['static-tag'],
    });

    getDocsMock.mockResolvedValueOnce({
      docs: [
        {
          id: 'alpha',
          data: () => ({ slug: 'alpha', name: 'Alpha Browser Batch', published: true }),
        },
      ],
    });
    const browserBatchRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue({}) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      mergeStaticDefaults,
      loadStaticFallback: async () => staticWithDefaults,
      browserReadPolicy: 'firestore-first',
    });

    const browserBatch = await browserBatchRepo.loadBySlugs(['alpha']);
    expect(browserBatch).toEqual([
      expect.objectContaining({
        slug: 'alpha',
        name: 'Alpha Browser Batch',
        tags: ['static-tag'],
      }),
    ]);
    expect(mergeStaticDefaults).toHaveBeenCalledTimes(3);
  });

  it('returns the Firestore item unchanged if static fallback fails while merging defaults', async () => {
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue({
        slug: 'alpha',
        name: 'Alpha Live',
        published: true,
      }),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      mergeStaticDefaults: (item, staticItem) => ({ ...item, tags: staticItem.tags }),
      loadStaticFallback: async () => {
        throw new Error('Static chunk unavailable');
      },
      browserReadPolicy: 'static-first',
    });

    const resolved = await repo.loadBySlug('alpha');
    expect(resolved).toMatchObject({ slug: 'alpha', name: 'Alpha Live' });
    expect(resolved?.tags).toBeUndefined();
  });

  it('deduplicates concurrent loadList() and loadBySlug() requests', async () => {
    let resolveList!: (items: RepoItem[]) => void;
    let resolveDetail!: (item: RepoItem | undefined) => void;

    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn(
        () =>
          new Promise<RepoItem[]>((resolve) => {
            resolveList = resolve;
          }),
      ),
      loadBySlug: vi.fn(
        () =>
          new Promise<RepoItem | undefined>((resolve) => {
            resolveDetail = resolve;
          }),
      ),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const listP1 = repo.loadList();
    const listP2 = repo.loadList();
    const detailP1 = repo.loadBySlug('alpha');
    const detailP2 = repo.loadBySlug('alpha');

    resolveList([
      { slug: 'alpha', name: 'Alpha Live', details: 'Live', published: true, order: 0 },
    ]);
    resolveDetail({
      slug: 'alpha',
      name: 'Alpha Live',
      details: 'Live',
      published: true,
      order: 0,
    });

    const [list1, list2, detail1, detail2] = await Promise.all([
      listP1,
      listP2,
      detailP1,
      detailP2,
    ]);

    expect(serverReader.loadList).toHaveBeenCalledTimes(1);
    expect(serverReader.loadBySlug).toHaveBeenCalledTimes(1);
    expect(list1).toEqual([{ slug: 'alpha', name: 'Alpha Live' }]);
    expect(list2).toEqual(list1);
    expect(detail1?.name).toBe('Alpha Live');
    expect(detail2).toEqual(detail1);
  });

  it('hydrates detail from TransferState on browser and upserts summary into items signal', async () => {
    const transferState = new TransferState();
    transferState.set(DETAIL_STATE_KEY, {
      slug: 'alpha',
      name: 'Alpha SSR',
      details: 'Hydrated details',
      published: true,
    });

    const getFirestore = vi.fn().mockResolvedValue(null);
    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState,
      firebase: { getFirestore } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const item = await repo.loadBySlug('alpha');

    expect(item?.name).toBe('Alpha SSR');
    expect(repo.getBySlug('alpha')?.details).toBe('Hydrated details');
    expect(repo.items()).toEqual([{ slug: 'alpha', name: 'Alpha SSR' }]);
    expect(transferState.hasKey(DETAIL_STATE_KEY)).toBe(false);
    expect(getFirestore).not.toHaveBeenCalled();
  });

  it('respects browserReadPolicy: static-first vs firestore-first on browser', async () => {
    const staticFirstFirestore = vi.fn().mockResolvedValue(null);
    const staticFirstRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: staticFirstFirestore } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    const staticList = await staticFirstRepo.loadList();
    expect(staticList).toHaveLength(2);
    expect(staticFirstFirestore).not.toHaveBeenCalled();

    const firestoreFirstMock = vi.fn().mockResolvedValue(null);
    const firestoreFirstRepo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: firestoreFirstMock } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const fallbackList = await firestoreFirstRepo.loadList();
    expect(fallbackList).toHaveLength(2);
    expect(firestoreFirstMock).toHaveBeenCalledTimes(1);
  });

  it('applies normalizeSlug consistently across loadBySlug and getBySlug', async () => {
    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'static-first',
    });

    const loaded = await repo.loadBySlug('ALPHA');
    expect(loaded?.slug).toBe('alpha');
    expect(repo.getBySlug('Alpha')?.slug).toBe('alpha');
  });

  it('falls back to static catalog on server timeout and stores summaries in TransferState', async () => {
    vi.useFakeTimers();
    const transferState = new TransferState();
    const serverReader: ServerCatalogReader<RepoItem> = {
      loadList: vi.fn(() => new Promise<RepoItem[]>(() => undefined)),
      loadBySlug: vi.fn(() => new Promise<RepoItem | undefined>(() => undefined)),
    };

    const repo = new FirestoreCatalogRepository<RepoItem, RepoSummary>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => MULTI_STATIC_ITEMS,
      browserReadPolicy: 'firestore-first',
    });

    const pending = repo.loadList();
    await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS);
    const items = await pending;

    expect(items).toEqual([
      { slug: 'alpha', name: 'Alpha Static' },
      { slug: 'beta', name: 'Beta Static' },
    ]);
    expect(transferState.get(LIST_STATE_KEY, [])).toEqual(items);
    expect(repo.isLoadingList()).toBe(false);
  });
});
