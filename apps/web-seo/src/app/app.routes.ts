import { type Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./home.routes').then((m) => m.homeRoutes),
  },
  {
    path: 'comparar',
    loadChildren: () => import('./comparar.routes').then((m) => m.compararRoutes),
  },
  {
    path: 'lancamentos',
    loadChildren: () => import('./lancamentos.routes').then((m) => m.lancamentosRoutes),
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
