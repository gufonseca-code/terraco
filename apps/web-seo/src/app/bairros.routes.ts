import { type Routes } from '@angular/router';
import {
  bairroDetailContextResolver,
  bairroDetailResolver,
  bairrosListResolver,
} from './core/bairros.resolvers';
import { lancamentosListResolver } from './core/lancamentos.resolvers';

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
      bairro: bairroDetailResolver,
      bairroContext: bairroDetailContextResolver,
    },
  },
];
