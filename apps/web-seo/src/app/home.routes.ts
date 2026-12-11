import { type Routes } from '@angular/router';
import { bairrosListResolver } from './core/bairros.resolvers';
import { lancamentosListResolver } from './core/lancamentos.resolvers';

export const homeRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home.page').then((m) => m.HomePageComponent),
    resolve: {
      lancamentos: lancamentosListResolver,
      bairros: bairrosListResolver,
    },
  },
];
