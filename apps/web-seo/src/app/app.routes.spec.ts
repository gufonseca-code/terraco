import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type ResolveFn,
  type RouterStateSnapshot,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { routes } from './app.routes';
import { PrimeViewLandingComponent } from './components/launches/prime-view-landing.component';
import { BAIRROS_BH, type BairroGuide, type BairroListSummary } from './core/bairros.data';
import { BairrosService } from './core/bairros.service';
import { LANCAMENTOS, type Lancamento, type LancamentoListSummary } from './core/lancamentos.data';
import { LancamentosService } from './core/lancamentos.service';
import { BairroDetailPageComponent } from './pages/bairro-detail.page';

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

  it('resolves /lancamentos/:slug and companion lists from the static catalog', async () => {
    TestBed.configureTestingModule({});

    const snapshot = createRouteSnapshot('prime-view');
    const resolveMap = launchDetailRoute!.resolve!;

    const [launches, bairros, launch] = (await TestBed.runInInjectionContext(() =>
      Promise.all([
        (resolveMap['lancamentos'] as ResolveFn<LancamentoListSummary[]>)(
          snapshot,
          dummyRouterState,
        ),
        (resolveMap['bairros'] as ResolveFn<BairroListSummary[]>)(snapshot, dummyRouterState),
        (resolveMap['lancamento'] as ResolveFn<Lancamento | undefined>)(snapshot, dummyRouterState),
      ]),
    )) as [LancamentoListSummary[], BairroListSummary[], Lancamento | undefined];

    expect(launches.length).toBeGreaterThan(0);
    expect(bairros.length).toBeGreaterThan(0);
    expect(launch?.slug).toBe('prime-view');
  });

  it('resolves /bairros/:slug and companion lists from the static catalog', async () => {
    TestBed.configureTestingModule({});

    const snapshot = createRouteSnapshot('estoril');
    const resolveMap = bairroDetailRoute!.resolve!;

    const [launches, bairros, bairro] = (await TestBed.runInInjectionContext(() =>
      Promise.all([
        (resolveMap['lancamentos'] as ResolveFn<LancamentoListSummary[]>)(
          snapshot,
          dummyRouterState,
        ),
        (resolveMap['bairros'] as ResolveFn<BairroListSummary[]>)(snapshot, dummyRouterState),
        (resolveMap['bairro'] as ResolveFn<BairroGuide | undefined>)(snapshot, dummyRouterState),
      ]),
    )) as [LancamentoListSummary[], BairroListSummary[], BairroGuide | undefined];

    expect(launches.length).toBeGreaterThan(0);
    expect(bairros.length).toBeGreaterThan(0);
    expect(bairro?.slug).toBe('estoril');
  });

  it('resolves undefined for unknown slugs without failing companion list resolvers', async () => {
    TestBed.configureTestingModule({});

    const launchSnapshot = createRouteSnapshot('slug-inexistente');
    const launchResolvers = launchDetailRoute!.resolve!;
    const [launches, , resolvedLaunch] = (await TestBed.runInInjectionContext(() =>
      Promise.all([
        (launchResolvers['lancamentos'] as ResolveFn<LancamentoListSummary[]>)(
          launchSnapshot,
          dummyRouterState,
        ),
        (launchResolvers['bairros'] as ResolveFn<BairroListSummary[]>)(
          launchSnapshot,
          dummyRouterState,
        ),
        (launchResolvers['lancamento'] as ResolveFn<Lancamento | undefined>)(
          launchSnapshot,
          dummyRouterState,
        ),
      ]),
    )) as [LancamentoListSummary[], BairroListSummary[], Lancamento | undefined];
    expect(launches.length).toBeGreaterThan(0);
    expect(resolvedLaunch).toBeUndefined();

    const bairroSnapshot = createRouteSnapshot('bairro-inexistente');
    const bairroResolvers = bairroDetailRoute!.resolve!;
    const [, bairros, resolvedBairro] = (await TestBed.runInInjectionContext(() =>
      Promise.all([
        (bairroResolvers['lancamentos'] as ResolveFn<LancamentoListSummary[]>)(
          bairroSnapshot,
          dummyRouterState,
        ),
        (bairroResolvers['bairros'] as ResolveFn<BairroListSummary[]>)(
          bairroSnapshot,
          dummyRouterState,
        ),
        (bairroResolvers['bairro'] as ResolveFn<BairroGuide | undefined>)(
          bairroSnapshot,
          dummyRouterState,
        ),
      ]),
    )) as [LancamentoListSummary[], BairroListSummary[], BairroGuide | undefined];
    expect(bairros.length).toBeGreaterThan(0);
    expect(resolvedBairro).toBeUndefined();
  });

  it('exposes consistent PrimeViewLandingComponent cross-navigation signals', async () => {
    const publishedLaunches = LANCAMENTOS.filter((l) => l.published !== false);
    const primeView = publishedLaunches.find((l) => l.slug === 'prime-view')!;

    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [provideRouter([])],
    });

    await TestBed.inject(LancamentosService).loadLancamentos();
    await TestBed.inject(BairrosService).loadBairros();

    const fixture = TestBed.createComponent(PrimeViewLandingComponent);
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    expect(fixture.componentInstance.otherLaunches().map((l) => l.slug)).toHaveLength(
      publishedLaunches.length - 1,
    );
    expect(fixture.componentInstance.bairroGuideSlug()).toBe('estoril');
    expect(fixture.componentInstance.nextDestinations().map((d) => d.title)).toEqual([
      'Guia do bairro Estoril',
      'Todos os lançamentos em BH',
      'Descobrir pelo seu momento',
    ]);
  });

  it('exposes consistent BairroDetailPageComponent cross-navigation signals', async () => {
    const publishedBairros = BAIRROS_BH.filter((b) => b.published !== false);

    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [provideRouter([])],
    });

    await TestBed.inject(LancamentosService).loadLancamentos();
    await TestBed.inject(BairrosService).loadBairros();

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    expect(fixture.componentInstance.otherBairros().map((b) => b.slug)).toHaveLength(
      publishedBairros.length - 1,
    );
    const destinations = fixture.componentInstance.nextDestinations().map((d) => d.title);
    expect(destinations).toHaveLength(3);
    expect(destinations[2]).toMatch(/^Guia do bairro /);
  });
});
