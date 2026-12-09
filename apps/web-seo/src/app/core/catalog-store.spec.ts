import { TransferState, makeStateKey } from '@angular/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogStore, type ServerCatalogReader } from './catalog-store';
import { type FirebaseService } from './firebase.service';
import { FIRESTORE_READ_TIMEOUT_MS } from './firestore.utils';

interface TestFullItem {
  slug: string;
  name: string;
  details: string;
  published?: boolean;
  order?: number;
}

interface TestSummaryItem {
  slug: string;
  name: string;
}

const LIST_STATE_KEY = makeStateKey<TestSummaryItem[]>('terraco:firestore:widgets:list');
const DETAIL_STATE_KEY = makeStateKey<TestFullItem | null>(
  'terraco:firestore:widgets:detail:alpha',
);

const STATIC_ITEMS: TestFullItem[] = [
  { slug: 'alpha', name: 'Alpha Static', details: 'Alpha details', published: true, order: 1 },
  { slug: 'beta', name: 'Beta Static', details: 'Beta details', published: true, order: 2 },
];

function toSummary(item: TestFullItem | TestSummaryItem): TestSummaryItem {
  return { slug: item.slug, name: item.name };
}

function normalize(slug: string, raw: Record<string, unknown>): TestFullItem {
  return {
    slug: typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug,
    name: typeof raw['name'] === 'string' ? raw['name'] : '',
    details: typeof raw['details'] === 'string' ? raw['details'] : '',
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
  };
}

describe('CatalogStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('deduplicates concurrent loadList() and loadBySlug() requests', async () => {
    let resolveList!: (items: TestFullItem[]) => void;
    let resolveDetail!: (item: TestFullItem | undefined) => void;

    const serverReader: ServerCatalogReader<TestFullItem> = {
      loadList: vi.fn(
        () =>
          new Promise<TestFullItem[]>((resolve) => {
            resolveList = resolve;
          }),
      ),
      loadBySlug: vi.fn(
        () =>
          new Promise<TestFullItem | undefined>((resolve) => {
            resolveDetail = resolve;
          }),
      ),
    };

    const store = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserStrategy: 'firestore-first',
    });

    const listP1 = store.loadList();
    const listP2 = store.loadList();
    const detailP1 = store.loadBySlug('alpha');
    const detailP2 = store.loadBySlug('alpha');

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
    const store = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState,
      firebase: { getFirestore } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserStrategy: 'firestore-first',
    });

    const item = await store.loadBySlug('alpha');

    expect(item?.name).toBe('Alpha SSR');
    expect(store.getBySlug('alpha')?.details).toBe('Hydrated details');
    expect(store.items()).toEqual([{ slug: 'alpha', name: 'Alpha SSR' }]);
    expect(transferState.hasKey(DETAIL_STATE_KEY)).toBe(false);
    expect(getFirestore).not.toHaveBeenCalled();
  });

  it('respects browserStrategy: static-first vs firestore-first on browser', async () => {
    const staticFirstFirestore = vi.fn().mockResolvedValue(null);
    const staticFirstStore = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: staticFirstFirestore } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserStrategy: 'static-first',
    });

    const staticList = await staticFirstStore.loadList();
    expect(staticList).toHaveLength(2);
    expect(staticFirstFirestore).not.toHaveBeenCalled();

    const firestoreFirstMock = vi.fn().mockResolvedValue(null);
    const firestoreFirstStore = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: firestoreFirstMock } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserStrategy: 'firestore-first',
    });

    const fallbackList = await firestoreFirstStore.loadList();
    expect(fallbackList).toHaveLength(2);
    expect(firestoreFirstMock).toHaveBeenCalledTimes(1);
  });

  it('applies normalizeSlug consistently across loadBySlug and getBySlug', async () => {
    const store = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'browser' as unknown as object,
      transferState: new TransferState(),
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader: null,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      normalizeSlug: (slug) => slug.toLowerCase(),
      browserStrategy: 'static-first',
    });

    const loaded = await store.loadBySlug('ALPHA');
    expect(loaded?.slug).toBe('alpha');
    expect(store.getBySlug('Alpha')?.slug).toBe('alpha');
  });

  it('falls back to static catalog on server timeout and stores summaries in TransferState', async () => {
    vi.useFakeTimers();
    const transferState = new TransferState();
    const serverReader: ServerCatalogReader<TestFullItem> = {
      loadList: vi.fn(() => new Promise<TestFullItem[]>(() => undefined)),
      loadBySlug: vi.fn(() => new Promise<TestFullItem | undefined>(() => undefined)),
    };

    const store = new CatalogStore<TestFullItem, TestSummaryItem>({
      collection: 'widgets',
      platformId: 'server' as unknown as object,
      transferState,
      firebase: { getFirestore: vi.fn().mockResolvedValue(null) } as unknown as FirebaseService,
      serverReader,
      normalize,
      toSummary,
      loadStaticFallback: async () => STATIC_ITEMS,
      browserStrategy: 'firestore-first',
    });

    const pending = store.loadList();
    await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS);
    const items = await pending;

    expect(items).toEqual([
      { slug: 'alpha', name: 'Alpha Static' },
      { slug: 'beta', name: 'Beta Static' },
    ]);
    expect(transferState.get(LIST_STATE_KEY, [])).toEqual(items);
    expect(store.isLoadingList()).toBe(false);
  });
});
