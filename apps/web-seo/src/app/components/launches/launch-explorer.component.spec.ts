import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

  it('canonicalizes known neighborhood queries on submit regardless of case or accents', async () => {
    await fixture.whenStable();

    component.onSearchSubmitted('  santa efigenia  ');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Santa Efigênia');
    expect(component.searchQuery()).toBe('Santa Efigênia');
    expect(component.hasActiveNeighborhood()).toBe(true);
    expect(component.selectedNeighborhoodLabel()).toBe('Bairro: Santa Efigênia');
  });

  it('replaces an active neighborhood when submitting a different launch query', async () => {
    await fixture.whenStable();

    component.selectNeighborhood('Estoril');
    await fixture.whenStable();
    expect(component.hasActiveNeighborhood()).toBe(true);

    component.onSearchSubmitted('Horizon');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Horizon');
    expect(component.searchQuery()).toBe('Horizon');
    expect(component.hasActiveNeighborhood()).toBe(false);
  });
});
