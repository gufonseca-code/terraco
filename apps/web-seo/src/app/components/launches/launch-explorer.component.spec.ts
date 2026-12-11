import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(() => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
      ],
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

  it('frames the objetivo chip as relevance ranking and clears it on dismissal', async () => {
    queryParamMap$.next(convertToParamMap({ objetivo: 'Investir' }));
    await fixture.whenStable();

    const chip = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Remover ordenação por objetivo Investir"]',
    );
    expect(chip).not.toBeNull();
    expect(chip?.textContent).toContain('Ordenado para: Investir');

    chip?.click();
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
  });

  it('excludes objetivo from the empty-state heading term', async () => {
    queryParamMap$.next(convertToParamMap({ q: 'Bairro Inexistente', objetivo: 'Investir' }));
    await fixture.whenStable();

    expect(component.emptyStateTerm()).toBe('Bairro Inexistente');
    expect(component.searchedTerm()).toBe('Bairro Inexistente · Investir');
    const heading = (fixture.nativeElement as HTMLElement).querySelector(
      '#resultados-lancamentos h2',
    );
    expect(heading?.textContent?.trim()).toBe(
      'Ainda não temos lançamentos em "Bairro Inexistente" por aqui',
    );
  });
});
