import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BAIRROS_BH, BairrosService, LANCAMENTOS, LancamentosService } from '../../core';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;
  let bairrosService: BairrosService;
  let lancamentosService: LancamentosService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    bairrosService = TestBed.inject(BairrosService);
    lancamentosService = TestBed.inject(LancamentosService);
    router = TestBed.inject(Router);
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
    component.selectObjetivo('Investir');
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);
    expect(component.objetivoFilter()).toBe('Investir');

    component.clearFilters();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.tipologiaFilter()).toBe('Todas');
    expect(component.objetivoFilter()).toBeNull();
    expect(component.hasActiveFilters()).toBe(false);
  });

  it('renders Objetivo dropdown with options and updates filtered launches on selection', async () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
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

    component.selectObjetivoOption('Investir');
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBe('Investir');
    expect(component.selectedObjetivoLabel()).toBe('Objetivo: Investir');
    expect(component.filteredLancamentos().map((item) => item.slug)).toEqual([
      'upside-square',
      'brumadinho-165',
    ]);
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { objetivo: 'Investir' },
      }),
    );

    component.selectObjetivoOption('Todos');
    await fixture.whenStable();

    expect(component.objetivoFilter()).toBeNull();
    expect(component.selectedObjetivoLabel()).toBe('Objetivo: Todos');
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
    expect(component.searchQuery()).toBe('Estoril');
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
