import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import { PLATFORM_ID, TransferState, inject } from '@angular/core';
import { type ResolveFn, type Routes } from '@angular/router';
import { type BairroGuide } from './core/bairros.data';
import {
  type BairroDetailContext,
  BairrosService,
  bairroDetailContextStateKey,
} from './core/bairros.service';
import { normalizeSearchText } from './core/format.utils';
import { type Lancamento } from './core/lancamentos.data';
import { LancamentosService, toLaunchCardSummary } from './core/lancamentos.service';
import { HomePageComponent } from './pages/home.page';

const lancamentosListResolver: ResolveFn<Lancamento[]> = () => {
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

const bairrosListResolver: ResolveFn<BairroGuide[]> = () => {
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

const bairroDetailContextResolver: ResolveFn<BairroDetailContext | null> = async (route) => {
  const platformId = inject(PLATFORM_ID);
  const transferState = inject(TransferState);
  const bairrosService = inject(BairrosService);
  const lancamentosService = inject(LancamentosService);
  const slug = (route.paramMap.get('slug') ?? '').trim().toLowerCase();
  if (!slug) {
    return null;
  }

  const stateKey = bairroDetailContextStateKey(slug);

  if (isPlatformBrowser(platformId)) {
    if (transferState.hasKey(stateKey)) {
      const transferred = transferState.get(stateKey, null);
      transferState.remove(stateKey);
      return transferred;
    }
    void lancamentosService.loadLancamentos();
    void bairrosService.loadBairros();
    return null;
  }

  const [bairro, launches, bairros] = await Promise.all([
    bairrosService.loadBySlug(slug),
    lancamentosService.loadLancamentos({ transferList: false }),
    bairrosService.loadBairros({ transferList: false }),
  ]);

  if (!bairro) {
    transferState.set(stateKey, null);
    return null;
  }

  const allowed = new Set(bairro.matchBairros.map(normalizeSearchText));
  const matchingLaunches = launches
    .filter((launch) => allowed.has(normalizeSearchText(launch.bairro)))
    .map(toLaunchCardSummary);

  const nearby = new Set((bairro.nearbyBairros ?? []).map(normalizeSearchText));
  const nearbyLaunches =
    nearby.size > 0
      ? launches
          .filter((launch) => nearby.has(normalizeSearchText(launch.bairro)))
          .map(toLaunchCardSummary)
      : [];

  const otherBairros = bairros
    .filter((item) => item.slug !== bairro.slug)
    .map((item) => ({ slug: item.slug, nome: item.nome, resumo: item.resumo }));

  const context: BairroDetailContext = {
    matchingLaunches,
    nearbyLaunches,
    otherBairros,
  };

  if (isPlatformServer(platformId)) {
    transferState.set(stateKey, context);
  }

  return context;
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
    },
  },
  {
    path: 'lancamentos/:slug',
    loadComponent: () =>
      import('./pages/lancamento-detail.page').then((m) => m.LancamentoDetailPageComponent),
    resolve: {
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
      bairro: bairroDetailResolver,
      bairroContext: bairroDetailContextResolver,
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
    path: '**',
    loadComponent: () => import('./pages/not-found.page').then((m) => m.NotFoundPageComponent),
  },
];
