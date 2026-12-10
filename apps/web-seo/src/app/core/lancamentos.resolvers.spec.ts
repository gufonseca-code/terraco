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
import { lancamentoDetailResolver, lancamentosListResolver } from './lancamentos.resolvers';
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
