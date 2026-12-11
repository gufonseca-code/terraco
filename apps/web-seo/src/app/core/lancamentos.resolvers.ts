import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { COMPARISON_QUERY_PARAM, parseComparisonParam } from './favorites.service';
import {
  type Lancamento,
  type LancamentoComparison,
  type LancamentoSummary,
} from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';

export const lancamentosListResolver: ResolveFn<LancamentoSummary[]> = () => {
  const service = inject(LancamentosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadLancamentos();
  }
  void Promise.resolve(service.loadLancamentos()).catch(() => undefined);
  return service.lancamentos();
};

export const lancamentoDetailResolver: ResolveFn<Lancamento | undefined> = (route) => {
  const service = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void Promise.resolve(service.loadBySlug(slug)).catch(() => undefined);
  return service.getBySlug(slug);
};

export const comparisonLaunchesResolver: ResolveFn<LancamentoComparison[]> = (route) => {
  const service = inject(LancamentosService);
  const slugs = parseComparisonParam(route.queryParamMap.get(COMPARISON_QUERY_PARAM));
  if (slugs.length === 0) {
    return [];
  }
  return service.loadComparisonBySlugs(slugs);
};
