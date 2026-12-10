import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { type Lancamento, type LancamentoSummary } from './lancamentos.helpers';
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
