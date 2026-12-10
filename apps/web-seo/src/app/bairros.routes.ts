import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn, type Routes } from '@angular/router';
import { BairrosService } from './core/bairros.service';
import { type BairroGuide, type BairroSummary } from './core/bairros.types';
import { lancamentosListResolver } from './core/lancamentos.resolvers';

const bairrosListResolver: ResolveFn<BairroSummary[]> = () => {
  const service = inject(BairrosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBairros();
  }
  void service.loadBairros();
  return service.bairros();
};

const bairroDetailResolver: ResolveFn<BairroGuide | undefined> = (route) => {
  const service = inject(BairrosService);
  const slug = route.paramMap.get('slug') ?? '';
  return service.loadBySlug(slug);
};

export const bairrosRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/bairros.page').then((m) => m.BairrosPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
  {
    path: ':slug',
    loadComponent: () =>
      import('./pages/bairro-detail.page').then((m) => m.BairroDetailPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairro: bairroDetailResolver,
    },
  },
];
