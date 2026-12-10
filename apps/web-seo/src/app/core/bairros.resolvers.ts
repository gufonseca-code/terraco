import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { type ResolveFn } from '@angular/router';
import { BairrosService } from './bairros.service';
import { type BairroGuide, type BairroSummary } from './bairros.types';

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
