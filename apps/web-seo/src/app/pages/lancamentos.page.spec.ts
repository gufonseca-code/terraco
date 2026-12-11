import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, type ParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LaunchExplorerComponent } from '../components/launches/launch-explorer.component';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { LancamentosPageComponent } from './lancamentos.page';

@Component({
  selector: 'app-navbar',
  template: '',
})
class NavbarStubComponent {}

@Component({
  selector: 'app-launch-explorer',
  template: '',
})
class LaunchExplorerStubComponent {}

@Component({
  selector: 'app-footer',
  template: '',
})
class FooterStubComponent {}

describe('LancamentosPageComponent', () => {
  it('passes filteredLancamentos and active filter state to SeoService.updateLancamentosMeta', async () => {
    const filteredLancamentos = signal(LANCAMENTOS);
    const searchQuery = signal('');
    const activeFilter = signal('Todos');
    const tipologiaFilter = signal('Todas');
    const objetivoFilter = signal<string | null>(null);
    const updateLancamentosMeta = vi.fn();

    TestBed.configureTestingModule({
      imports: [LancamentosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            filteredLancamentos,
            searchQuery,
            activeFilter,
            tipologiaFilter,
            objetivoFilter,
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
      remove: { imports: [NavbarComponent, LaunchExplorerComponent, FooterComponent] },
      add: { imports: [NavbarStubComponent, LaunchExplorerStubComponent, FooterStubComponent] },
    });

    const fixture = TestBed.createComponent(LancamentosPageComponent);
    await fixture.whenStable();

    expect(updateLancamentosMeta).toHaveBeenLastCalledWith(LANCAMENTOS, { isFiltered: false });

    const estorilOnly = LANCAMENTOS.filter((item) => item.bairro === 'Estoril');
    filteredLancamentos.set(estorilOnly);
    searchQuery.set('Estoril');
    await fixture.whenStable();

    expect(updateLancamentosMeta).toHaveBeenLastCalledWith(estorilOnly, { isFiltered: true });
  });

  it('emits meta robots noindex, follow when visao=mapa or any filter is active and index, follow for clean or tracking-only URLs', async () => {
    const filteredLancamentos = signal(LANCAMENTOS);
    const searchQuery = signal('');
    const activeFilter = signal('Todos');
    const tipologiaFilter = signal('Todas');
    const objetivoFilter = signal<string | null>(null);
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
            searchQuery,
            activeFilter,
            tipologiaFilter,
            objetivoFilter,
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
      remove: { imports: [NavbarComponent, LaunchExplorerComponent, FooterComponent] },
      add: { imports: [NavbarStubComponent, LaunchExplorerStubComponent, FooterStubComponent] },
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

    tipologiaFilter.set('2 quartos');
    await fixture.whenStable();
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, follow');
  });
});
