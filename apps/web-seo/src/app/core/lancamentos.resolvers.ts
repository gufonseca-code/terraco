import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { COMPARISON_QUERY_PARAM, parseComparisonParam } from './favorites.service';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';

export const lancamentosListResolver: ResolveFn<LancamentoSummary[]> = () => {
  const service = inject(LancamentosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadLancamentos();
  }
  void service.loadLancamentos();
  return service.lancamentos();
};

export const lancamentoDetailResolver: ResolveFn<Lancamento | undefined> = (route) => {
  const service = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void service.loadBySlug(slug);
  return service.getBySlug(slug);
};

export const comparisonLaunchesResolver: ResolveFn<Lancamento[]> = (route) => {
  const service = inject(LancamentosService);
  const slugs = parseComparisonParam(route.queryParamMap.get(COMPARISON_QUERY_PARAM));
  if (slugs.length === 0) {
    return [];
  }
  return service.loadBySlugs(slugs);
};
