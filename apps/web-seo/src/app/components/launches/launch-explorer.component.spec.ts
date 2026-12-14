import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { BAIRROS_BH, BairrosService, LANCAMENTOS, LancamentosService } from '../../core';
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
        objetivo: 'Investir',
      }),
    );
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);
    expect(component.objetivoFilter()).toBe('Investir');

    component.clearFilters();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.bairroFilter()).toBe('Todos');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.objetivoFilter()).toBeNull();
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
    ).find((el) => (el as HTMLElement).textContent?.includes('2 quartos')) as HTMLElement;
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

  it('offers Remover objetivo in empty state and clears only objetivo when clicked', async () => {
    await fixture.whenStable();

    component.selectNeighborhood('Estoril');
    await fixture.whenStable();
    component.selectObjetivo('Investir');
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('#resultados-lancamentos button'),
    ) as HTMLButtonElement[];
    const removeObjetivoBtn = buttons.find((btn) => btn.textContent?.includes('Remover objetivo'));
    expect(removeObjetivoBtn).toBeDefined();

    removeObjetivoBtn?.click();
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
    expect(component.bairroFilter()).toBe('Estoril');
    expect(component.filteredLancamentos().length).toBeGreaterThan(0);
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
});
