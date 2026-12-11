import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { bairroDetailResolver, bairrosListResolver } from './bairros.resolvers';
import { BairrosService } from './bairros.service';
import {
  comparisonLaunchesResolver,
  lancamentoDetailResolver,
  lancamentosListResolver,
} from './lancamentos.resolvers';
import { LancamentosService } from './lancamentos.service';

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

describe('comparisonLaunchesResolver', () => {
  it('delegates parsed slugs to LancamentosService.loadComparisonBySlugs instead of loadBySlugs', async () => {
    const loadComparisonBySlugs = vi.fn().mockResolvedValue([{ slug: 'prime-view' }]);
    const loadBySlugs = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: LancamentosService,
          useValue: {
            loadComparisonBySlugs,
            loadBySlugs,
          },
        },
      ],
    });

    const route = {
      queryParamMap: convertToParamMap({ comparar: 'prime-view,horizon' }),
    } as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;

    const result = await TestBed.runInInjectionContext(() =>
      comparisonLaunchesResolver(route, state),
    );

    expect(result).toEqual([{ slug: 'prime-view' }]);
    expect(loadComparisonBySlugs).toHaveBeenCalledWith(['prime-view', 'horizon']);
    expect(loadBySlugs).not.toHaveBeenCalled();
  });

  it('returns an empty array without calling the service when no valid slugs are present', () => {
    const loadComparisonBySlugs = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: LancamentosService,
          useValue: {
            loadComparisonBySlugs,
          },
        },
      ],
    });

    const route = {
      queryParamMap: convertToParamMap({}),
    } as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;

    const result = TestBed.runInInjectionContext(() => comparisonLaunchesResolver(route, state));

    expect(result).toEqual([]);
    expect(loadComparisonBySlugs).not.toHaveBeenCalled();
  });
});
