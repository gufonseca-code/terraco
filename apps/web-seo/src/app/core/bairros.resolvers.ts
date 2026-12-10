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
  void service.loadBairros();
  return service.bairros();
};

export const bairroDetailResolver: ResolveFn<BairroGuide | undefined> = (route) => {
  const service = inject(BairrosService);
  const slug = route.paramMap.get('slug') ?? '';
  if (isPlatformServer(inject(PLATFORM_ID))) {
    return service.loadBySlug(slug);
  }
  void service.loadBySlug(slug);
  return service.getBySlug(slug);
};
