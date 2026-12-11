import { type Routes } from '@angular/router';
import { bairrosListResolver } from './core/bairros.resolvers';
import { lancamentoDetailResolver, lancamentosListResolver } from './core/lancamentos.resolvers';

export const lancamentosRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/lancamentos.page').then((m) => m.LancamentosPageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
  {
    path: ':slug',
    loadComponent: () =>
      import('./pages/lancamento-detail.page').then((m) => m.LancamentoDetailPageComponent),
    resolve: {
      lancamento: lancamentoDetailResolver,
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
];
