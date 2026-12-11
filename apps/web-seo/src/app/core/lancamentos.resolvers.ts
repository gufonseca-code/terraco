import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { BairrosService } from './bairros.service';
import { COMPARISON_QUERY_PARAM, parseComparisonParam } from './favorites.service';
import { normalizeSlug } from './firestore.utils';
import {
  type Lancamento,
  type LancamentoSummary,
  toLaunchCardSummary,
} from './lancamentos.helpers';
import { LancamentosService } from './lancamentos.service';

export const lancamentosListResolver: ResolveFn<LancamentoSummary[]> = () => {
  const service = inject(LancamentosService);
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadLancamentos();
  }
  void Promise.resolve(service.loadLancamentos()).catch(() => undefined);
  return service.lancamentos();
};

export const lancamentoDetailResolver: ResolveFn<Lancamento | undefined> = (route) => {
  const service = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void Promise.resolve(service.loadBySlug(slug)).catch(() => undefined);
  return service.getBySlug(slug);
};

export const launchRelatedLaunchesResolver: ResolveFn<readonly LancamentoSummary[]> = (route) => {
  const service = inject(LancamentosService);
  const slug = route.paramMap.get('slug') ?? '';
  const resolvedSlug = normalizeSlug(slug);

  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadLancamentos({ transferList: false }).then((launches) => {
      const related = launches
        .filter((launch) => normalizeSlug(launch.slug) !== resolvedSlug)
        .map((launch) => toLaunchCardSummary(launch));
      if (resolvedSlug) {
        service.setScopedRelatedLaunches(resolvedSlug, related);
      }
      return related;
    });
  }

  const scoped = service.getScopedRelatedLaunches(slug);
  if (scoped !== undefined) {
    return scoped;
  }

  void Promise.resolve(service.loadLancamentos()).catch(() => undefined);
  return service.lancamentos().filter((launch) => normalizeSlug(launch.slug) !== resolvedSlug);
};

export const launchBairroGuideSlugResolver: ResolveFn<string | null> = (route) => {
  const lancamentosService = inject(LancamentosService);
  const bairrosService = inject(BairrosService);
  const slug = route.paramMap.get('slug') ?? '';
  const resolvedSlug = normalizeSlug(slug);

  if (isPlatformServer(inject(PLATFORM_ID))) {
    return Promise.all([
      lancamentosService.loadBySlug(slug),
      bairrosService.loadBairros({ transferList: false }),
    ]).then(([launch, bairros]) => {
      const guideSlug = launch
        ? (bairros.find((guide) => guide.matchBairros.includes(launch.bairro))?.slug ?? null)
        : null;
      if (resolvedSlug) {
        bairrosService.setScopedLaunchGuideSlug(resolvedSlug, guideSlug);
      }
      return guideSlug;
    });
  }

  const scoped = bairrosService.getScopedLaunchGuideSlug(slug);
  if (scoped !== undefined) {
    return scoped;
  }

  void Promise.resolve(bairrosService.loadBairros()).catch(() => undefined);
  const launch = lancamentosService.getBySlug(slug);
  if (!launch) {
    return null;
  }
  return (
    bairrosService.bairros().find((guide) => guide.matchBairros.includes(launch.bairro))?.slug ??
    null
  );
};

export const comparisonLaunchesResolver: ResolveFn<Lancamento[]> = (route) => {
  const service = inject(LancamentosService);
  const slugs = parseComparisonParam(route.queryParamMap.get(COMPARISON_QUERY_PARAM));
  if (slugs.length === 0) {
    return [];
  }
  return service.loadBySlugs(slugs);
};
