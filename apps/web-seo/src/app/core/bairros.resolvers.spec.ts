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
import { bairroDetailResolver, bairrosListResolver } from './bairros.resolvers';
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

  it('registers bairrosListResolver alongside bairroDetailResolver on the :slug route', () => {
    const detailRoute = bairrosRoutes.find((route) => route.path === ':slug');
    expect(detailRoute?.resolve).toMatchObject({
      bairros: bairrosListResolver,
      bairro: bairroDetailResolver,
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
});
