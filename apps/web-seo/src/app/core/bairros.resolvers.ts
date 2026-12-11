import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { resolveBairroInventory } from '../pages/bairros-index.helpers';
import { type BairroDetailScopedContext, BairrosService } from './bairros.service';
import { type BairroGuide, type BairroNeighborLink, type BairroSummary } from './bairros.types';
import { normalizeSlug } from './firestore.utils';
import { type LancamentoSummary, toLaunchCardSummary } from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';

export const bairrosListResolver: ResolveFn<BairroSummary[]> = () => {
  const service = inject(BairrosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBairros();
  }
  void Promise.resolve(service.loadBairros()).catch(() => undefined);
  return service.bairros();
};

export const bairroDetailResolver: ResolveFn<BairroGuide | undefined> = (route) => {
  const service = inject(BairrosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void Promise.resolve(service.loadBySlug(slug)).catch(() => undefined);
  return service.getBySlug(slug);
};

export const bairroDetailContextResolver: ResolveFn<BairroDetailScopedContext> = (route) => {
  const bairrosService = inject(BairrosService);
  const lancamentosService = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  const resolvedSlug = normalizeSlug(slug);

  if (isPlatformServer(inject(PLATFORM_ID))) {
    return Promise.all([
      bairrosService.loadBySlug(slug),
      bairrosService.loadBairros({ transferList: false }),
      lancamentosService.loadLancamentos({ transferList: false }),
    ]).then(([bairro, allBairros, allLaunches]) => {
      if (!bairro) {
        return { launches: [], otherBairros: [] };
      }

      const inventory = resolveBairroInventory(bairro, allLaunches);
      const seenSlugs = new Set<string>();
      const scopedLaunches: LancamentoSummary[] = [];
      for (const launch of [...inventory.directMatches, ...inventory.nearbyMatches]) {
        if (seenSlugs.has(launch.slug)) {
          continue;
        }
        seenSlugs.add(launch.slug);
        scopedLaunches.push(toLaunchCardSummary(launch, { includeGeo: true }));
      }

      const otherBairros: BairroNeighborLink[] = allBairros
        .filter((item) => item.slug !== bairro.slug)
        .map((item) => ({ slug: item.slug, nome: item.nome }));

      const context: BairroDetailScopedContext = {
        launches: scopedLaunches,
        otherBairros,
      };
      if (resolvedSlug) {
        bairrosService.setScopedBairroContext(resolvedSlug, context);
      }
      return context;
    });
  }

  const scoped = bairrosService.getScopedBairroContext(slug);
  if (scoped !== undefined) {
    return scoped;
  }

  void Promise.resolve(lancamentosService.loadLancamentos()).catch(() => undefined);
  void Promise.resolve(bairrosService.loadBairros()).catch(() => undefined);

  const bairro = bairrosService.getBySlug(slug);
  const otherBairros: BairroNeighborLink[] = bairrosService
    .bairros()
    .filter((item) => item.slug !== bairro?.slug)
    .map((item) => ({ slug: item.slug, nome: item.nome }));

  if (!bairro) {
    return { launches: [], otherBairros };
  }

  const inventory = resolveBairroInventory(bairro, lancamentosService.lancamentos());
  const seenSlugs = new Set<string>();
  const launches: LancamentoSummary[] = [];
  for (const launch of [...inventory.directMatches, ...inventory.nearbyMatches]) {
    if (!seenSlugs.has(launch.slug)) {
      seenSlugs.add(launch.slug);
      launches.push(launch);
    }
  }
  return { launches, otherBairros };
};
