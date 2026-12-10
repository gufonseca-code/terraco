import { TransferState, makeStateKey } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { collectionMock, docMock, getDocMock, getDocsMock, orderByMock, queryMock, whereMock } =
  vi.hoisted(() => ({
    collectionMock: vi.fn((_db: unknown, name: string) => ({ __collection: name })),
    docMock: vi.fn((_db: unknown, name: string, slug: string) => ({ __collection: name, slug })),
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
});
