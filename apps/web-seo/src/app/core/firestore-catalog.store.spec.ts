import { TransferState, makeStateKey, signal } from '@angular/core';
import { vi } from 'vitest';
import {
  type CatalogFirebaseClient,
  type CatalogRecord,
  type CatalogServerReader,
  FirestoreCatalogStore,
} from './firestore-catalog.store';

interface TestCatalogItem extends CatalogRecord {
  name: string;
}

const LIST_KEY = makeStateKey<TestCatalogItem[]>('terraco:test:items:list');
const DETAIL_PREFIX = 'terraco:test:items:detail:';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((_db: unknown, name: string) => ({ __type: 'collection', name })),
  doc: vi.fn((_db: unknown, name: string, slug: string) => ({ __type: 'doc', name, slug })),
  where: vi.fn((field: string, op: string, value: unknown) => ({
    __type: 'where',
    field,
    op,
    value,
  })),
  orderBy: vi.fn((field: string, direction: string) => ({ __type: 'orderBy', field, direction })),
  query: vi.fn((target: unknown, ...constraints: unknown[]) => ({
    __type: 'query',
    target,
    constraints,
  })),
  getDocs: vi.fn(),
  getDoc: vi.fn(),
}));

vi.mock('firebase/firestore', () => firestoreMocks);

const STATIC_ITEMS: TestCatalogItem[] = [
  { slug: 'alpha', name: 'Static Alpha', order: 2, published: true },
  { slug: 'beta', name: 'Static Beta', order: 1, published: true },
  { slug: 'draft', name: 'Static Draft', order: 0, published: false },
];

function normalizeTestItem(slug: string, raw: Record<string, unknown>): TestCatalogItem {
  return {
    slug: typeof raw['slug'] === 'string' && raw['slug'] ? raw['slug'] : slug,
    name: typeof raw['name'] === 'string' ? raw['name'] : slug,
    ...(typeof raw['published'] === 'boolean' ? { published: raw['published'] } : {}),
    ...(typeof raw['order'] === 'number' ? { order: raw['order'] } : {}),
  };
}

describe('FirestoreCatalogStore', () => {
  const fakeDb = { __type: 'firestore' };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createStore(
    overrides: {
      platformId?: 'browser' | 'server';
      transferState?: TransferState;
      firebase?: CatalogFirebaseClient;
      initialData?: readonly TestCatalogItem[];
      normalizeSlug?: (slug: string) => string;
      serverReader?: CatalogServerReader<TestCatalogItem> | null;
      browserStaleWhileRevalidate?: boolean;
      isLoadingList?: ReturnType<typeof signal<boolean>>;
      isLoadingDetail?: ReturnType<typeof signal<boolean>>;
      timeoutMs?: number;
    } = {},
  ) {
    return new FirestoreCatalogStore<TestCatalogItem>({
      platformId: overrides.platformId ?? 'browser',
      transferState: overrides.transferState ?? new TransferState(),
      firebase: overrides.firebase ?? {
        getFirestore: vi.fn().mockResolvedValue(fakeDb),
        canDistinguishPermissionDenied: true,
      },
      collectionName: 'test-items',
      listStateKey: LIST_KEY,
      detailStateKeyPrefix: DETAIL_PREFIX,
      initialData: overrides.initialData ?? STATIC_ITEMS,
      normalizeDoc: normalizeTestItem,
      normalizeSlug: overrides.normalizeSlug,
      serverReader: overrides.serverReader,
      browserStaleWhileRevalidate: overrides.browserStaleWhileRevalidate,
      isLoadingList: overrides.isLoadingList,
      isLoadingDetail: overrides.isLoadingDetail,
      timeoutMs: overrides.timeoutMs,
    });
  }

  describe('TransferState hydration (zero Firestore reads)', () => {
    it('hydrates list in constructor from browser TransferState without Firestore reads and keeps detailCache decoupled', async () => {
      const transferState = new TransferState();
      const ssrItems: TestCatalogItem[] = [
        { slug: 'ssr-item', name: 'SSR Item', order: 1, published: true },
      ];
      transferState.set(LIST_KEY, ssrItems);
      const getFirestore = vi.fn().mockResolvedValue(fakeDb);

      const store = createStore({
        platformId: 'browser',
        transferState,
        firebase: { getFirestore },
      });

      expect(store.items()).toEqual(ssrItems);
      expect(transferState.hasKey(LIST_KEY)).toBe(false);
      expect(store.hasCachedDetail('ssr-item')).toBe(false);
      await expect(store.loadList()).resolves.toEqual(ssrItems);
      expect(getFirestore).not.toHaveBeenCalled();
      expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
      expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
    });

    it('projects list summaries via toSummary and preserves full records via loadFullList without mutating TransferState', async () => {
      interface TestSummary {
        slug: string;
        name: string;
      }

      const summaryListKey = makeStateKey<TestSummary[]>('terraco:test:summaries:list');
      const transferState = new TransferState();
      const store = new FirestoreCatalogStore<TestCatalogItem, TestSummary>({
        platformId: 'server',
        transferState,
        firebase: { getFirestore: vi.fn().mockResolvedValue(null) },
        collectionName: 'test-items',
        listStateKey: summaryListKey,
        detailStateKeyPrefix: DETAIL_PREFIX,
        initialData: STATIC_ITEMS,
        normalizeDoc: normalizeTestItem,
        toSummary: ({ slug, name }) => ({ slug, name }),
      });

      const full = await store.loadFullList();
      expect(full.map((i) => i.order)).toEqual([2, 1]);
      expect(transferState.hasKey(summaryListKey)).toBe(false);
      expect(store.items()).toEqual([]);

      const summaries = await store.loadList();
      expect(summaries).toEqual([
        { slug: 'alpha', name: 'Static Alpha' },
        { slug: 'beta', name: 'Static Beta' },
      ]);
      expect(transferState.get(summaryListKey, [])).toEqual(summaries);
    });

    it('does not lock listLoaded when TransferState contains an empty list', async () => {
      const transferState = new TransferState();
      transferState.set(LIST_KEY, []);
      const getFirestore = vi.fn().mockResolvedValue(fakeDb);

      const store = createStore({
        platformId: 'browser',
        transferState,
        firebase: { getFirestore },
      });

      expect(store.items()).toEqual([]);
      const items = await store.loadList();
      expect(items.map((i) => i.slug)).toEqual(['alpha', 'beta']);
      expect(getFirestore).not.toHaveBeenCalled();
    });

    it('hydrates single detail from browser TransferState and upserts into items signal', async () => {
      const transferState = new TransferState();
      const detailKey = makeStateKey<TestCatalogItem | null>(`${DETAIL_PREFIX}ssr-only`);
      const ssrDetail: TestCatalogItem = {
        slug: 'ssr-only',
        name: 'SSR Detail',
        order: 5,
        published: true,
      };
      transferState.set(detailKey, ssrDetail);
      const getFirestore = vi.fn().mockResolvedValue(fakeDb);

      const store = createStore({
        platformId: 'browser',
        transferState,
        firebase: { getFirestore },
      });

      const result = await store.loadBySlug('ssr-only');
      expect(result).toEqual(ssrDetail);
      expect(transferState.hasKey(detailKey)).toBe(false);
      expect(store.items()).toEqual([ssrDetail]);
      expect(store.getBySlug('ssr-only')).toEqual(ssrDetail);
      expect(getFirestore).not.toHaveBeenCalled();
    });
  });

  describe('In-flight request coalescing', () => {
    it('coalesces concurrent loadList calls into a single Firestore read', async () => {
      let resolveDocs!: (value: { docs: unknown[] }) => void;
      firestoreMocks.getDocs.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveDocs = resolve;
        }),
      );
      const isLoadingList = signal(false);

      const store = createStore({
        platformId: 'server',
        isLoadingList,
      });

      const p1 = store.loadList();
      const p2 = store.loadList();

      resolveDocs({
        docs: [
          {
            id: 'remote-1',
            data: () => ({ slug: 'remote-1', name: 'Remote 1', order: 3, published: true }),
          },
        ],
      });

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual(r2);
      expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(1);
      expect(isLoadingList()).toBe(false);
    });

    it('coalesces concurrent loadBySlug calls for the same slug and tracks activeDetailLoads', async () => {
      let resolveDocA!: (value: unknown) => void;
      let resolveDocB!: (value: unknown) => void;
      firestoreMocks.getDoc
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveDocA = resolve;
          }),
        )
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveDocB = resolve;
          }),
        );
      const isLoadingDetail = signal(false);

      const store = createStore({
        platformId: 'browser',
        isLoadingDetail,
      });

      const a1 = store.loadBySlug('unbundled-a');
      const a2 = store.loadBySlug('unbundled-a');
      const b1 = store.loadBySlug('unbundled-b');
      expect(isLoadingDetail()).toBe(true);

      // Flush microtasks so both dynamic imports resolve and getDoc is called
      await new Promise((r) => setTimeout(r, 0));

      resolveDocA({
        exists: () => true,
        id: 'unbundled-a',
        data: () => ({ slug: 'unbundled-a', name: 'A', published: true }),
      });
      const [resA1, resA2] = await Promise.all([a1, a2]);
      expect(resA1?.slug).toBe('unbundled-a');
      expect(resA2?.slug).toBe('unbundled-a');
      // Still loading B!
      expect(isLoadingDetail()).toBe(true);

      resolveDocB({
        exists: () => true,
        id: 'unbundled-b',
        data: () => ({ slug: 'unbundled-b', name: 'B', published: true }),
      });
      const resB = await b1;
      expect(resB?.slug).toBe('unbundled-b');
      expect(isLoadingDetail()).toBe(false);
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
    });
  });

  describe('Composite-index fallback and static merge precedence', () => {
    it('falls back to published-only query, sorts in memory, and lets remote items override static items', async () => {
      firestoreMocks.getDocs
        .mockRejectedValueOnce(
          Object.assign(new Error('Index building'), { code: 'failed-precondition' }),
        )
        .mockResolvedValueOnce({
          docs: [
            {
              id: 'gamma',
              data: () => ({ slug: 'gamma', name: 'Remote Gamma', order: 10, published: true }),
            },
            {
              id: 'alpha',
              data: () => ({
                slug: 'alpha',
                name: 'Remote Alpha Override',
                order: 0,
                published: true,
              }),
            },
            {
              id: 'hidden',
              data: () => ({ slug: 'hidden', name: 'Hidden', order: 0, published: false }),
            },
          ],
        });

      const transferState = new TransferState();
      const store = createStore({ platformId: 'server', transferState });
      const items = await store.loadList();

      expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(2);
      expect(items.map((i) => i.slug)).toEqual(['alpha', 'beta', 'gamma']);
      expect(items[0].name).toBe('Remote Alpha Override');
      expect(transferState.hasKey(LIST_KEY)).toBe(true);
    });
  });

  describe('Browser stale-while-revalidate mode', () => {
    it('returns static list immediately in browser and refreshes from Firestore in background', async () => {
      let resolveDocs!: (value: { docs: unknown[] }) => void;
      firestoreMocks.getDocs.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveDocs = resolve;
        }),
      );

      const store = createStore({
        platformId: 'browser',
        browserStaleWhileRevalidate: true,
      });

      const immediate = await store.loadList();
      expect(immediate.map((i) => i.slug)).toEqual(['alpha', 'beta']);

      // Wait a tick for dynamic import('firebase/firestore') in background refresh
      await new Promise((r) => setTimeout(r, 0));
      resolveDocs({
        docs: [
          {
            id: 'alpha',
            data: () => ({ slug: 'alpha', name: 'Fresh Alpha', order: 1, published: true }),
          },
          {
            id: 'delta',
            data: () => ({ slug: 'delta', name: 'Fresh Delta', order: 5, published: true }),
          },
        ],
      });
      await new Promise((r) => setTimeout(r, 0));

      expect(store.items().find((i) => i.slug === 'alpha')?.name).toBe('Fresh Alpha');
      expect(store.items().some((i) => i.slug === 'delta')).toBe(true);
    });

    it('returns static detail immediately in browser and refreshes single doc in background', async () => {
      let resolveDoc!: (value: unknown) => void;
      firestoreMocks.getDoc.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveDoc = resolve;
        }),
      );
      const isLoadingDetail = signal(false);

      const store = createStore({
        platformId: 'browser',
        browserStaleWhileRevalidate: true,
        isLoadingDetail,
      });

      const immediate = await store.loadBySlug('alpha');
      expect(immediate?.name).toBe('Static Alpha');
      // Background refresh should not flash loading spinner
      expect(isLoadingDetail()).toBe(false);

      await new Promise((r) => setTimeout(r, 0));
      resolveDoc({
        exists: () => true,
        id: 'alpha',
        data: () => ({ slug: 'alpha', name: 'Updated Alpha', order: 2, published: true }),
      });
      await new Promise((r) => setTimeout(r, 0));

      expect(store.getBySlug('alpha')?.name).toBe('Updated Alpha');
    });
  });

  describe('Timeout, network error, and permission-denied handling', () => {
    it('falls back to initialData when list read times out', async () => {
      firestoreMocks.getDocs.mockReturnValue(new Promise(() => undefined));

      const store = createStore({
        platformId: 'server',
        timeoutMs: 10,
      });

      const items = await store.loadList();
      expect(items.map((i) => i.slug)).toEqual(['alpha', 'beta']);
    });

    it('does not cache null in detailCache on timeout or network error when no static fallback exists', async () => {
      firestoreMocks.getDoc
        .mockReturnValueOnce(new Promise(() => undefined))
        .mockResolvedValueOnce({
          exists: () => true,
          id: 'dynamic-slug',
          data: () => ({ slug: 'dynamic-slug', name: 'Recovered', published: true }),
        });

      const store = createStore({
        platformId: 'browser',
        timeoutMs: 10,
      });

      const firstAttempt = await store.loadBySlug('dynamic-slug');
      expect(firstAttempt).toBeUndefined();
      expect(store.hasCachedDetail('dynamic-slug')).toBe(false);

      // Retry succeeds because null was NOT cached!
      const secondAttempt = await store.loadBySlug('dynamic-slug');
      expect(secondAttempt?.name).toBe('Recovered');
      expect(store.hasCachedDetail('dynamic-slug')).toBe(true);
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
    });

    it('caches static fallback on timeout error when a static item exists', async () => {
      firestoreMocks.getDoc.mockReturnValueOnce(new Promise(() => undefined));

      const store = createStore({
        platformId: 'server',
        timeoutMs: 10,
      });

      const result = await store.loadBySlug('alpha');
      expect(result?.name).toBe('Static Alpha');
      expect(store.hasCachedDetail('alpha')).toBe(true);
    });

    it('caches null on permission-denied when canDistinguishPermissionDenied is true', async () => {
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Permission denied'), { code: 'permission-denied' }),
      );

      const store = createStore({
        platformId: 'server',
        firebase: {
          getFirestore: vi.fn().mockResolvedValue(fakeDb),
          canDistinguishPermissionDenied: true,
        },
      });

      const result = await store.loadBySlug('alpha');
      expect(result).toBeUndefined();
      expect(store.hasCachedDetail('alpha')).toBe(true);
      expect(store.getBySlug('alpha')).toBeUndefined();
    });
  });

  describe('Server reader and slug normalization', () => {
    it('falls through to Web SDK when serverReader rejects on server', async () => {
      const serverReader: CatalogServerReader<TestCatalogItem> = {
        loadList: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
        loadBySlug: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
      };
      firestoreMocks.getDocs.mockResolvedValueOnce({
        docs: [
          {
            id: 'web-sdk-item',
            data: () => ({ slug: 'web-sdk-item', name: 'Web SDK Item', order: 3, published: true }),
          },
        ],
      });

      const store = createStore({
        platformId: 'server',
        serverReader,
      });

      const items = await store.loadList();
      expect(serverReader.loadList).toHaveBeenCalledTimes(1);
      expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(1);
      expect(items.some((i) => i.slug === 'web-sdk-item')).toBe(true);
    });

    it('applies custom normalizeSlug consistently across loadBySlug and getBySlug', async () => {
      const store = createStore({
        platformId: 'browser',
        normalizeSlug: (slug) => slug.trim().toLowerCase(),
      });

      const result = await store.loadBySlug('  ALPHA  ');
      expect(result?.slug).toBe('alpha');
      expect(store.getBySlug('Alpha')?.slug).toBe('alpha');
      expect(store.hasCachedDetail(' ALPHA ')).toBe(true);
      expect(await store.loadBySlug('   ')).toBeUndefined();
    });
  });
});
