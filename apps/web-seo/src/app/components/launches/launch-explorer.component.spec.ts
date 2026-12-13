import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import {
  ANY_REGION_OPTION,
  BAIRROS_BH,
  BairrosService,
  CATALOG_TIPOLOGIA_FILTERS,
  GUIDED_TIPOLOGIA_OPTIONS,
  LANCAMENTOS,
  LancamentosService,
} from '../../core';
import { GuidedDiscoveryComponent } from '../hero/guided-discovery.component';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;
  let bairrosService: BairrosService;
  let lancamentosService: LancamentosService;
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
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
          },
        },
      ],
    });
    bairrosService = TestBed.inject(BairrosService);
    lancamentosService = TestBed.inject(LancamentosService);
    lancamentosService.lancamentos.set([...LANCAMENTOS]);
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

  it.each(['santa efigenia', 'Santa Efigênia', 'santa-efigenia'])(
    'matches neighborhood guide accent-insensitively for query "%s"',
    async (query) => {
      bairrosService.bairros.set([...BAIRROS_BH]);
      await fixture.whenStable();

      component.onSearchInputChange(query);
      await fixture.whenStable();

      expect(component.matchedBairroGuide()?.slug).toBe('santa-efigenia');
      expect(component.matchedBairroGuide()?.nome).toBe('Santa Efigênia');

      const guideLink = fixture.nativeElement.querySelector(
        'a[href="/bairros/santa-efigenia"]',
      ) as HTMLAnchorElement | null;
      expect(guideLink).not.toBeNull();
      expect(guideLink?.textContent).toContain('Ver guia completo do Santa Efigênia');
    },
  );

  it('omits neighborhood guides nav when bairros list is empty and renders it when populated', async () => {
    bairrosService.bairros.set([]);
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('nav[aria-label="Guias de bairros em BH"]'),
    ).toBeNull();

    bairrosService.bairros.set([...BAIRROS_BH]);
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Guias de bairros em BH"]',
    ) as HTMLElement | null;
    expect(nav).not.toBeNull();
    const links = Array.from(nav?.querySelectorAll('a') ?? []).map((a) => a.textContent?.trim());
    expect(links).toEqual(BAIRROS_BH.filter((b) => b.published !== false).map((b) => b.nome));
  });

  it('exposes shared guided and single typology options in the Tipologia listbox', async () => {
    await fixture.whenStable();
    expect(component.tipologiaFilters).toEqual(CATALOG_TIPOLOGIA_FILTERS);

    component.tipologiaMenuOpen.set(true);
    await fixture.whenStable();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#tipologia-filter-listbox [role="option"]'),
    ).map((el) => (el as HTMLElement).textContent?.replace('✓', '').trim());

    expect(options).toContain('Studio ou 1 quarto');
    expect(options).toContain('2 quartos com suíte');
    expect(options).toContain('Garden ou cobertura');
    expect(options).toContain('2 quartos');
    expect(options).toContain('Studio');
  });

  it('keeps Upside Square included for direct ?tipologia=2 quartos and displays active state', async () => {
    queryParamMap$.next(convertToParamMap({ tipologia: '2 quartos' }));
    await fixture.whenStable();

    expect(component.tipologiaFilter()).toBe('2 quartos');
    expect(component.selectedTipologiaLabel()).toBe('Tipologia: 2 quartos');
    expect(component.isTipologiaActive('2 quartos')).toBe(true);
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual([
      'Prime View',
      'Upside Square',
      'Horizon',
    ]);
  });

  it('shows Brumadinho 165 and the Prado guide banner for ?q=Prado', async () => {
    bairrosService.bairros.set([...BAIRROS_BH]);
    queryParamMap$.next(convertToParamMap({ q: 'Prado' }));
    await fixture.whenStable();

    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);
    expect(component.matchedBairroGuide()?.slug).toBe('prado');

    const guideLink = fixture.nativeElement.querySelector(
      'a[href="/bairros/prado"]',
    ) as HTMLAnchorElement | null;
    expect(guideLink).not.toBeNull();
    expect(guideLink?.textContent).toContain('Ver guia completo do Prado');
  });

  it('maintains 1:1 parity with GuidedDiscoveryComponent for every typology and neighborhood combination', async () => {
    const guidedFixture = TestBed.createComponent(GuidedDiscoveryComponent);
    const guided = guidedFixture.componentInstance;
    await guidedFixture.whenStable();

    const tipologias = [null, ...GUIDED_TIPOLOGIA_OPTIONS] as const;
    const regioes = [null, ...guided.regiaoOptions()] as const;

    for (const tipologia of tipologias) {
      for (const regiao of regioes) {
        guided.clearSelections();
        if (tipologia) {
          guided.toggleTipologia(tipologia);
        }
        if (regiao) {
          guided.toggleRegiao(regiao);
        }

        const expectedSlugs = guided.matchedLancamentos().map((item) => item.slug);
        const queryParams = guided.ctaQueryParams();

        if (expectedSlugs.length === 0) {
          expect(queryParams).toEqual({});
          continue;
        }

        queryParamMap$.next(convertToParamMap(queryParams));
        await fixture.whenStable();

        const catalogSlugs = component.filteredLancamentos().map((item) => item.slug);
        expect(catalogSlugs).toEqual(expectedSlugs);

        if (tipologia) {
          expect(component.tipologiaFilter()).toBe(tipologia);
          expect(component.selectedTipologiaLabel()).toBe(`Tipologia: ${tipologia}`);
          expect(component.isTipologiaActive(tipologia)).toBe(true);
        }
        if (regiao && regiao !== ANY_REGION_OPTION) {
          expect(component.searchQuery()).toBe(regiao);
          expect(component.isNeighborhoodActive(regiao)).toBe(true);
        }
      }
    }
  });
});
