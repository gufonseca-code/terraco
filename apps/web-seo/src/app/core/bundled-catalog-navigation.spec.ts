import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type ResolveFn,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import { vi } from 'vitest';
import { routes } from '../app.routes';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import {
  LancamentosService,
  SERVER_LAUNCHES_READER,
  type ServerLaunchesReader,
} from './lancamentos.service';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<Lancamento[]>('terraco:firestore:launches:list');
const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroGuide[]>('terraco:firestore:bairros:list');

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

function createRouteSnapshot(slug = ''): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap(slug ? { slug } : {}),
  } as ActivatedRouteSnapshot;
}

const dummyRouterState = {} as RouterStateSnapshot;

describe('Bundled-first catalog navigation (LancamentosService & BairrosService)', () => {
  const fakeDb = { __type: 'firestore' };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  describe('Browser navigation without TransferState', () => {
    it('LancamentosService.loadLancamentos resolves bundled LANCAMENTOS without calling FirebaseService.getFirestore', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      const items = await service.loadLancamentos();
      const expectedSlugs = LANCAMENTOS.filter((l) => l.published !== false).map((l) => l.slug);

      expect(items.map((l) => l.slug)).toEqual(expectedSlugs);
      expect(service.lancamentos().map((l) => l.slug)).toEqual(expectedSlugs);
      expect(getFirestoreSpy).not.toHaveBeenCalled();
      expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
    });

    it('LancamentosService.loadBySlug("prime-view") resolves bundled data and commits to signal without calling FirebaseService.getFirestore', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      const loadPromise = service.loadBySlug('prime-view');
      // Synchronously committed before awaiting so browser resolvers can read getBySlug immediately.
      expect(service.getBySlug('prime-view')?.slug).toBe('prime-view');

      const result = await loadPromise;
      expect(result?.slug).toBe('prime-view');
      expect(service.lancamentos().some((l) => l.slug === 'prime-view')).toBe(true);
      expect(getFirestoreSpy).not.toHaveBeenCalled();
      expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
    });

    it('BairrosService.loadBairros resolves bundled BAIRROS_BH without calling FirebaseService.getFirestore in the background', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(BairrosService);
      const items = await service.loadBairros();
      await Promise.resolve();

      const expectedSlugs = BAIRROS_BH.filter((b) => b.published !== false).map((b) => b.slug);
      expect(items.map((b) => b.slug)).toEqual(expectedSlugs);
      expect(service.bairros().map((b) => b.slug)).toEqual(expectedSlugs);
      expect(getFirestoreSpy).not.toHaveBeenCalled();
      expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
    });

    it('BairrosService.loadBySlug("estoril") resolves synchronously from bundled data and never calls FirebaseService.getFirestore', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(BairrosService);
      const loadPromise = service.loadBySlug('estoril');
      expect(service.bairros().some((b) => b.slug === 'estoril')).toBe(true);
      expect(service.getBySlug('estoril')?.slug).toBe('estoril');

      const result = await loadPromise;
      await Promise.resolve();

      expect(result?.slug).toBe('estoril');
      expect(getFirestoreSpy).not.toHaveBeenCalled();
      expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
    });

    it('falls back to Firestore for unbundled launch slugs and returns undefined when absent', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);
      firestoreMocks.getDoc
        .mockResolvedValueOnce({
          exists: () => true,
          id: 'unbundled-launch',
          data: () => ({
            ...LANCAMENTOS[0],
            slug: 'unbundled-launch',
            nome: 'Unbundled Launch',
            published: true,
          }),
        })
        .mockResolvedValueOnce({
          exists: () => false,
        });

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      // Even after bundled list is loaded, unbundled slugs still fall back to Firestore.
      await service.loadLancamentos();
      expect(getFirestoreSpy).not.toHaveBeenCalled();

      const found = await service.loadBySlug('unbundled-launch');
      expect(found?.slug).toBe('unbundled-launch');
      expect(getFirestoreSpy).toHaveBeenCalledTimes(1);

      const missing = await service.loadBySlug('unbundled-slug');
      expect(missing).toBeUndefined();
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
    });

    it('falls back to Firestore for unbundled bairro slugs and returns undefined when absent', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);
      firestoreMocks.getDoc
        .mockResolvedValueOnce({
          exists: () => true,
          id: 'unbundled-bairro',
          data: () => ({
            ...BAIRROS_BH[0],
            slug: 'unbundled-bairro',
            nome: 'Unbundled Bairro',
            published: true,
          }),
        })
        .mockResolvedValueOnce({
          exists: () => false,
        });

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(BairrosService);
      // Even after bundled list is loaded, unbundled slugs still fall back to Firestore.
      await service.loadBairros();
      expect(getFirestoreSpy).not.toHaveBeenCalled();

      const found = await service.loadBySlug('unbundled-bairro');
      expect(found?.slug).toBe('unbundled-bairro');
      expect(getFirestoreSpy).toHaveBeenCalledTimes(1);

      const missing = await service.loadBySlug('unbundled-slug');
      expect(missing).toBeUndefined();
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
    });

    it('regression: cross-section SPA route resolvers for known catalog entries never call FirebaseService.getFirestore', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: new TransferState() },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const homeRoute = routes.find((r) => r.path === '')!;
      const lancamentosRoute = routes.find((r) => r.path === 'lancamentos')!;
      const launchDetailRoute = routes.find((r) => r.path === 'lancamentos/:slug')!;
      const bairrosRoute = routes.find((r) => r.path === 'bairros')!;
      const bairroDetailRoute = routes.find((r) => r.path === 'bairros/:slug')!;

      const emptySnap = createRouteSnapshot();
      const primeViewSnap = createRouteSnapshot('prime-view');
      const estorilSnap = createRouteSnapshot('estoril');

      TestBed.runInInjectionContext(() => {
        // / -> /bairros -> /bairros/estoril -> /lancamentos -> /lancamentos/prime-view
        (homeRoute.resolve!['lancamentos'] as ResolveFn<Lancamento[]>)(emptySnap, dummyRouterState);
        (bairrosRoute.resolve!['lancamentos'] as ResolveFn<Lancamento[]>)(
          emptySnap,
          dummyRouterState,
        );
        (bairrosRoute.resolve!['bairros'] as ResolveFn<BairroGuide[]>)(emptySnap, dummyRouterState);
        (bairroDetailRoute.resolve!['lancamentos'] as ResolveFn<Lancamento[]>)(
          estorilSnap,
          dummyRouterState,
        );
        (bairroDetailRoute.resolve!['bairros'] as ResolveFn<BairroGuide[]>)(
          estorilSnap,
          dummyRouterState,
        );
        const estoril = (
          bairroDetailRoute.resolve!['bairro'] as ResolveFn<BairroGuide | undefined>
        )(estorilSnap, dummyRouterState);
        expect((estoril as BairroGuide | undefined)?.slug).toBe('estoril');

        (lancamentosRoute.resolve!['lancamentos'] as ResolveFn<Lancamento[]>)(
          emptySnap,
          dummyRouterState,
        );
        (lancamentosRoute.resolve!['bairros'] as ResolveFn<BairroGuide[]>)(
          emptySnap,
          dummyRouterState,
        );
        const primeView = (
          launchDetailRoute.resolve!['lancamento'] as ResolveFn<Lancamento | undefined>
        )(primeViewSnap, dummyRouterState);
        expect((primeView as Lancamento | undefined)?.slug).toBe('prime-view');
      });

      await Promise.resolve();
      expect(getFirestoreSpy).not.toHaveBeenCalled();
      expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
      expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
    });
  });

  describe('Server-side rendering (isPlatformServer)', () => {
    it('LancamentosService reads live data via SERVER_LAUNCHES_READER, merges with static data, and writes TransferState', async () => {
      const remoteLaunch: Lancamento = {
        ...LANCAMENTOS[0],
        slug: 'cms-live-launch',
        nome: 'CMS Live Launch',
        order: 99,
      };
      const serverReader: ServerLaunchesReader = {
        loadList: vi.fn().mockResolvedValue([remoteLaunch]),
        loadBySlug: vi.fn().mockResolvedValue(remoteLaunch),
      };
      const transferState = new TransferState();

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: transferState },
          { provide: SERVER_LAUNCHES_READER, useValue: serverReader },
          { provide: FirebaseService, useValue: { getFirestore: vi.fn().mockResolvedValue(null) } },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      const items = await service.loadLancamentos();

      expect(serverReader.loadList).toHaveBeenCalledTimes(1);
      expect(items.some((l) => l.slug === 'cms-live-launch')).toBe(true);
      expect(items.some((l) => l.slug === LANCAMENTOS[0].slug)).toBe(true);
      expect(transferState.hasKey(LAUNCHES_LIST_STATE_KEY)).toBe(true);
    });

    it('BairrosService reads live data via FirebaseService.getFirestore, merges with static data, and writes TransferState', async () => {
      const getFirestoreSpy = vi.fn().mockResolvedValue(fakeDb);
      firestoreMocks.getDocs.mockResolvedValueOnce({
        docs: [
          {
            id: 'cms-live-bairro',
            data: () => ({
              ...BAIRROS_BH[0],
              slug: 'cms-live-bairro',
              nome: 'CMS Live Bairro',
              published: true,
              order: 99,
            }),
          },
        ],
      });
      const transferState = new TransferState();

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: transferState },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreSpy } },
        ],
      });

      const service = TestBed.inject(BairrosService);
      const items = await service.loadBairros();

      expect(getFirestoreSpy).toHaveBeenCalledTimes(1);
      expect(items.some((b) => b.slug === 'cms-live-bairro')).toBe(true);
      expect(items.some((b) => b.slug === BAIRROS_BH[0].slug)).toBe(true);
      expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    });
  });
});
