import { PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { bairrosRoutes } from '../bairros.routes';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import {
  bairroDetailContextResolver,
  bairroDetailResolver,
  bairrosListResolver,
} from './bairros.resolvers';
import { BairrosService } from './bairros.service';
import { toBairroSummary } from './bairros.types';

function createRouteSnapshot(slug?: string): ActivatedRouteSnapshot {
  return {
    paramMap: convertToParamMap(slug !== undefined ? { slug } : {}),
  } as ActivatedRouteSnapshot;
}

const dummyState = {} as RouterStateSnapshot;

describe('bairros resolvers', () => {
  const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril')!;
  const summaries = BAIRROS_BH.map(toBairroSummary);

  it('registers bairroDetailContextResolver alongside bairroDetailResolver on the :slug route without full list resolvers', () => {
    const detailRoute = bairrosRoutes.find((route) => route.path === ':slug');
    expect(detailRoute?.resolve).toEqual({
      bairro: bairroDetailResolver,
      bairroContext: bairroDetailContextResolver,
    });
  });

  it('awaits loadBairros on the server in bairrosListResolver', async () => {
    const loadBairros = vi.fn().mockResolvedValue(summaries);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([]),
            loadBairros,
          },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      bairrosListResolver(createRouteSnapshot(), dummyState),
    );

    expect(loadBairros).toHaveBeenCalledTimes(1);
    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toEqual(summaries);
  });

  it('starts loadBairros and returns current bairros synchronously on the browser', () => {
    const loadBairros = vi.fn().mockResolvedValue(summaries);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(summaries),
            loadBairros,
          },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      bairrosListResolver(createRouteSnapshot(), dummyState),
    );

    expect(loadBairros).toHaveBeenCalledTimes(1);
    expect(result).toEqual(summaries);
  });

  it('awaits loadBySlug on the server in bairroDetailResolver', async () => {
    const loadBySlug = vi.fn().mockResolvedValue(estoril);
    const getBySlug = vi.fn().mockReturnValue(undefined);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: BairrosService,
          useValue: {
            loadBySlug,
            getBySlug,
          },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      bairroDetailResolver(createRouteSnapshot('estoril'), dummyState),
    );

    expect(loadBySlug).toHaveBeenCalledWith('estoril');
    expect(getBySlug).not.toHaveBeenCalled();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toEqual(estoril);
  });

  it('starts loadBySlug without blocking and returns getBySlug synchronously on the browser', () => {
    let resolveLoad!: (value: BairroGuide | undefined) => void;
    const pendingLoad = new Promise<BairroGuide | undefined>((resolve) => {
      resolveLoad = resolve;
    });
    const loadBySlug = vi.fn().mockReturnValue(pendingLoad);
    const getBySlug = vi.fn().mockReturnValue(undefined);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: BairrosService,
          useValue: {
            loadBySlug,
            getBySlug,
          },
        },
      ],
    });

    const uncachedResult = TestBed.runInInjectionContext(() =>
      bairroDetailResolver(createRouteSnapshot('estoril'), dummyState),
    );

    expect(loadBySlug).toHaveBeenCalledWith('estoril');
    expect(getBySlug).toHaveBeenCalledWith('estoril');
    expect(uncachedResult).toBeUndefined();

    getBySlug.mockReturnValue(estoril);
    const cachedResult = TestBed.runInInjectionContext(() =>
      bairroDetailResolver(createRouteSnapshot('estoril'), dummyState),
    );
    expect(cachedResult).toEqual(estoril);

    resolveLoad(estoril);
  });

  it('loads scoped bairro context on the server with transferList: false and minimal neighbor links', async () => {
    const loadBySlug = vi.fn().mockResolvedValue(estoril);
    const loadBairros = vi.fn().mockResolvedValue(summaries);
    const loadLancamentos = vi.fn().mockResolvedValue([]);
    const setScopedBairroContext = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: BairrosService,
          useValue: {
            loadBySlug,
            loadBairros,
            setScopedBairroContext,
            getScopedBairroContext: vi.fn().mockReturnValue(null),
            bairros: signal([]),
          },
        },
        {
          provide: (await import('./lancamentos.service')).LancamentosService,
          useValue: {
            loadLancamentos,
            lancamentos: signal([]),
          },
        },
      ],
    });

    const result = (await TestBed.runInInjectionContext(() =>
      bairroDetailContextResolver(createRouteSnapshot('estoril'), dummyState),
    )) as import('./bairros.service').BairroDetailScopedContext | null;

    expect(loadBairros).toHaveBeenCalledWith({ transferList: false });
    expect(loadLancamentos).toHaveBeenCalledWith({ transferList: false });
    expect(setScopedBairroContext).toHaveBeenCalledWith('estoril', result);
    expect(
      result?.otherBairros.every((item) => Object.keys(item).sort().join(',') === 'nome,slug'),
    ).toBe(true);
    expect(result?.otherBairros.some((item) => item.slug === 'estoril')).toBe(false);
  });

  it('hydrates scoped bairro context on the browser without triggering full list loads', async () => {
    const scoped = {
      matchingLaunches: [],
      nearbyLaunches: [],
      otherBairros: [{ slug: 'prado', nome: 'Prado' }],
    };
    const loadBairros = vi.fn().mockResolvedValue(summaries);
    const loadLancamentos = vi.fn().mockResolvedValue([]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: BairrosService,
          useValue: {
            getScopedBairroContext: vi.fn().mockReturnValue(scoped),
            loadBairros,
            bairros: signal([]),
          },
        },
        {
          provide: (await import('./lancamentos.service')).LancamentosService,
          useValue: {
            loadLancamentos,
            lancamentos: signal([]),
          },
        },
      ],
    });

    const result = TestBed.runInInjectionContext(() =>
      bairroDetailContextResolver(createRouteSnapshot('estoril'), dummyState),
    );

    expect(result).toEqual(scoped);
    expect(loadBairros).not.toHaveBeenCalled();
    expect(loadLancamentos).not.toHaveBeenCalled();
  });
});
