import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { LANCAMENTOS } from './lancamentos.data';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let meta: Meta;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    service = TestBed.inject(SeoService);
    meta = TestBed.inject(Meta);
  });

  it('sets index, follow for clean /lancamentos catalog metadata', () => {
    service.updateLancamentosMeta(LANCAMENTOS);

    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
  });

  it('sets noindex, follow when isFiltered is true', () => {
    service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: true });

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');
  });

  it('sets noindex, follow when isMapView is true', () => {
    service.updateLancamentosMeta(LANCAMENTOS, { isMapView: true });

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');
  });

  it('resets back to index, follow when neither isFiltered nor isMapView is active', () => {
    service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: true });
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');

    service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: false, isMapView: false });
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
  });
});
