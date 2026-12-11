import { type Routes } from '@angular/router';
import { bairrosListResolver } from './core/bairros.resolvers';
import {
  comparisonLaunchesResolver,
  lancamentoDetailResolver,
  lancamentosListResolver,
  launchBairroGuideSlugResolver,
  launchRelatedLaunchesResolver,
} from './core/lancamentos.resolvers';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home.page').then((m) => m.HomePageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
  {
    path: 'comparar',
    loadComponent: () => import('./pages/comparar.page').then((m) => m.CompararPageComponent),
    resolve: {
      comparisonLaunches: comparisonLaunchesResolver,
      lancamentos: lancamentosListResolver,
    },
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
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
      lancamento: lancamentoDetailResolver,
      relatedLaunches: launchRelatedLaunchesResolver,
      bairroGuideSlug: launchBairroGuideSlugResolver,
    },
  },
  {
    path: 'bairros',
    loadChildren: () => import('./bairros.routes').then((m) => m.bairrosRoutes),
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
    path: '**',
    loadComponent: () => import('./pages/not-found.page').then((m) => m.NotFoundPageComponent),
  },
];
