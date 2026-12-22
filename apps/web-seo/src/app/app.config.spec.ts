import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type Params,
  PreloadAllModules,
  PreloadingStrategy,
  Router,
  UrlSegment,
  type ViewTransitionInfo,
} from '@angular/router';
import { vi } from 'vitest';
import { appConfig, handleViewTransitionCreated, isFragmentOnlyTransition } from './app.config';

function makeSnapshot(options: {
  pathSegments?: readonly string[];
  queryParams?: Params;
  fragment?: string | null;
  outlet?: string;
  children?: ActivatedRouteSnapshot[];
}): ActivatedRouteSnapshot {
  const url = (options.pathSegments ?? []).map((segment) => new UrlSegment(segment, {}));
  return {
    url,
    params: {},
    queryParams: options.queryParams ?? {},
    fragment: options.fragment ?? null,
    data: {},
    outlet: options.outlet ?? 'primary',
    component: null,
    routeConfig: null,
    children: options.children ?? [],
  } as unknown as ActivatedRouteSnapshot;
}

function makeRootSnapshot(
  pathSegments: readonly string[],
  queryParams: Params = {},
  fragment: string | null = null,
): ActivatedRouteSnapshot {
  return makeSnapshot({
    queryParams,
    fragment,
    children: [makeSnapshot({ pathSegments, queryParams, fragment })],
  });
}

function makeTransition(): ViewTransition {
  return {
    skipTransition: vi.fn(),
    ready: Promise.resolve(),
    finished: Promise.resolve(),
    updateCallbackDone: Promise.resolve(),
    types: new Set<string>(),
  } as unknown as ViewTransition;
}

describe('app.config view transition fragment handling', () => {
  let originalMatchMedia: typeof window.matchMedia | undefined;

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('skips view transitions when only the fragment changes on the same route and query', () => {
    const from = makeRootSnapshot(['lancamentos'], { bairro: 'estoril' }, null);
    const to = makeRootSnapshot(['lancamentos'], { bairro: 'estoril' }, 'main-content');
    const transition = makeTransition();

    expect(isFragmentOnlyTransition(from, to)).toBe(true);
    handleViewTransitionCreated({ transition, from, to } as ViewTransitionInfo);
    expect(transition.skipTransition).toHaveBeenCalledTimes(1);
  });

  it('does not skip view transitions when the route path changes', () => {
    const from = makeRootSnapshot(['bairros'], {}, null);
    const to = makeRootSnapshot(['lancamentos'], {}, 'main-content');
    const transition = makeTransition();

    expect(isFragmentOnlyTransition(from, to)).toBe(false);
    handleViewTransitionCreated({ transition, from, to } as ViewTransitionInfo);
    expect(transition.skipTransition).not.toHaveBeenCalled();
  });

  it('does not skip view transitions when query parameters change', () => {
    const from = makeRootSnapshot(['lancamentos'], { bairro: 'estoril' }, null);
    const to = makeRootSnapshot(['lancamentos'], { bairro: 'buritis' }, 'main-content');
    const transition = makeTransition();

    expect(isFragmentOnlyTransition(from, to)).toBe(false);
    handleViewTransitionCreated({ transition, from, to } as ViewTransitionInfo);
    expect(transition.skipTransition).not.toHaveBeenCalled();
  });
});

describe('appConfig router preloading strategy', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('does not register PreloadAllModules as the router PreloadingStrategy', () => {
    TestBed.configureTestingModule({
      providers: appConfig.providers,
    });

    const router = TestBed.inject(Router);
    const strategy = TestBed.inject(PreloadingStrategy, null);

    expect(router).toBeTruthy();
    expect(strategy).not.toBeInstanceOf(PreloadAllModules);
    expect(strategy).toBeNull();
  });

  it('skips the initial view transition on first navigation via skipInitialTransition: true', async () => {
    const startViewTransition = vi.fn().mockImplementation((cb: () => Promise<void> | void) => {
      const done = Promise.resolve(cb());
      return {
        skipTransition: vi.fn(),
        ready: done,
        finished: done,
        updateCallbackDone: done,
        types: new Set<string>(),
      } as unknown as ViewTransition;
    });

    const originalStartViewTransition = (
      document as Document & { startViewTransition?: typeof startViewTransition }
    ).startViewTransition;

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startViewTransition,
    });

    try {
      TestBed.configureTestingModule({
        providers: appConfig.providers,
      });

      const router = TestBed.inject(Router);
      await router.navigateByUrl('/privacidade');

      expect(startViewTransition).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: originalStartViewTransition,
      });
    }
  });
});
