import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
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
  let router: Router;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(() => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    const activatedRouteStub = {
      queryParamMap: queryParamMap$.asObservable(),
      get snapshot() {
        return { queryParamMap: queryParamMap$.value };
      },
    };

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: activatedRouteStub },
      ],
    });

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockImplementation(async (_commands, extras) => {
      const current: Record<string, string> = {};
      for (const key of queryParamMap$.value.keys) {
        const val = queryParamMap$.value.get(key);
        if (val !== null) {
          current[key] = val;
        }
      }
      const nextParams = extras?.queryParams ?? {};
      for (const [key, val] of Object.entries(nextParams)) {
        if (val === null || val === undefined || val === '') {
          delete current[key];
        } else {
          current[key] = String(val);
        }
      }
      queryParamMap$.next(convertToParamMap(current));
      return true;
    });

    bairrosService = TestBed.inject(BairrosService);
    lancamentosService = TestBed.inject(LancamentosService);
    lancamentosService.lancamentos.set([...LANCAMENTOS]);
    bairrosService.bairros.set([...BAIRROS_BH]);

    fixture = TestBed.createComponent(LaunchExplorerComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('updates search query and active state on search input change and debounces URL sync with replaceUrl', async () => {
    await fixture.whenStable();
    expect(component.hasActiveFilters()).toBe(false);

    vi.useFakeTimers();
    component.onSearchInputChange('Estoril');
    fixture.detectChanges();

    expect(component.searchInput()).toBe('Estoril');
    expect(component.searchQuery()).toBe('Estoril');
    expect(component.hasActiveFilters()).toBe(true);
    expect(queryParamMap$.value.get('q')).toBeNull();

    await vi.advanceTimersByTimeAsync(220);
    fixture.detectChanges();

    expect(queryParamMap$.value.get('q')).toBe('Estoril');
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ q: 'Estoril' }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it('preserves typed search text in input, signal, and URL across typology, neighborhood, and objective updates', async () => {
    await fixture.whenStable();

    component.onSearchInputChange('Prime');
    component.selectTipologia('2 quartos');
    component.selectObjetivo('Dar um upgrade');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(component.tipologiaFilter()).toBe('2 quartos');
    expect(component.objetivoFilter()).toBe('Dar um upgrade');
    expect(queryParamMap$.value.get('q')).toBe('Prime');
    expect(queryParamMap$.value.get('tipologia')).toBe('2 quartos');
    expect(queryParamMap$.value.get('objetivo')).toBe('Dar um upgrade');

    component.selectNeighborhood('Estoril');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(component.bairroFilter()).toBe('Estoril');
    expect(queryParamMap$.value.get('q')).toBe('Prime');
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(component.filteredLancamentos().map((l) => l.slug)).toEqual(['prime-view']);
    expect(component.matchedBairroGuide()?.slug).toBe('estoril');

    queryParamMap$.next(
      convertToParamMap({
        q: 'Prime',
        bairro: 'Estoril',
        tipologia: '2 quartos',
        objetivo: 'Dar um upgrade',
      }),
    );
    await fixture.whenStable();

    component.clearObjetivo();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(component.objetivoFilter()).toBeNull();
    expect(queryParamMap$.value.get('q')).toBe('Prime');
    expect(queryParamMap$.value.get('objetivo')).toBeNull();
  });

  it('clears only search text when clicking inline Limpar busca while keeping active filters', async () => {
    queryParamMap$.next(
      convertToParamMap({
        q: 'Prime',
        bairro: 'Estoril',
        tipologia: '2 quartos',
        objetivo: 'Dar um upgrade',
      }),
    );
    await fixture.whenStable();

    const clearSearchButton = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar busca"]',
    ) as HTMLButtonElement | null;
    expect(clearSearchButton).not.toBeNull();
    clearSearchButton?.click();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(component.bairroFilter()).toBe('Estoril');
    expect(component.tipologiaFilter()).toBe('2 quartos');
    expect(component.objetivoFilter()).toBe('Dar um upgrade');
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(queryParamMap$.value.get('tipologia')).toBe('2 quartos');
    expect(queryParamMap$.value.get('objetivo')).toBe('Dar um upgrade');
    expect(component.hasActiveFilters()).toBe(true);
  });

  it('clears only bairroFilter when selecting Todos os bairros without clearing typed search text', async () => {
    queryParamMap$.next(convertToParamMap({ q: 'Prime', bairro: 'Estoril' }));
    await fixture.whenStable();

    component.selectNeighborhoodOption('Todos');
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Todos');
    expect(component.hasActiveNeighborhood()).toBe(false);
    expect(queryParamMap$.value.get('bairro')).toBeNull();
    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(queryParamMap$.value.get('q')).toBe('Prime');
  });

  it('resets all filters and query params when clearFilters is called', async () => {
    queryParamMap$.next(
      convertToParamMap({
        q: 'Prime',
        bairro: 'Estoril',
        tipologia: '2 quartos',
        faixa: 'ate-500k',
        objetivo: 'Investir',
        ordem: 'menor-preco',
      }),
    );
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);
    expect(component.objetivoFilter()).toBe('Investir');
    expect(component.priceRangeFilter()).toBe('ate-500k');
    expect(component.sortOrder()).toBe('menor-preco');

    component.clearFilters();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.bairroFilter()).toBe('Todos');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.priceRangeFilter()).toBe('all');
    expect(component.objetivoFilter()).toBeNull();
    expect(component.sortOrder()).toBe('relevancia');
    expect(component.hasActiveFilters()).toBe(false);
    expect(queryParamMap$.value.keys).toEqual([]);
  });

  it('supports inbound ?bairro= links independently of ?q=', async () => {
    queryParamMap$.next(convertToParamMap({ bairro: 'Estoril' }));
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Estoril');
    expect(component.searchQuery()).toBe('');
    expect(component.searchInput()).toBe('');
    expect(component.hasActiveNeighborhood()).toBe(true);
    expect(component.selectedNeighborhoodLabel()).toBe('Bairro: Estoril');
    expect(component.matchedBairroGuide()?.slug).toBe('estoril');
    expect(component.filteredLancamentos().every((item) => item.bairro === 'Estoril')).toBe(true);
  });

  it('restores focus to trigger button after selecting neighborhood or tipologia with keyboard', async () => {
    await fixture.whenStable();

    const bairroTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="bairro-filter-listbox"]',
    ) as HTMLButtonElement;
    const tipologiaTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="tipologia-filter-listbox"]',
    ) as HTMLButtonElement;

    bairroTrigger.focus();
    bairroTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();

    const bairroListbox = fixture.nativeElement.querySelector(
      '#bairro-filter-listbox',
    ) as HTMLElement;
    expect(bairroListbox).not.toBeNull();

    bairroListbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    bairroListbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();

    expect(component.neighborhoodMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(bairroTrigger);

    tipologiaTrigger.focus();
    tipologiaTrigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    await fixture.whenStable();

    const tipologiaListbox = fixture.nativeElement.querySelector(
      '#tipologia-filter-listbox',
    ) as HTMLElement;
    expect(tipologiaListbox).not.toBeNull();

    tipologiaListbox.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    tipologiaListbox.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();

    expect(component.tipologiaMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(tipologiaTrigger);
  });

  it('flips dropdown panel to right-0 left-auto on 360px mobile viewports and clamps when both edges collide', async () => {
    await fixture.whenStable();

    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });

    try {
      const tipologiaTrigger = fixture.nativeElement.querySelector(
        'button[aria-controls="tipologia-filter-listbox"]',
      ) as HTMLButtonElement;
      const rectSpy = vi.spyOn(tipologiaTrigger, 'getBoundingClientRect').mockReturnValue({
        left: 166,
        right: 334,
        top: 200,
        bottom: 244,
        width: 168,
        height: 44,
        x: 166,
        y: 200,
        toJSON: () => ({}),
      });

      tipologiaTrigger.click();
      await fixture.whenStable();

      const tipologiaListbox = fixture.nativeElement.querySelector(
        '#tipologia-filter-listbox',
      ) as HTMLElement;
      expect(tipologiaListbox).not.toBeNull();
      expect(tipologiaListbox.className).toContain('max-w-[calc(100vw-2rem)]');
      expect(tipologiaListbox.className).toContain('right-0');
      expect(tipologiaListbox.className).toContain('left-auto');
      expect(tipologiaListbox.style.right).toBe('');

      // Simulate a narrower viewport where both left-0 (140 + 220 > 304) and right-0 (220 - 220 < 16) collide
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 });
      rectSpy.mockReturnValue({
        left: 140,
        right: 220,
        top: 200,
        bottom: 244,
        width: 80,
        height: 44,
        x: 140,
        y: 200,
        toJSON: () => ({}),
      });
      window.dispatchEvent(new Event('resize'));
      await fixture.whenStable();

      expect(tipologiaListbox.className).toContain('right-0');
      expect(tipologiaListbox.className).toContain('left-auto');
      expect(tipologiaListbox.style.right).toBe('-16px');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('transfers focus into listbox when opening via Enter/Space activation and dismisses on Tab focusout without stealing focus', async () => {
    await fixture.whenStable();

    const bairroTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="bairro-filter-listbox"]',
    ) as HTMLButtonElement;
    const tipologiaTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="tipologia-filter-listbox"]',
    ) as HTMLButtonElement;

    // Opening via button activation (Enter / Space triggers click on native button)
    bairroTrigger.focus();
    bairroTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    bairroTrigger.click();
    await fixture.whenStable();

    const bairroListbox = fixture.nativeElement.querySelector(
      '#bairro-filter-listbox',
    ) as HTMLElement;
    expect(component.neighborhoodMenuOpen()).toBe(true);
    expect(bairroListbox).not.toBeNull();
    expect(bairroListbox.contains(document.activeElement)).toBe(true);

    // Moving focus within the same dropdown wrapper keeps it open
    const secondOption = bairroListbox.querySelectorAll<HTMLElement>('[role="option"]')[1];
    bairroListbox.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: secondOption }),
    );
    await fixture.whenStable();
    expect(component.neighborhoodMenuOpen()).toBe(true);

    // Tabbing away to the next trigger closes the menu and leaves focus on the next trigger
    tipologiaTrigger.focus();
    bairroListbox.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: tipologiaTrigger }),
    );
    await fixture.whenStable();

    expect(component.neighborhoodMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(tipologiaTrigger);

    // Opening Tipologia via Space activation transfers focus into #tipologia-filter-listbox
    tipologiaTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    tipologiaTrigger.click();
    await fixture.whenStable();

    const tipologiaListbox = fixture.nativeElement.querySelector(
      '#tipologia-filter-listbox',
    ) as HTMLElement;
    expect(component.tipologiaMenuOpen()).toBe(true);
    expect(tipologiaListbox).not.toBeNull();
    expect(tipologiaListbox.contains(document.activeElement)).toBe(true);
  });

  it('invokes dropdown option selection handler once per mouse click', async () => {
    await fixture.whenStable();

    const bairroSpy = vi.spyOn(component, 'selectNeighborhoodOption');
    const tipologiaSpy = vi.spyOn(component, 'selectTipologiaOption');

    const bairroTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="bairro-filter-listbox"]',
    ) as HTMLButtonElement;
    bairroTrigger.click();
    await fixture.whenStable();

    const estorilOption = Array.from(
      fixture.nativeElement.querySelectorAll('#bairro-filter-listbox li[role="option"]'),
    ).find((el) => (el as HTMLElement).textContent?.includes('Estoril')) as HTMLElement;
    expect(estorilOption).toBeTruthy();
    estorilOption.click();
    await fixture.whenStable();

    expect(bairroSpy).toHaveBeenCalledTimes(1);
    expect(bairroSpy).toHaveBeenCalledWith('Estoril');
    expect(document.activeElement).toBe(bairroTrigger);

    const tipologiaTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="tipologia-filter-listbox"]',
    ) as HTMLButtonElement;
    tipologiaTrigger.click();
    await fixture.whenStable();

    const twoBedOption = Array.from(
      fixture.nativeElement.querySelectorAll('#tipologia-filter-listbox li[role="option"]'),
    ).find(
      (el) => (el as HTMLElement).textContent?.replace('✓', '').trim() === '2 quartos',
    ) as HTMLElement;
    expect(twoBedOption).toBeTruthy();
    twoBedOption.click();
    await fixture.whenStable();

    expect(tipologiaSpy).toHaveBeenCalledTimes(1);
    expect(tipologiaSpy).toHaveBeenCalledWith('2 quartos');
    expect(document.activeElement).toBe(tipologiaTrigger);
  });

  it('renders Objetivo dropdown with options and updates filtered launches on selection', async () => {
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector(
      'button[aria-controls="objetivo-filter-listbox"]',
    ) as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('Objetivo: Todos');

    trigger?.click();
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector(
      '#objetivo-filter-listbox',
    ) as HTMLElement | null;
    expect(listbox).not.toBeNull();
    const options = Array.from(listbox?.querySelectorAll('li') ?? []).map((li) =>
      li.textContent?.replace('✓', '').trim(),
    );
    expect(options).toEqual([
      'Todos os objetivos',
      'Sair do aluguel',
      'Dar um upgrade',
      'Investir',
    ]);

    const objetivoSpy = vi.spyOn(component, 'selectObjetivoOption');
    const investirOption = Array.from(
      fixture.nativeElement.querySelectorAll('#objetivo-filter-listbox li[role="option"]'),
    ).find((el) => (el as HTMLElement).textContent?.includes('Investir')) as HTMLElement;
    expect(investirOption).toBeTruthy();
    investirOption.click();
    await fixture.whenStable();

    expect(objetivoSpy).toHaveBeenCalledTimes(1);
    expect(objetivoSpy).toHaveBeenCalledWith('Investir');
    expect(document.activeElement).toBe(trigger);
    expect(component.objetivoFilter()).toBe('Investir');
    expect(component.selectedObjetivoLabel()).toBe('Objetivo: Investir');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
      'upside-square',
      'brumadinho-165',
    ]);
    expect(queryParamMap$.value.get('objetivo')).toBe('Investir');

    component.selectObjetivoOption('Todos');
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
    expect(component.selectedObjetivoLabel()).toBe('Objetivo: Todos');
    expect(queryParamMap$.value.get('objetivo')).toBeNull();
    expect(component.filteredLancamentos()).toHaveLength(LANCAMENTOS.length);
  });

  it('renders removable filter chips in empty state and clears only objetivo when clicking the Objetivo chip', async () => {
    await fixture.whenStable();

    component.selectNeighborhood('Estoril');
    await fixture.whenStable();
    component.selectObjetivo('Investir');
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);
    expect(component.emptyStateHeading()).toBe('Nenhum lançamento combina com esses filtros');

    const chips = Array.from(
      fixture.nativeElement.querySelectorAll(
        '#resultados-lancamentos [role="group"][aria-label="Filtros ativos"] button',
      ),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.textContent?.replace('×', '').trim())).toEqual([
      'Bairro: Estoril',
      'Objetivo: Investir',
    ]);

    const removeObjetivoChip = chips.find((btn) => btn.textContent?.includes('Objetivo: Investir'));
    expect(removeObjetivoChip).toBeDefined();

    removeObjetivoChip?.click();
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
    expect(component.bairroFilter()).toBe('Estoril');
    expect(queryParamMap$.value.get('objetivo')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(component.filteredLancamentos().length).toBeGreaterThan(0);
  });

  it('shows attribute-aware heading and removable chips for Cobertura + Até R$ 350 mil and recovers Brumadinho 165 on chip click', async () => {
    queryParamMap$.next(convertToParamMap({ tipologia: 'Cobertura', faixa: 'ate-350k' }));
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);

    const heading = fixture.nativeElement.querySelector(
      '#resultados-lancamentos h2',
    ) as HTMLElement | null;
    expect(heading?.textContent?.trim()).toBe('Nenhum lançamento combina com esses filtros');
    expect(component.searchedTerm()).toBe('Cobertura · Até R$ 350 mil');
    expect(component.whatsappConciergeHref()).toContain(
      encodeURIComponent('Cobertura · Até R$ 350 mil'),
    );

    const chips = Array.from(
      fixture.nativeElement.querySelectorAll(
        '#resultados-lancamentos [role="group"][aria-label="Filtros ativos"] button',
      ),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.textContent?.replace('×', '').trim())).toEqual([
      'Tipologia: Cobertura',
      'Faixa de valor: Até R$ 350 mil',
    ]);

    chips[0]?.click();
    await fixture.whenStable();

    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.priceRangeFilter()).toBe('ate-350k');
    expect(queryParamMap$.value.get('tipologia')).toBeNull();
    expect(queryParamMap$.value.get('faixa')).toBe('ate-350k');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);
  });

  it('keeps location phrasing for a zero-launch neighborhood alone and renders removable Bairro chip', async () => {
    queryParamMap$.next(convertToParamMap({ bairro: 'Buritis' }));
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);

    const heading = fixture.nativeElement.querySelector(
      '#resultados-lancamentos h2',
    ) as HTMLElement | null;
    expect(heading?.textContent?.trim()).toBe('Ainda não temos lançamentos em "Buritis" por aqui');

    const chips = Array.from(
      fixture.nativeElement.querySelectorAll(
        '#resultados-lancamentos [role="group"][aria-label="Filtros ativos"] button',
      ),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.textContent?.replace('×', '').trim())).toEqual([
      'Bairro: Buritis',
    ]);

    chips[0]?.click();
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Todos');
    expect(queryParamMap$.value.get('bairro')).toBeNull();
    expect(component.filteredLancamentos()).toHaveLength(LANCAMENTOS.length);
  });

  it('renders and clears all five active filter chips (q, bairro, tipologia, faixa, objetivo) individually', async () => {
    queryParamMap$.next(
      convertToParamMap({
        q: 'Inexistente',
        bairro: 'Estoril',
        tipologia: 'Cobertura',
        faixa: 'ate-350k',
        objetivo: 'Investir',
      }),
    );
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);
    expect(component.activeEmptyStateChips().map((chip) => chip.label)).toEqual([
      'Busca: Inexistente',
      'Bairro: Estoril',
      'Tipologia: Cobertura',
      'Faixa de valor: Até R$ 350 mil',
      'Objetivo: Investir',
    ]);

    component.removeActiveFilterChip('q');
    await fixture.whenStable();
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();

    component.removeActiveFilterChip('faixa');
    await fixture.whenStable();
    expect(component.priceRangeFilter()).toBe('all');
    expect(queryParamMap$.value.get('faixa')).toBeNull();

    component.removeActiveFilterChip('tipologia');
    await fixture.whenStable();
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(queryParamMap$.value.get('tipologia')).toBeNull();

    component.removeActiveFilterChip('bairro');
    await fixture.whenStable();
    expect(component.bairroFilter()).toBe('Todos');
    expect(queryParamMap$.value.get('bairro')).toBeNull();
    expect(component.objetivoFilter()).toBe('Investir');
  });

  it('renders generic empty-state heading and omits filter chips when catalog is empty with no filters', async () => {
    lancamentosService.lancamentos.set([]);
    await fixture.whenStable();

    const heading = fixture.nativeElement.querySelector(
      '#resultados-lancamentos h2',
    ) as HTMLElement | null;
    expect(heading?.textContent?.trim()).toBe('Nenhum lançamento encontrado');
    expect(
      fixture.nativeElement.querySelector(
        '#resultados-lancamentos [role="group"][aria-label="Filtros ativos"]',
      ),
    ).toBeNull();
  });

  it('ignores unknown objetivo values without hiding the catalog', async () => {
    await fixture.whenStable();

    component.selectObjetivo('valor-desconhecido');
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
    expect(component.hasActiveFilters()).toBe(false);
    expect(component.filteredLancamentos()).toHaveLength(LANCAMENTOS.length);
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
      fixture.nativeElement.querySelector('nav[aria-label="Guias de bairros no catálogo"]'),
    ).toBeNull();

    bairrosService.bairros.set([...BAIRROS_BH]);
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Guias de bairros no catálogo"]',
    ) as HTMLElement | null;
    expect(nav).not.toBeNull();
    const links = Array.from(nav?.querySelectorAll('a') ?? []).map((a) => a.textContent?.trim());
    expect(links).toEqual(BAIRROS_BH.filter((b) => b.published !== false).map((b) => b.nome));
  });

  it('exposes exactly 6 distinct typology options in the Tipologia listbox while still honoring guided query aliases', async () => {
    await fixture.whenStable();
    expect(component.tipologiaFilters).toEqual(CATALOG_TIPOLOGIA_FILTERS);
    expect(component.tipologiaFilters).toHaveLength(6);

    component.tipologiaMenuOpen.set(true);
    await fixture.whenStable();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#tipologia-filter-listbox [role="option"]'),
    ).map((el) => (el as HTMLElement).textContent?.replace('✓', '').trim());

    expect(options).toEqual([
      'Todas as tipologias',
      'Studio',
      '1 quarto',
      '2 quartos',
      'Garden',
      'Cobertura',
    ]);
    expect(options).not.toContain('2 quartos com suíte');

    queryParamMap$.next(convertToParamMap({ tipologia: '2 quartos com suíte' }));
    await fixture.whenStable();

    expect(component.tipologiaFilter()).toBe('2 quartos com suíte');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual([
      'Prime View',
      'Upside Square',
      'Horizon',
    ]);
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

  it('promotes direct ?q=Estoril to ?bairro=Estoril with replaceUrl and empty search input', async () => {
    queryParamMap$.next(convertToParamMap({ q: 'Estoril' }));
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Estoril');
    expect(component.selectedNeighborhoodLabel()).toBe('Bairro: Estoril');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ q: null, bairro: 'Estoril' }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual(['prime-view']);
  });

  it('promotes accent-less and slug neighborhood queries into canonical bairro values', async () => {
    queryParamMap$.next(convertToParamMap({ q: 'santa-efigenia' }));
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Santa Efigênia');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Santa Efigênia');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual(['upside-square']);
  });

  it('clears neighborhood q when both q and bairro are present to prevent zero-result collisions', async () => {
    queryParamMap$.next(convertToParamMap({ q: 'Estoril', bairro: 'Prado' }));
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Prado');
    expect(component.selectedNeighborhoodLabel()).toBe('Bairro: Prado');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Prado');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);
  });

  it('clears neighborhood searchInput when switching neighborhoods via dropdown while preserving launch-name queries', async () => {
    await fixture.whenStable();

    component.onSearchInputChange('Estoril');
    await fixture.whenStable();
    expect(component.searchInput()).toBe('Estoril');

    component.selectNeighborhood('Prado');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.bairroFilter()).toBe('Prado');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Prado');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);

    component.onSearchInputChange('Prime');
    component.selectNeighborhood('Estoril');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(component.bairroFilter()).toBe('Estoril');
    expect(queryParamMap$.value.get('q')).toBe('Prime');
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual(['prime-view']);
  });

  it('routes search bar neighborhoodSelected events to bairro filter and clears searchInput', async () => {
    await fixture.whenStable();

    const searchInputEl = fixture.nativeElement.querySelector(
      '#explorer-search',
    ) as HTMLInputElement;
    expect(searchInputEl).not.toBeNull();

    searchInputEl.dispatchEvent(new FocusEvent('focus'));
    searchInputEl.value = 'Prad';
    searchInputEl.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    const option = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Bairros"] [role="option"]',
    ) as HTMLElement | null;
    expect(option).not.toBeNull();
    option?.click();
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Prado');
    expect(component.selectedNeighborhoodLabel()).toBe('Bairro: Prado');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Prado');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual(['Brumadinho 165']);
  });

  it('filters by Faixa de valor and sorts via Ordenar with URL query param persistence', async () => {
    await fixture.whenStable();

    const priceTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="faixa-filter-listbox"]',
    ) as HTMLButtonElement | null;
    expect(priceTrigger).not.toBeNull();
    priceTrigger?.click();
    await fixture.whenStable();

    const ate500Option = Array.from(
      fixture.nativeElement.querySelectorAll('#faixa-filter-listbox li[role="option"]'),
    ).find((el) => (el as HTMLElement).textContent?.includes('Até R$ 500 mil')) as HTMLElement;
    expect(ate500Option).toBeTruthy();
    ate500Option.click();
    await fixture.whenStable();

    expect(component.priceRangeFilter()).toBe('ate-500k');
    expect(component.selectedPriceTierLabel()).toBe('Faixa de valor: Até R$ 500 mil');
    expect(queryParamMap$.value.get('faixa')).toBe('ate-500k');
    expect(component.filteredLancamentos().map((item) => item.nome)).not.toContain('Upside Square');

    const sortTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="ordem-sort-listbox"]',
    ) as HTMLButtonElement | null;
    expect(sortTrigger).not.toBeNull();
    sortTrigger?.click();
    await fixture.whenStable();

    const menorPrecoOption = Array.from(
      fixture.nativeElement.querySelectorAll('#ordem-sort-listbox li[role="option"]'),
    ).find((el) => (el as HTMLElement).textContent?.includes('Menor preço')) as HTMLElement;
    expect(menorPrecoOption).toBeTruthy();
    menorPrecoOption.click();
    await fixture.whenStable();

    expect(component.sortOrder()).toBe('menor-preco');
    expect(component.selectedSortLabel()).toBe('Ordenar: Menor preço');
    expect(queryParamMap$.value.get('ordem')).toBe('menor-preco');
    expect(component.filteredLancamentos().map((item) => item.nome)).toEqual([
      'Brumadinho 165',
      'Horizon',
      'Prime View',
    ]);
  });

  it('shows grouped Lançamentos and Bairros suggestions for Prime and Buritis with keyboard navigation', async () => {
    await fixture.whenStable();

    const searchInputEl = fixture.nativeElement.querySelector(
      '#explorer-search',
    ) as HTMLInputElement;
    expect(searchInputEl).not.toBeNull();

    searchInputEl.dispatchEvent(new FocusEvent('focus'));
    searchInputEl.value = 'Prime';
    searchInputEl.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    const launchOption = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Lançamentos"] [role="option"]',
    ) as HTMLElement | null;
    expect(launchOption).not.toBeNull();
    expect(launchOption?.textContent).toContain('Prime View');
    expect(launchOption?.textContent).toContain('Estoril');

    searchInputEl.value = 'Buritis';
    searchInputEl.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    const buritisOption = fixture.nativeElement.querySelector(
      '[role="group"][aria-label="Bairros"] [role="option"]',
    ) as HTMLElement | null;
    expect(buritisOption).not.toBeNull();
    expect(buritisOption?.textContent).toContain('Buritis');
    expect(buritisOption?.textContent).toContain('Ver guia');

    searchInputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    expect(buritisOption?.getAttribute('aria-selected')).toBe('true');

    searchInputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(router.navigate).toHaveBeenCalledWith(['/bairros', 'buritis']);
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
          expect(component.bairroFilter()).toBe(regiao);
          expect(component.isNeighborhoodActive(regiao)).toBe(true);
        }
      }
    }
  });

  it('handles keyboard focus entry, Escape restoration, focusout dismissal, trigger classes, and 390px alignment across all five menus', async () => {
    await fixture.whenStable();

    const listboxIds = [
      'bairro-filter-listbox',
      'tipologia-filter-listbox',
      'faixa-filter-listbox',
      'objetivo-filter-listbox',
      'ordem-sort-listbox',
    ] as const;

    const triggers = listboxIds.map(
      (id) =>
        fixture.nativeElement.querySelector(
          `button[aria-controls="${id}"]`,
        ) as HTMLButtonElement | null,
    );

    for (const trigger of triggers) {
      expect(trigger).not.toBeNull();
      expect(trigger?.classList.contains('terraco-dropdown-trigger')).toBe(true);
      expect(trigger?.classList.contains('terraco-btn')).toBe(false);
    }

    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });

    try {
      const outsideButton = document.createElement('button');
      document.body.appendChild(outsideButton);

      try {
        for (let i = 0; i < listboxIds.length; i++) {
          const listboxId = listboxIds[i];
          const trigger = triggers[i]!;

          vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
            left: 190,
            right: 370,
            top: 200,
            bottom: 244,
            width: 180,
            height: 44,
            x: 190,
            y: 200,
            toJSON: () => ({}),
          });

          // 1. Open via ArrowDown -> focus enters listbox, right-0 alignment on 390px viewport
          trigger.focus();
          trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
          await fixture.whenStable();

          let listbox = fixture.nativeElement.querySelector(`#${listboxId}`) as HTMLElement | null;
          expect(listbox).not.toBeNull();
          expect(listbox?.contains(document.activeElement)).toBe(true);
          expect(listbox?.className).toContain('max-w-[calc(100vw-2rem)]');
          expect(listbox?.className).toContain('right-0');
          expect(listbox?.className).toContain('left-auto');

          // 2. Escape closes menu and returns focus to trigger
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await fixture.whenStable();

          expect(fixture.nativeElement.querySelector(`#${listboxId}`)).toBeNull();
          expect(document.activeElement).toBe(trigger);

          // 3. Open via click (same path as Enter/Space) -> focus enters listbox
          trigger.click();
          await fixture.whenStable();

          listbox = fixture.nativeElement.querySelector(`#${listboxId}`) as HTMLElement | null;
          expect(listbox).not.toBeNull();
          expect(listbox?.contains(document.activeElement)).toBe(true);

          // 4. Tab/Shift+Tab focusout outside wrapper closes menu without stealing focus
          outsideButton.focus();
          listbox?.dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: outsideButton }),
          );
          await fixture.whenStable();

          expect(fixture.nativeElement.querySelector(`#${listboxId}`)).toBeNull();
          expect(document.activeElement).toBe(outsideButton);
        }
      } finally {
        outsideButton.remove();
      }
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('pins every composite GUIDED_TIPOLOGIA_OPTIONS value with aria-selected, checkmark, and keyboard focus', async () => {
    await fixture.whenStable();

    const tipologiaTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="tipologia-filter-listbox"]',
    ) as HTMLButtonElement;
    expect(tipologiaTrigger).not.toBeNull();

    for (const guidedTipologia of GUIDED_TIPOLOGIA_OPTIONS) {
      component.closeMenus();
      queryParamMap$.next(convertToParamMap({ tipologia: guidedTipologia }));
      await fixture.whenStable();

      // Open via ArrowDown and verify focus lands on pinned active option
      tipologiaTrigger.focus();
      tipologiaTrigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
      await fixture.whenStable();

      const options = Array.from(
        fixture.nativeElement.querySelectorAll('#tipologia-filter-listbox li[role="option"]'),
      ) as HTMLElement[];

      expect(options).toHaveLength(7);
      expect(options[0].getAttribute('aria-selected')).toBe('false');
      expect(options[0].textContent).not.toContain('✓');

      const pinnedOption = options[1];
      expect(pinnedOption.textContent).toContain(guidedTipologia);
      expect(pinnedOption.textContent).toContain('Seleção guiada');
      expect(pinnedOption.textContent).toContain('✓');
      expect(pinnedOption.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(pinnedOption);

      const selectedOptions = options.filter((el) => el.getAttribute('aria-selected') === 'true');
      expect(selectedOptions).toEqual([pinnedOption]);

      // Close and reopen via Enter activation (native button triggers click) and verify focus lands on pinned active option
      component.closeMenus();
      await fixture.whenStable();

      tipologiaTrigger.focus();
      tipologiaTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      tipologiaTrigger.click();
      await fixture.whenStable();

      const reopenedPinnedOption = fixture.nativeElement.querySelectorAll(
        '#tipologia-filter-listbox li[role="option"]',
      )[1] as HTMLElement;
      expect(reopenedPinnedOption.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(reopenedPinnedOption);
    }
  });

  it('pins guide-only Buritis via ?bairro=Buritis and ?q=Buritis with aria-selected, checkmark, and keyboard focus', async () => {
    bairrosService.bairros.set([...BAIRROS_BH]);
    await fixture.whenStable();

    const bairroTrigger = fixture.nativeElement.querySelector(
      'button[aria-controls="bairro-filter-listbox"]',
    ) as HTMLButtonElement;
    expect(bairroTrigger).not.toBeNull();

    for (const params of [{ bairro: 'Buritis' }, { q: 'Buritis' }]) {
      component.closeMenus();
      queryParamMap$.next(convertToParamMap(params));
      await fixture.whenStable();

      expect(component.bairroFilter()).toBe('Buritis');
      expect(component.selectedNeighborhoodOptionValue()).toBe('Buritis');

      // Open via ArrowDown
      bairroTrigger.focus();
      bairroTrigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
      await fixture.whenStable();

      const options = Array.from(
        fixture.nativeElement.querySelectorAll('#bairro-filter-listbox li[role="option"]'),
      ) as HTMLElement[];

      expect(options[0].textContent).toContain('Todos os bairros');
      expect(options[0].getAttribute('aria-selected')).toBe('false');
      expect(options[0].textContent).not.toContain('✓');

      const pinnedBuritis = options[1];
      expect(pinnedBuritis.textContent).toContain('Buritis');
      expect(pinnedBuritis.textContent).toContain('Sem lançamentos');
      expect(pinnedBuritis.textContent).toContain('✓');
      expect(pinnedBuritis.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(pinnedBuritis);

      const selectedOptions = options.filter((el) => el.getAttribute('aria-selected') === 'true');
      expect(selectedOptions).toEqual([pinnedBuritis]);

      // Close and reopen via Enter activation (native button triggers click)
      component.closeMenus();
      await fixture.whenStable();

      bairroTrigger.focus();
      bairroTrigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      bairroTrigger.click();
      await fixture.whenStable();

      const reopenedBuritis = fixture.nativeElement.querySelectorAll(
        '#bairro-filter-listbox li[role="option"]',
      )[1] as HTMLElement;
      expect(reopenedBuritis.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(reopenedBuritis);
    }
  });

  it('removes pinned Tipologia and Bairro options when selecting standard options or clearing filters', async () => {
    bairrosService.bairros.set([...BAIRROS_BH]);
    queryParamMap$.next(convertToParamMap({ tipologia: 'Studio ou 1 quarto', bairro: 'Buritis' }));
    await fixture.whenStable();

    expect(component.visibleTipologiaOptions()).toHaveLength(7);
    expect(component.visibleNeighborhoodOptions().some((opt) => opt.value === 'Buritis')).toBe(
      true,
    );

    // Selecting a standard tipologia option removes the pinned row
    component.selectTipologiaOption('Studio');
    await fixture.whenStable();

    component.tipologiaMenuOpen.set(true);
    await fixture.whenStable();
    const studioOptions = Array.from(
      fixture.nativeElement.querySelectorAll('#tipologia-filter-listbox li[role="option"]'),
    ) as HTMLElement[];
    expect(studioOptions).toHaveLength(6);
    expect(studioOptions.some((el) => el.textContent?.includes('Studio ou 1 quarto'))).toBe(false);

    // Re-activate pinned tipologia and select 'Todas'
    queryParamMap$.next(convertToParamMap({ tipologia: 'Studio ou 1 quarto', bairro: 'Buritis' }));
    await fixture.whenStable();
    expect(component.visibleTipologiaOptions()).toHaveLength(7);

    component.selectTipologiaOption('Todas');
    await fixture.whenStable();
    expect(component.visibleTipologiaOptions()).toHaveLength(6);

    // Re-activate both pinned filters and click Limpar filtros
    queryParamMap$.next(convertToParamMap({ tipologia: 'Garden ou cobertura', bairro: 'Buritis' }));
    await fixture.whenStable();
    expect(component.visibleTipologiaOptions()).toHaveLength(7);
    expect(component.visibleNeighborhoodOptions().some((opt) => opt.value === 'Buritis')).toBe(
      true,
    );

    component.clearFilters();
    await fixture.whenStable();

    expect(component.visibleTipologiaOptions()).toHaveLength(6);
    expect(component.visibleNeighborhoodOptions().some((opt) => opt.value === 'Buritis')).toBe(
      false,
    );
    expect(component.selectedNeighborhoodOptionValue()).toBe('Todos');
  });

  it('promotes direct ?q=2 quartos, ?q=2 suites, and ?q=1 quarto into ?tipologia= with active state and matching launches', async () => {
    for (const [rawQ, expectedTipologia] of [
      ['2 quartos', '2 quartos'],
      ['2 suites', '2 quartos'],
      ['1 quarto', '1 quarto'],
    ] as const) {
      queryParamMap$.next(convertToParamMap({ q: rawQ }));
      await fixture.whenStable();

      expect(component.tipologiaFilter()).toBe(expectedTipologia);
      expect(component.selectedTipologiaLabel()).toBe(`Tipologia: ${expectedTipologia}`);
      expect(component.isTipologiaActive(expectedTipologia)).toBe(true);
      expect(component.searchInput()).toBe('');
      expect(component.searchQuery()).toBe('');
      expect(queryParamMap$.value.get('q')).toBeNull();
      expect(queryParamMap$.value.get('tipologia')).toBe(expectedTipologia);
      expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
      ]);
    }
  });

  it('promotes submitted typology queries while preserving an active neighborhood filter', async () => {
    queryParamMap$.next(convertToParamMap({ bairro: 'Estoril' }));
    await fixture.whenStable();

    component.onSearchSubmitted('garden');
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('Estoril');
    expect(component.tipologiaFilter()).toBe('Garden');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('bairro')).toBe('Estoril');
    expect(queryParamMap$.value.get('tipologia')).toBe('Garden');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual(['prime-view']);
  });

  it('preserves live-typed typology text during debounce while matching all launches immediately', async () => {
    await fixture.whenStable();

    vi.useFakeTimers();
    component.onSearchInputChange('2 quartos');
    fixture.detectChanges();

    expect(component.searchInput()).toBe('2 quartos');
    expect(component.searchQuery()).toBe('2 quartos');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
      'prime-view',
      'upside-square',
      'horizon',
    ]);

    await vi.advanceTimersByTimeAsync(220);
    fixture.detectChanges();

    expect(component.searchInput()).toBe('2 quartos');
    expect(component.searchQuery()).toBe('2 quartos');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(queryParamMap$.value.get('q')).toBe('2 quartos');
    expect(queryParamMap$.value.get('tipologia')).toBeNull();
  });

  it('clears a known typology search input when changing or clearing the Tipologia dropdown directly', async () => {
    await fixture.whenStable();

    component.onSearchInputChange('2 quartos');
    await fixture.whenStable();
    expect(component.searchInput()).toBe('2 quartos');

    component.selectTipologia('Studio');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.tipologiaFilter()).toBe('Studio');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('tipologia')).toBe('Studio');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
      'upside-square',
      'brumadinho-165',
    ]);

    component.onSearchInputChange('1 quarto');
    await fixture.whenStable();
    expect(component.searchInput()).toBe('1 quarto');

    component.selectTipologia('Todas');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('tipologia')).toBeNull();
  });

  it('clears typology q when both q and tipologia are present in the URL to prevent collisions', async () => {
    queryParamMap$.next(convertToParamMap({ q: '2 quartos', tipologia: 'Studio' }));
    await fixture.whenStable();

    expect(component.tipologiaFilter()).toBe('Studio');
    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(queryParamMap$.value.get('q')).toBeNull();
    expect(queryParamMap$.value.get('tipologia')).toBe('Studio');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
      'upside-square',
      'brumadinho-165',
    ]);
  });
});
