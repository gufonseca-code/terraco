import { TransferState, makeStateKey } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  collectionMock,
  docMock,
  getDocMock,
  getDocsMock,
  limitMock,
  orderByMock,
  queryMock,
  whereMock,
} = vi.hoisted(() => ({
  collectionMock: vi.fn((_db: unknown, name: string) => ({ __collection: name })),
  docMock: vi.fn((_db: unknown, name: string, slug: string) => ({ __collection: name, slug })),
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
  published?: boolean;
  order?: number;
}

interface RepoSummary {
  slug: string;
  name: string;
}

const STATIC_ITEMS: RepoItem[] = [
  { slug: 'alpha', name: 'Alpha Static', published: true, order: 1 },
];

function toSummary(item: RepoItem | RepoSummary): RepoSummary {
  return { slug: item.slug, name: item.name };
}

function normalize(slug: string, raw: Record<string, unknown>): RepoItem {
  return {
    slug: typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug,
    name: typeof raw['name'] === 'string' ? raw['name'] : '',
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
});
