import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { bairroDetailResolver, bairrosListResolver } from './bairros.resolvers';
import { BairrosService } from './bairros.service';
import { toBairroSummary } from './bairros.types';
import { LANCAMENTOS } from './lancamentos.data';
import {
  lancamentoDetailResolver,
  lancamentosListResolver,
  launchBairroGuideSlugResolver,
  launchRelatedLaunchesResolver,
} from './lancamentos.resolvers';
import { LancamentosService } from './lancamentos.service';
import { toLaunchCardSummary } from './lancamentos.helpers';

describe('Catalog browser resolvers error handling', () => {
  it('swallows background load rejections during browser navigation without unhandled rejections', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      const loadLancamentos = vi.fn().mockRejectedValue(new Error('chunk load failed'));
      const loadBySlug = vi.fn().mockRejectedValue(new Error('detail chunk load failed'));
      const loadBairros = vi.fn().mockRejectedValue(new Error('bairros chunk load failed'));
      const loadBairroBySlug = vi
        .fn()
        .mockRejectedValue(new Error('bairro detail chunk load failed'));

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          {
            provide: LancamentosService,
            useValue: {
              loadLancamentos,
              loadBySlug,
              lancamentos: signal([]),
              getBySlug: () => undefined,
            },
          },
          {
            provide: BairrosService,
            useValue: {
              loadBairros,
              loadBySlug: loadBairroBySlug,
              bairros: signal([]),
              getBySlug: () => undefined,
            },
          },
        ],
      });

      const route = {
        paramMap: convertToParamMap({ slug: 'prime-view' }),
      } as ActivatedRouteSnapshot;
      const state = {} as RouterStateSnapshot;

      const listResult = TestBed.runInInjectionContext(() => lancamentosListResolver(route, state));
      const detailResult = TestBed.runInInjectionContext(() =>
        lancamentoDetailResolver(route, state),
      );
      const bairrosResult = TestBed.runInInjectionContext(() => bairrosListResolver(route, state));
      const bairroDetailResult = TestBed.runInInjectionContext(() =>
        bairroDetailResolver(route, state),
      );

      expect(listResult).toEqual([]);
      expect(detailResult).toBeUndefined();
      expect(bairrosResult).toEqual([]);
      expect(bairroDetailResult).toBeUndefined();
      expect(loadLancamentos).toHaveBeenCalledTimes(1);
      expect(loadBySlug).toHaveBeenCalledWith('prime-view');
      expect(loadBairros).toHaveBeenCalledTimes(1);
      expect(loadBairroBySlug).toHaveBeenCalledWith('prime-view');

      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(unhandled).toHaveLength(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});

describe('Scoped launch detail resolvers', () => {
  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
  const allSummaries = LANCAMENTOS.map((item) => toLaunchCardSummary(item));
  const bairroSummaries = BAIRROS_BH.map(toBairroSummary);

  it('loads related launches on the server with transferList: false and stores scoped TransferState', async () => {
    const loadLancamentos = vi.fn().mockResolvedValue(allSummaries);
    const setScopedRelatedLaunches = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: LancamentosService,
          useValue: {
            loadLancamentos,
            setScopedRelatedLaunches,
            getScopedRelatedLaunches: vi.fn().mockReturnValue(null),
            lancamentos: signal([]),
          },
        },
      ],
    });

    const route = {
      paramMap: convertToParamMap({ slug: 'prime-view' }),
    } as ActivatedRouteSnapshot;

    const result = (await TestBed.runInInjectionContext(() =>
      launchRelatedLaunchesResolver(route, {} as RouterStateSnapshot),
    )) as readonly import('./lancamentos.helpers').LancamentoSummary[] | null;

    expect(loadLancamentos).toHaveBeenCalledWith({ transferList: false });
    expect(setScopedRelatedLaunches).toHaveBeenCalledWith('prime-view', result);
    expect(result?.some((item) => item.slug === 'prime-view')).toBe(false);
    expect((result?.length ?? 0) <= 3).toBe(true);
  });

  it('hydrates related launches on the browser from scoped TransferState without loading full list', () => {
    const scoped = allSummaries.filter((item) => item.slug !== 'prime-view').slice(0, 3);
    const loadLancamentos = vi.fn().mockResolvedValue(allSummaries);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: LancamentosService,
          useValue: {
            loadLancamentos,
            getScopedRelatedLaunches: vi.fn().mockReturnValue(scoped),
            lancamentos: signal([]),
          },
        },
      ],
    });

    const route = {
      paramMap: convertToParamMap({ slug: 'prime-view' }),
    } as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      launchRelatedLaunchesResolver(route, {} as RouterStateSnapshot),
    );

    expect(result).toEqual(scoped);
    expect(loadLancamentos).not.toHaveBeenCalled();
  });

  it('resolves only the matching bairroGuideSlug on the server with transferList: false', async () => {
    const loadBySlug = vi.fn().mockResolvedValue(primeView);
    const loadBairros = vi.fn().mockResolvedValue(bairroSummaries);
    const setScopedLaunchGuideSlug = vi.fn();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        {
          provide: LancamentosService,
          useValue: {
            loadBySlug,
          },
        },
        {
          provide: BairrosService,
          useValue: {
            loadBairros,
            setScopedLaunchGuideSlug,
            getScopedLaunchGuideSlug: vi.fn().mockReturnValue(undefined),
            bairros: signal([]),
          },
        },
      ],
    });

    const route = {
      paramMap: convertToParamMap({ slug: 'prime-view' }),
    } as ActivatedRouteSnapshot;

    const result = await TestBed.runInInjectionContext(() =>
      launchBairroGuideSlugResolver(route, {} as RouterStateSnapshot),
    );

    expect(loadBairros).toHaveBeenCalledWith({ transferList: false });
    expect(result).toBe('estoril');
    expect(setScopedLaunchGuideSlug).toHaveBeenCalledWith('prime-view', 'estoril');
  });

  it('hydrates bairroGuideSlug on the browser without loading full bairros list', () => {
    const loadBairros = vi.fn().mockResolvedValue(bairroSummaries);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        {
          provide: LancamentosService,
          useValue: {
            getBySlug: vi.fn().mockReturnValue(primeView),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            loadBairros,
            getScopedLaunchGuideSlug: vi.fn().mockReturnValue('estoril'),
            bairros: signal([]),
          },
        },
      ],
    });

    const route = {
      paramMap: convertToParamMap({ slug: 'prime-view' }),
    } as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() =>
      launchBairroGuideSlugResolver(route, {} as RouterStateSnapshot),
    );

    expect(result).toBe('estoril');
    expect(loadBairros).not.toHaveBeenCalled();
  });
});
