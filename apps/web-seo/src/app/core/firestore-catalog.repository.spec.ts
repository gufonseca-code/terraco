import { TransferState, makeStateKey } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  collectionMock,
  docMock,
  documentIdMock,
  getDocMock,
  getDocsMock,
  orderByMock,
  queryMock,
  whereMock,
} = vi.hoisted(() => ({
  collectionMock: vi.fn((_db: unknown, name: string) => ({ __collection: name })),
  docMock: vi.fn((_db: unknown, name: string, slug: string) => ({ __collection: name, slug })),
  documentIdMock: vi.fn(() => '__documentId__'),
  getDocMock: vi.fn(),
  getDocsMock: vi.fn(),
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
  orderBy: orderByMock,
  query: queryMock,
  where: whereMock,
}));

import { type FirebaseService } from './firebase.service';
import {
  FirestoreCatalogRepository,
  type ServerCatalogReader,
} from './firestore-catalog.repository';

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
      ],
    });
    expect(getDocsMock).toHaveBeenNthCalledWith(2, {
      __query: [{ __collection: 'widgets' }, { __where: ['published', '==', true] }],
    });
    expect(whereMock).toHaveBeenNthCalledWith(2, 'published', '==', true);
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
});
