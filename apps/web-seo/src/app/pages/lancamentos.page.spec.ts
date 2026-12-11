import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, type ParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { LancamentosPageComponent } from './lancamentos.page';

@Component({
  selector: 'app-page-shell',
  template: '<ng-content />',
})
class PageShellStubComponent {}

@Component({
  selector: 'app-launch-explorer',
  template: '',
})
class LaunchExplorerStubComponent {}

describe('LancamentosPageComponent', () => {
  it('passes filteredLancamentos and hasActiveFilters to SeoService.updateLancamentosMeta', async () => {
    const filteredLancamentos = signal(LANCAMENTOS);
    const hasActiveFilters = signal(false);
    const updateLancamentosMeta = vi.fn();

    TestBed.configureTestingModule({
      imports: [LancamentosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            filteredLancamentos,
            hasActiveFilters,
          },
        },
        {
          provide: SeoService,
          useValue: {
            updateLancamentosMeta,
          },
        },
      ],
    });
    TestBed.overrideComponent(LancamentosPageComponent, {
      remove: { imports: [PageShellComponent, LaunchExplorerComponent] },
      add: { imports: [PageShellStubComponent, LaunchExplorerStubComponent] },
    });

    const fixture = TestBed.createComponent(LancamentosPageComponent);
    await fixture.whenStable();

    expect(updateLancamentosMeta).toHaveBeenLastCalledWith(LANCAMENTOS, { isFiltered: false });

    const estorilOnly = LANCAMENTOS.filter((item) => item.bairro === 'Estoril');
    filteredLancamentos.set(estorilOnly);
    hasActiveFilters.set(true);
    await fixture.whenStable();

    expect(updateLancamentosMeta).toHaveBeenLastCalledWith(estorilOnly, { isFiltered: true });
  });

  it('emits meta robots noindex, follow when visao=mapa or any filter/sort is active and index, follow for clean or tracking-only URLs', async () => {
    const filteredLancamentos = signal(LANCAMENTOS);
    const hasActiveFilters = signal(false);
    const queryParamMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LancamentosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            filteredLancamentos,
            hasActiveFilters,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParamMap: queryParamMap$.value },
          },
        },
      ],
    });
    TestBed.overrideComponent(LancamentosPageComponent, {
      remove: { imports: [PageShellComponent, LaunchExplorerComponent] },
      add: { imports: [PageShellStubComponent, LaunchExplorerStubComponent] },
    });

    const fixture = TestBed.createComponent(LancamentosPageComponent);
    const meta = TestBed.inject(Meta);
    await fixture.whenStable();

    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');

    queryParamMap$.next(convertToParamMap({ utm_source: 'google' }));
    await fixture.whenStable();
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');

    queryParamMap$.next(convertToParamMap({ visao: 'mapa' }));
    await fixture.whenStable();
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');

    queryParamMap$.next(convertToParamMap({ visao: 'lista' }));
    await fixture.whenStable();
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');

    hasActiveFilters.set(true);
    await fixture.whenStable();
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');
  });
});
