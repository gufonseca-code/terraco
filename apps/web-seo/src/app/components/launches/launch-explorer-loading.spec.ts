import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import {
  BairrosService,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  LancamentosService,
  LiveAnnouncerService,
} from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent loading status announcement', () => {
  it('announces loading once via LiveAnnouncerService while rendering decorative skeleton', async () => {
    const lancamentos = signal<readonly Lancamento[]>([]);
    const isLoadingList = signal<boolean>(true);
    const listError = signal<boolean>(false);
    const searchQuery = signal('');
    const bairroFilter = signal('');
    const activeFilter = signal('Todos');
    const tipologiaFilter = signal('Todas');
    const objetivoFilter = signal<string | null>(null);
    const maxPriceFilter = signal<number | null>(null);
    const minAreaFilter = signal<number | null>(null);
    const parkingFilter = signal<LancamentoParkingFilter>('todas');
    const deliveryYearFilter = signal<number | null>(null);
    const sortBy = signal<LancamentoSortBy>('relevancia');

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([...BAIRROS_BH]).asReadonly(),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentos.asReadonly(),
            filteredLancamentos: lancamentos.asReadonly(),
            quickNeighborhoods: signal<readonly string[]>([]).asReadonly(),
            searchQuery: searchQuery.asReadonly(),
            bairroFilter: bairroFilter.asReadonly(),
            activeFilter: activeFilter.asReadonly(),
            tipologiaFilter: tipologiaFilter.asReadonly(),
            objetivoFilter: objetivoFilter.asReadonly(),
            maxPriceFilter: maxPriceFilter.asReadonly(),
            minAreaFilter: minAreaFilter.asReadonly(),
            parkingFilter: parkingFilter.asReadonly(),
            deliveryYearFilter: deliveryYearFilter.asReadonly(),
            sortBy: sortBy.asReadonly(),
            isLoadingList: isLoadingList.asReadonly(),
            listError: listError.asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (p: number | null) => maxPriceFilter.set(p),
            setMinAreaFilter: (a: number | null) => minAreaFilter.set(a),
            setParkingFilter: (p: LancamentoParkingFilter) => parkingFilter.set(p),
            setDeliveryYearFilter: (y: number | null) => deliveryYearFilter.set(y),
            setSortBy: (s: LancamentoSortBy) => sortBy.set(s),
          },
        },
      ],
    });

    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const announceSpy = vi.spyOn(liveAnnouncer, 'announce');

    const fixture = TestBed.createComponent(LaunchExplorerComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-launch-card-skeleton')).not.toBeNull();
    expect(root.querySelector('[role="status"]')).toBeNull();
    expect(root.querySelector('[aria-busy="true"]')).toBeNull();
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith('Carregando lançamentos.');

    lancamentos.set(LANCAMENTOS);
    isLoadingList.set(false);
    await fixture.whenStable();

    expect(root.querySelector('app-launch-card-skeleton')).toBeNull();
    expect(announceSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});
