import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BairrosService, LancamentosService } from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(LaunchExplorerComponent);
    component = fixture.componentInstance;
  });

  it('updates search query and active state on search input change', async () => {
    await fixture.whenStable();
    expect(component.hasActiveFilters()).toBe(false);

    component.onSearchInputChange('Estoril');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Estoril');
    expect(component.searchQuery()).toBe('Estoril');
    expect(component.hasActiveFilters()).toBe(true);
  });

  it('resets all filters when clearFilters is called', async () => {
    await fixture.whenStable();
    component.onSearchInputChange('Estoril');
    component.selectTipologia('2 quartos');
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);

    component.clearFilters();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.hasActiveFilters()).toBe(false);
  });

  it('matches hyphenated neighborhood slugs in active neighborhood state, bairro guide, and filtered results', async () => {
    const lancamentosService = TestBed.inject(LancamentosService);
    const bairrosService = TestBed.inject(BairrosService);
    lancamentosService.lancamentos.set([...LANCAMENTOS]);
    bairrosService.bairros.set([...BAIRROS_BH]);

    await fixture.whenStable();
    component.onSearchSubmitted('santa-efigenia');
    await fixture.whenStable();

    expect(component.isNeighborhoodActive('Santa Efigênia')).toBe(true);
    expect(component.matchedBairroGuide()?.slug).toBe('santa-efigenia');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual(['upside-square']);
  });
});
