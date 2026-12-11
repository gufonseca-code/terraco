import { type Routes } from '@angular/router';
import { comparisonLaunchesResolver, lancamentosListResolver } from './core/lancamentos.resolvers';

export const compararRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/comparar.page').then((m) => m.CompararPageComponent),
    resolve: {
      comparisonLaunches: comparisonLaunchesResolver,
      lancamentos: lancamentosListResolver,
    },
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
];
