import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type ResolveFn,
  type RouterStateSnapshot,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { vi } from 'vitest';
import { routes } from './app.routes';
import { PrimeViewLandingComponent } from './components/launches/prime-view-landing.component';
import { BAIRROS_BH, type BairroGuide, type BairroListSummary } from './core/bairros.data';
import { BairrosService } from './core/bairros.service';
import { FirebaseService } from './core/firebase.service';
import { LANCAMENTOS, type Lancamento, type LancamentoListSummary } from './core/lancamentos.data';
import { LancamentosService } from './core/lancamentos.service';
import { BairroDetailPageComponent } from './pages/bairro-detail.page';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<LancamentoListSummary[]>(
  'terraco:firestore:launches:list',
);
const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroListSummary[]>('terraco:firestore:bairros:list');
const PRIME_VIEW_DETAIL_STATE_KEY = makeStateKey<Lancamento | null>(
  'terraco:firestore:launches:detail:prime-view',
);
const ESTORIL_DETAIL_STATE_KEY = makeStateKey<BairroGuide | null>(
  'terraco:firestore:bairros:detail:estoril',
);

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

function createRouteSnapshot(slug: string): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap({ slug }),
  } as ActivatedRouteSnapshot;
}

const dummyRouterState = {} as RouterStateSnapshot;

describe('Detail route companion list resolvers', () => {
  const launchDetailRoute = routes.find((route) => route.path === 'lancamentos/:slug');
  const bairroDetailRoute = routes.find((route) => route.path === 'bairros/:slug');
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalScrollTo = HTMLElement.prototype.scrollTo;

  beforeAll(() => {
    if (!globalThis.IntersectionObserver) {
      globalThis.IntersectionObserver = class StubIntersectionObserver implements IntersectionObserver {
        readonly root = null;
        readonly rootMargin = '0px';
        readonly scrollMargin = '0px';
        readonly thresholds = [0];
        observe(): void {
          // noop
        }
        unobserve(): void {
          // noop
        }
        disconnect(): void {
          // noop
        }
        takeRecords(): IntersectionObserverEntry[] {
          return [];
        }
      };
    }
    if (!HTMLElement.prototype.scrollTo) {
      HTMLElement.prototype.scrollTo = () => {
        // noop
      };
    }
  });

  afterAll(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
    HTMLElement.prototype.scrollTo = originalScrollTo;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('attaches lancamentos and bairros list resolvers to both detail routes', () => {
    expect(launchDetailRoute?.resolve).toBeDefined();
    expect(Object.keys(launchDetailRoute?.resolve ?? {})).toEqual(
      expect.arrayContaining(['lancamentos', 'bairros', 'lancamento']),
    );

    expect(bairroDetailRoute?.resolve).toBeDefined();
    expect(Object.keys(bairroDetailRoute?.resolve ?? {})).toEqual(
      expect.arrayContaining(['lancamentos', 'bairros', 'bairro']),
    );
  });

  it('serializes both list TransferState keys on SSR and hydrates browser with zero duplicate Firestore reads for /lancamentos/:slug', async () => {
    const serverTransferState = new TransferState();

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: serverTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    const snapshot = createRouteSnapshot('prime-view');
    const resolveMap = launchDetailRoute!.resolve!;

    const [lancamentos, bairros, lancamento] = await TestBed.runInInjectionContext(() =>
      Promise.all([
        (resolveMap['lancamentos'] as ResolveFn<Lancamento[]>)(snapshot, dummyRouterState),
        (resolveMap['bairros'] as ResolveFn<BairroGuide[]>)(snapshot, dummyRouterState),
        (resolveMap['lancamento'] as ResolveFn<Lancamento | undefined>)(snapshot, dummyRouterState),
      ]),
    );

    expect((lancamentos as LancamentoListSummary[]).length).toBeGreaterThan(1);
    expect((bairros as BairroListSummary[]).length).toBeGreaterThan(1);
    expect((lancamento as Lancamento | undefined)?.slug).toBe('prime-view');
    expect(serverTransferState.hasKey(LAUNCHES_LIST_STATE_KEY)).toBe(true);
    expect(serverTransferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    expect(serverTransferState.hasKey(PRIME_VIEW_DETAIL_STATE_KEY)).toBe(true);

    // Simulate browser hydration using the serialized TransferState payload.
    const browserTransferState = new TransferState();
    browserTransferState.set(
      LAUNCHES_LIST_STATE_KEY,
      serverTransferState.get(LAUNCHES_LIST_STATE_KEY, []),
    );
    browserTransferState.set(
      BAIRROS_LIST_STATE_KEY,
      serverTransferState.get(BAIRROS_LIST_STATE_KEY, []),
    );
    browserTransferState.set(
      PRIME_VIEW_DETAIL_STATE_KEY,
      serverTransferState.get(PRIME_VIEW_DETAIL_STATE_KEY, null),
    );

    const getFirestoreSpy = vi.fn().mockResolvedValue({ __type: 'firestore' });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: browserTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: getFirestoreSpy },
        },
      ],
    });

    const lancamentosService = TestBed.inject(LancamentosService);
    const bairrosService = TestBed.inject(BairrosService);

    expect(lancamentosService.lancamentos().length).toBeGreaterThan(1);
    expect(bairrosService.bairros().length).toBeGreaterThan(1);

    const [browserLancamentos, browserBairros, browserLancamento] = TestBed.runInInjectionContext(
      () => [
        (resolveMap['lancamentos'] as ResolveFn<Lancamento[]>)(snapshot, dummyRouterState),
        (resolveMap['bairros'] as ResolveFn<BairroGuide[]>)(snapshot, dummyRouterState),
        (resolveMap['lancamento'] as ResolveFn<Lancamento | undefined>)(snapshot, dummyRouterState),
      ],
    );

    expect(Array.isArray(browserLancamentos)).toBe(true);
    expect(Array.isArray(browserBairros)).toBe(true);
    expect((browserLancamento as Lancamento | undefined)?.slug).toBe('prime-view');

    await Promise.resolve();
    expect(getFirestoreSpy).not.toHaveBeenCalled();
    expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
    expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
  });

  it('serializes both list TransferState keys on SSR and hydrates browser with zero duplicate Firestore reads for /bairros/:slug', async () => {
    const serverTransferState = new TransferState();

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: serverTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    const snapshot = createRouteSnapshot('estoril');
    const resolveMap = bairroDetailRoute!.resolve!;

    const [lancamentos, bairros, bairro] = await TestBed.runInInjectionContext(() =>
      Promise.all([
        (resolveMap['lancamentos'] as ResolveFn<Lancamento[]>)(snapshot, dummyRouterState),
        (resolveMap['bairros'] as ResolveFn<BairroGuide[]>)(snapshot, dummyRouterState),
        (resolveMap['bairro'] as ResolveFn<BairroGuide | undefined>)(snapshot, dummyRouterState),
      ]),
    );

    expect((lancamentos as LancamentoListSummary[]).length).toBeGreaterThan(1);
    expect((bairros as BairroListSummary[]).length).toBeGreaterThan(1);
    expect((bairro as BairroGuide | undefined)?.slug).toBe('estoril');
    expect(serverTransferState.hasKey(LAUNCHES_LIST_STATE_KEY)).toBe(true);
    expect(serverTransferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    expect(serverTransferState.hasKey(ESTORIL_DETAIL_STATE_KEY)).toBe(true);

    const browserTransferState = new TransferState();
    browserTransferState.set(
      LAUNCHES_LIST_STATE_KEY,
      serverTransferState.get(LAUNCHES_LIST_STATE_KEY, []),
    );
    browserTransferState.set(
      BAIRROS_LIST_STATE_KEY,
      serverTransferState.get(BAIRROS_LIST_STATE_KEY, []),
    );
    browserTransferState.set(
      ESTORIL_DETAIL_STATE_KEY,
      serverTransferState.get(ESTORIL_DETAIL_STATE_KEY, null),
    );

    const getFirestoreSpy = vi.fn().mockResolvedValue({ __type: 'firestore' });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: browserTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: getFirestoreSpy },
        },
      ],
    });

    const lancamentosService = TestBed.inject(LancamentosService);
    const bairrosService = TestBed.inject(BairrosService);

    expect(lancamentosService.lancamentos().length).toBeGreaterThan(1);
    expect(bairrosService.bairros().length).toBeGreaterThan(1);

    TestBed.runInInjectionContext(() => {
      (resolveMap['lancamentos'] as ResolveFn<Lancamento[]>)(snapshot, dummyRouterState);
      (resolveMap['bairros'] as ResolveFn<BairroGuide[]>)(snapshot, dummyRouterState);
      (resolveMap['bairro'] as ResolveFn<BairroGuide | undefined>)(snapshot, dummyRouterState);
    });

    await Promise.resolve();
    expect(getFirestoreSpy).not.toHaveBeenCalled();
    expect(firestoreMocks.getDocs).not.toHaveBeenCalled();
    expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
  });

  it('keeps browser list resolvers non-blocking when Firestore is pending', () => {
    const neverResolvingFirestore = new Promise<null>(() => undefined);

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: () => neverResolvingFirestore },
        },
      ],
    });

    const snapshot = createRouteSnapshot('prime-view');
    const resolveMap = launchDetailRoute!.resolve!;

    const launchesResult = TestBed.runInInjectionContext(() =>
      (resolveMap['lancamentos'] as ResolveFn<Lancamento[]>)(snapshot, dummyRouterState),
    );
    const bairrosResult = TestBed.runInInjectionContext(() =>
      (resolveMap['bairros'] as ResolveFn<BairroGuide[]>)(snapshot, dummyRouterState),
    );

    // Must return synchronously (array, not a Promise) so client-side navigation never blocks.
    expect(Array.isArray(launchesResult)).toBe(true);
    expect(Array.isArray(bairrosResult)).toBe(true);
  });

  it('resolves undefined for unknown or unpublished slugs without leaking companion list entries', async () => {
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      id: 'unpublished-launch',
      data: () => ({
        ...LANCAMENTOS[0],
        slug: 'unpublished-launch',
        published: false,
      }),
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: {
            getFirestore: vi.fn().mockResolvedValue({ __type: 'firestore' }),
            canDistinguishPermissionDenied: true,
          },
        },
      ],
    });

    const launchSnapshot = createRouteSnapshot('unpublished-launch');
    const launchResolvers = launchDetailRoute!.resolve!;
    const [, , resolvedLaunch] = await TestBed.runInInjectionContext(() =>
      Promise.all([
        (launchResolvers['lancamentos'] as ResolveFn<Lancamento[]>)(
          launchSnapshot,
          dummyRouterState,
        ),
        (launchResolvers['bairros'] as ResolveFn<BairroGuide[]>)(launchSnapshot, dummyRouterState),
        (launchResolvers['lancamento'] as ResolveFn<Lancamento | undefined>)(
          launchSnapshot,
          dummyRouterState,
        ),
      ]),
    );
    expect(resolvedLaunch).toBeUndefined();

    TestBed.resetTestingModule();
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => false,
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: {
            getFirestore: vi.fn().mockResolvedValue({ __type: 'firestore' }),
            canDistinguishPermissionDenied: true,
          },
        },
      ],
    });

    const bairroSnapshot = createRouteSnapshot('bairro-inexistente');
    const bairroResolvers = bairroDetailRoute!.resolve!;
    const [, , resolvedBairro] = await TestBed.runInInjectionContext(() =>
      Promise.all([
        (bairroResolvers['lancamentos'] as ResolveFn<Lancamento[]>)(
          bairroSnapshot,
          dummyRouterState,
        ),
        (bairroResolvers['bairros'] as ResolveFn<BairroGuide[]>)(bairroSnapshot, dummyRouterState),
        (bairroResolvers['bairro'] as ResolveFn<BairroGuide | undefined>)(
          bairroSnapshot,
          dummyRouterState,
        ),
      ]),
    );
    expect(resolvedBairro).toBeUndefined();
  });

  it('matches PrimeViewLandingComponent cross-navigation signals between direct TransferState hydration and catalog navigation', async () => {
    const publishedLaunches = LANCAMENTOS.filter((l) => l.published !== false);
    const publishedBairros = BAIRROS_BH.filter((b) => b.published !== false);
    const primeView = publishedLaunches.find((l) => l.slug === 'prime-view')!;

    // 1. Direct landing hydrated via TransferState
    const directTransferState = new TransferState();
    directTransferState.set(LAUNCHES_LIST_STATE_KEY, publishedLaunches);
    directTransferState.set(BAIRROS_LIST_STATE_KEY, publishedBairros);

    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: directTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    const directFixture = TestBed.createComponent(PrimeViewLandingComponent);
    directFixture.componentRef.setInput('item', primeView);
    await directFixture.whenStable();

    const directOtherSlugs = directFixture.componentInstance.otherLaunches().map((l) => l.slug);
    const directGuideSlug = directFixture.componentInstance.bairroGuideSlug();
    const directDestinations = directFixture.componentInstance
      .nextDestinations()
      .map((d) => d.title);

    expect(directOtherSlugs).toHaveLength(publishedLaunches.length - 1);
    expect(directGuideSlug).toBe('estoril');
    expect(directDestinations).toEqual([
      'Guia do bairro Estoril',
      'Todos os lançamentos em BH',
      'Descobrir pelo seu momento',
    ]);

    // 2. Catalog-driven navigation (lists loaded via loadLancamentos/loadBairros)
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    await TestBed.inject(LancamentosService).loadLancamentos();
    await TestBed.inject(BairrosService).loadBairros();

    const catalogFixture = TestBed.createComponent(PrimeViewLandingComponent);
    catalogFixture.componentRef.setInput('item', primeView);
    await catalogFixture.whenStable();

    expect(directOtherSlugs).toEqual(
      catalogFixture.componentInstance.otherLaunches().map((l) => l.slug),
    );
    expect(directGuideSlug).toBe(catalogFixture.componentInstance.bairroGuideSlug());
    expect(directDestinations).toEqual(
      catalogFixture.componentInstance.nextDestinations().map((d) => d.title),
    );
  });

  it('matches BairroDetailPageComponent cross-navigation signals between direct TransferState hydration and catalog navigation', async () => {
    const publishedLaunches = LANCAMENTOS.filter((l) => l.published !== false);
    const publishedBairros = BAIRROS_BH.filter((b) => b.published !== false);

    // 1. Direct landing hydrated via TransferState
    const directTransferState = new TransferState();
    directTransferState.set(LAUNCHES_LIST_STATE_KEY, publishedLaunches);
    directTransferState.set(BAIRROS_LIST_STATE_KEY, publishedBairros);

    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: directTransferState },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    const directFixture = TestBed.createComponent(BairroDetailPageComponent);
    directFixture.componentRef.setInput('slug', 'estoril');
    await directFixture.whenStable();

    const directOtherBairros = directFixture.componentInstance.otherBairros().map((b) => b.slug);
    const directDestinations = directFixture.componentInstance
      .nextDestinations()
      .map((d) => d.title);

    expect(directOtherBairros).toHaveLength(publishedBairros.length - 1);
    expect(directDestinations).toHaveLength(3);
    expect(directDestinations[2]).toMatch(/^Guia do bairro /);

    // 2. Catalog-driven navigation
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
        },
      ],
    });

    await TestBed.inject(LancamentosService).loadLancamentos();
    await TestBed.inject(BairrosService).loadBairros();

    const catalogFixture = TestBed.createComponent(BairroDetailPageComponent);
    catalogFixture.componentRef.setInput('slug', 'estoril');
    await catalogFixture.whenStable();

    expect(directOtherBairros).toEqual(
      catalogFixture.componentInstance.otherBairros().map((b) => b.slug),
    );
    expect(directDestinations).toEqual(
      catalogFixture.componentInstance.nextDestinations().map((d) => d.title),
    );
  });
});
