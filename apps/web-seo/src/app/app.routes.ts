import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn, type Routes } from '@angular/router';
import { type BairroGuide, type BairroListSummary } from './core/bairros.data';
import { BairrosService } from './core/bairros.service';
import { type Lancamento, type LancamentoListSummary } from './core/lancamentos.data';
import { LancamentosService } from './core/lancamentos.service';
import { HomePageComponent } from './pages/home.page';

const lancamentosListResolver: ResolveFn<LancamentoListSummary[]> = () => {
  const service = inject(LancamentosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadLancamentos();
  }
  void service.loadLancamentos();
  return service.lancamentos();
};

const lancamentoDetailResolver: ResolveFn<Lancamento | undefined> = (route) => {
  const service = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void service.loadBySlug(slug);
  return service.getBySlug(slug);
};

const bairrosListResolver: ResolveFn<BairroListSummary[]> = () => {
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
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void service.loadBySlug(slug);
  return service.getBySlug(slug);
};

export const routes: Routes = [
  {
    path: '',
    component: HomePageComponent,
    resolve: {
      lancamentos: lancamentosListResolver,
    },
  },
  {
    path: 'lancamentos',
    loadComponent: () => import('./pages/lancamentos.page').then((m) => m.LancamentosPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
  {
    path: 'lancamentos/:slug',
    loadComponent: () =>
      import('./pages/lancamento-detail.page').then((m) => m.LancamentoDetailPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
      lancamento: lancamentoDetailResolver,
    },
  },
  {
    path: 'bairros',
    loadComponent: () => import('./pages/bairros.page').then((m) => m.BairrosPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
  {
    path: 'bairros/:slug',
    loadComponent: () =>
      import('./pages/bairro-detail.page').then((m) => m.BairroDetailPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
      bairro: bairroDetailResolver,
    },
  },
  {
    path: 'comparar',
    loadComponent: () => import('./pages/comparar.page').then((m) => m.CompararPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
    },
  },
  {
    path: 'privacidade',
    loadComponent: () => import('./pages/legal.page').then((m) => m.LegalPageComponent),
    data: { kind: 'privacidade' },
  },
  {
    path: 'termos',
    loadComponent: () => import('./pages/legal.page').then((m) => m.LegalPageComponent),
    data: { kind: 'termos' },
  },
  {
    path: '404',
    loadComponent: () => import('./pages/not-found.page').then((m) => m.NotFoundPageComponent),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found.page').then((m) => m.NotFoundPageComponent),
  },
];
