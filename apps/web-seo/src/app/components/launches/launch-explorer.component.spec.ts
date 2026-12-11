import { IMAGE_LOADER } from '@angular/common';
import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import {
  BairrosService,
  type LancamentoParkingFilter,
  type LancamentoSortBy,
  LancamentosService,
  filterLancamentos,
} from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchExplorerComponent } from './launch-explorer.component';

describe('LaunchExplorerComponent', () => {
  let fixture: ComponentFixture<LaunchExplorerComponent>;
  let component: LaunchExplorerComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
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

  it('renders a distinct neighborhood guides nav landmark for the catalog placement', async () => {
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector(
      'app-neighborhood-guides-nav nav',
    ) as HTMLElement | null;
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute('aria-label')).toBe('Guias de bairros no catálogo');
  });

  it('marks the bg-brand concierge WhatsApp banner as a dark surface and uses inverse light CTA styling', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;
    const conciergeSection = hostEl.querySelector<HTMLElement>(
      'section[aria-labelledby="catalogo-concierge-heading"]',
    );
    expect(conciergeSection).not.toBeNull();
    expect(conciergeSection?.classList.contains('bg-brand')).toBe(true);
    expect(conciergeSection?.getAttribute('data-surface')).toBe('dark');

    const ctaLink = conciergeSection?.querySelector<HTMLAnchorElement>('a');
    expect(ctaLink).not.toBeNull();
    expect(ctaLink?.classList.contains('terraco-btn')).toBe(true);
    expect(ctaLink?.classList.contains('bg-canvas')).toBe(true);
    expect(ctaLink?.classList.contains('text-ink')).toBe(true);
    expect(ctaLink?.classList.contains('font-medium')).toBe(true);
    expect(ctaLink?.classList.contains('hover:bg-surface')).toBe(true);
    expect(ctaLink?.classList.contains('bg-action')).toBe(false);
    expect(ctaLink?.classList.contains('hover:bg-action-hover')).toBe(false);
  });

  it('moves focus into neighborhood listbox on Enter/Space/ArrowDown and restores trigger focus on selection and Escape', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="bairro-filter-listbox"]',
      )!;
      expect(trigger).not.toBeNull();

      // Open with Enter
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(true);
      const listbox = hostEl.querySelector<HTMLElement>('#bairro-filter-listbox')!;
      expect(listbox.contains(document.activeElement)).toBe(true);

      // Select an option -> closes menu and returns focus to trigger
      component.selectNeighborhoodOption('Estoril');
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);

      // Open with Space and close with Escape -> returns focus to trigger
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(true);
      const reopenedListbox = hostEl.querySelector<HTMLElement>('#bairro-filter-listbox')!;
      expect(reopenedListbox.contains(document.activeElement)).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });

  it('moves focus into tipologia listbox on keyboard activation and restores trigger focus on selection', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();
      const trigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="tipologia-filter-listbox"]',
      )!;
      expect(trigger).not.toBeNull();

      // Open via ArrowUp
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await fixture.whenStable();

      expect(component.tipologiaMenuOpen()).toBe(true);
      const listbox = hostEl.querySelector<HTMLElement>('#tipologia-filter-listbox')!;
      expect(listbox.contains(document.activeElement)).toBe(true);

      // Select an option -> closes menu and returns focus to trigger
      component.selectTipologiaOption('2 quartos');
      await fixture.whenStable();

      expect(component.tipologiaMenuOpen()).toBe(false);
      expect(document.activeElement).toBe(trigger);
    } finally {
      hostEl.remove();
    }
  });

  it('closes neighborhood and tipologia dropdowns when clicking new or already-selected ngOption items', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    try {
      await fixture.whenStable();

      const neighborhoodTrigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="bairro-filter-listbox"]',
      )!;
      neighborhoodTrigger.click();
      await fixture.whenStable();
      expect(component.neighborhoodMenuOpen()).toBe(true);

      // Clicking the already-selected "Todos os bairros" option closes the menu
      const todosOption = hostEl.querySelector<HTMLElement>(
        '#bairro-filter-listbox [role="option"]',
      )!;
      todosOption.click();
      await fixture.whenStable();
      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(component.hasActiveNeighborhood()).toBe(false);

      // Reopen and click a different neighborhood option
      neighborhoodTrigger.click();
      await fixture.whenStable();
      const options = Array.from(
        hostEl.querySelectorAll<HTMLElement>('#bairro-filter-listbox [role="option"]'),
      );
      const secondOption = options[1];
      expect(secondOption).toBeDefined();
      if (!secondOption) return;
      const expectedBairro = secondOption.textContent?.trim() ?? '';
      secondOption.click();
      await fixture.whenStable();
      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(component.bairroFilter()).toBe(expectedBairro);
      expect(component.searchQuery()).toBe('');

      // Reopen and click the same already-selected neighborhood option -> stays selected and closes
      neighborhoodTrigger.click();
      await fixture.whenStable();
      const selectedOption = hostEl.querySelector<HTMLElement>(
        '#bairro-filter-listbox [role="option"][aria-selected="true"]',
      )!;
      expect(selectedOption).not.toBeNull();
      selectedOption.click();
      await fixture.whenStable();
      expect(component.neighborhoodMenuOpen()).toBe(false);
      expect(component.bairroFilter()).toBe(expectedBairro);

      // Same verification for tipologia dropdown
      const tipologiaTrigger = hostEl.querySelector<HTMLButtonElement>(
        'button[aria-controls="tipologia-filter-listbox"]',
      )!;
      tipologiaTrigger.click();
      await fixture.whenStable();
      expect(component.tipologiaMenuOpen()).toBe(true);

      const tipologiaOptions = Array.from(
        hostEl.querySelectorAll<HTMLElement>('#tipologia-filter-listbox [role="option"]'),
      );
      tipologiaOptions[0]?.click();
      await fixture.whenStable();
      expect(component.tipologiaMenuOpen()).toBe(false);
      expect(component.tipologiaFilter()).toBe('Todas');

      tipologiaTrigger.click();
      await fixture.whenStable();
      const reopenedTipologiaOptions = Array.from(
        hostEl.querySelectorAll<HTMLElement>('#tipologia-filter-listbox [role="option"]'),
      );
      reopenedTipologiaOptions[1]?.click();
      await fixture.whenStable();
      expect(component.tipologiaMenuOpen()).toBe(false);
      expect(component.tipologiaFilter()).toBe('Studio');
    } finally {
      hostEl.remove();
    }
  });

  it('marks only the first catalog launch card as priority and keeps subsequent cards lazy', async () => {
    TestBed.resetTestingModule();
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            filteredLancamentos: lancamentosSignal,
            quickNeighborhoods: signal(['Estoril', 'Prado']).asReadonly(),
            searchQuery: signal('').asReadonly(),
            bairroFilter: signal('').asReadonly(),
            activeFilter: signal('Todos').asReadonly(),
            tipologiaFilter: signal('Todas').asReadonly(),
            objetivoFilter: signal<string | null>(null).asReadonly(),
            maxPriceFilter: signal<number | null>(null).asReadonly(),
            minAreaFilter: signal<number | null>(null).asReadonly(),
            parkingFilter: signal<'todas'>('todas').asReadonly(),
            deliveryYearFilter: signal<number | null>(null).asReadonly(),
            sortBy: signal<'relevancia'>('relevancia').asReadonly(),
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: () => undefined,
            setBairroFilter: () => undefined,
            setActiveFilter: () => undefined,
            setTipologiaFilter: () => undefined,
            setObjetivoFilter: () => undefined,
            setMaxPriceFilter: () => undefined,
            setMinAreaFilter: () => undefined,
            setParkingFilter: () => undefined,
            setDeliveryYearFilter: () => undefined,
            setSortBy: () => undefined,
            clearFilters: () => undefined,
          },
        },
      ],
    });

    const priorityFixture = TestBed.createComponent(LaunchExplorerComponent);
    await priorityFixture.whenStable();

    const imgs = Array.from(
      priorityFixture.nativeElement.querySelectorAll('[data-testid="lancamentos-cover-image"]'),
    ) as HTMLImageElement[];
    expect(imgs.length).toBeGreaterThan(1);

    expect(imgs[0]?.getAttribute('fetchpriority')).toBe('high');
    expect(imgs[0]?.getAttribute('loading')).toBe('eager');

    for (const img of imgs.slice(1)) {
      expect(img.getAttribute('fetchpriority')).not.toBe('high');
      expect(img.getAttribute('loading')).toBe('lazy');
    }
  });

  it('renders Limpar filtros as ghost appM3Button, compact search submit and empty-state CTA as tonal appM3Button', async () => {
    await fixture.whenStable();
    component.onSearchInputChange('BairroInexistenteXYZ');
    await fixture.whenStable();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];

    const searchSubmitButton = fixture.nativeElement.querySelector(
      'app-m3-search-bar button[type="submit"]',
    ) as HTMLButtonElement | null;
    expect(searchSubmitButton).not.toBeNull();
    expect(searchSubmitButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(searchSubmitButton?.classList.contains('bg-action')).toBe(false);

    const resetButton = buttons.find((btn) => btn.textContent?.includes('Limpar filtros'));
    expect(resetButton).toBeDefined();
    expect(resetButton?.classList.contains('terraco-btn')).toBe(true);
    expect(resetButton?.classList.contains('terraco-m3-chip')).toBe(false);
    expect(resetButton?.textContent).not.toContain('×');
    const resetIconSvg = resetButton?.querySelector('app-icon svg') as SVGElement | null;
    expect(resetIconSvg).not.toBeNull();
    expect(resetIconSvg?.getAttribute('viewBox')).toBe('0 0 24 24');

    const emptyStateCta = buttons.find((btn) =>
      btn.textContent?.includes('Ver todos os lançamentos'),
    );
    expect(emptyStateCta).toBeDefined();
    expect(emptyStateCta?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(emptyStateCta?.classList.contains('bg-action')).toBe(false);
    expect(emptyStateCta?.classList.contains('terraco-m3-chip')).toBe(false);
  });

  it('preserves unsubmitted searchInput when selecting typology or neighborhood and clears only q on clearSearchQuery', async () => {
    await fixture.whenStable();

    component.onSearchInputChange('Upside');
    component.selectNeighborhoodOption('Santa Efigênia');
    component.selectTipologiaOption('2 quartos');
    await fixture.whenStable();

    expect(component.searchInput()).toBe('Upside');
    expect(component.searchQuery()).toBe('Upside');
    expect(component.bairroFilter()).toBe('Santa Efigênia');
    expect(component.tipologiaFilter()).toBe('2 quartos');

    const chipsRegion = fixture.nativeElement.querySelector(
      '[data-testid="active-filter-chips"]',
    ) as HTMLElement | null;
    expect(chipsRegion).not.toBeNull();
    expect(chipsRegion?.textContent).toContain('Busca: Upside');
    expect(chipsRegion?.textContent).toContain('Bairro: Santa Efigênia');
    expect(chipsRegion?.textContent).toContain('Tipologia: 2 quartos');

    // Clearing search query keeps bairro and tipologia active
    component.clearSearchQuery();
    await fixture.whenStable();

    expect(component.searchInput()).toBe('');
    expect(component.searchQuery()).toBe('');
    expect(component.bairroFilter()).toBe('Santa Efigênia');
    expect(component.tipologiaFilter()).toBe('2 quartos');
    expect(component.hasActiveFilters()).toBe(true);

    // Selecting "Todos" clears only bairro while preserving typology and any typed search
    component.onSearchInputChange('Prime');
    component.selectNeighborhoodOption('Todos');
    await fixture.whenStable();

    expect(component.bairroFilter()).toBe('');
    expect(component.searchInput()).toBe('Prime');
    expect(component.searchQuery()).toBe('Prime');
    expect(component.tipologiaFilter()).toBe('2 quartos');
  });

  it('closes any open toolbar or sort dropdown when another dropdown opens', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;

    const triggers = [
      { id: 'preco-filter-listbox', signal: component.priceMenuOpen },
      { id: 'metragem-filter-listbox', signal: component.areaMenuOpen },
      { id: 'vagas-filter-listbox', signal: component.parkingMenuOpen },
      { id: 'entrega-filter-listbox', signal: component.deliveryMenuOpen },
      { id: 'ordenar-filter-listbox', signal: component.sortMenuOpen },
    ];

    for (const current of triggers) {
      const btn = hostEl.querySelector<HTMLButtonElement>(`button[aria-controls="${current.id}"]`);
      expect(btn).not.toBeNull();
      btn?.click();
      await fixture.whenStable();

      for (const other of triggers) {
        expect(other.signal()).toBe(other.id === current.id);
      }
    }
  });

  it('updates labels, chips, searchedTerm, and resets price, area, parking, delivery, and sort on clearFilters', async () => {
    await fixture.whenStable();

    component.selectPriceOption('500000');
    component.selectAreaOption('50');
    component.selectParkingOption('com-vaga');
    component.selectDeliveryOption('2028');
    component.selectSortOption('menor-preco');
    await fixture.whenStable();

    expect(component.hasActiveFilters()).toBe(true);
    expect(component.selectedPriceLabel()).toBe('Preço: Até R$ 500 mil');
    expect(component.selectedAreaLabel()).toBe('Metragem: 50 m²+');
    expect(component.selectedParkingLabel()).toBe('Vagas: Vaga inclusa');
    expect(component.selectedDeliveryLabel()).toBe('Entrega: Até 2028');
    expect(component.selectedSortLabel()).toBe('Ordenar: Menor preço');
    expect(component.searchedTerm()).toContain('Até R$ 500 mil');
    expect(component.searchedTerm()).toContain('50 m² ou mais');
    expect(component.searchedTerm()).toContain('Vaga inclusa');
    expect(component.searchedTerm()).toContain('Até 2028');

    const chipsRegion = fixture.nativeElement.querySelector(
      '[data-testid="active-filter-chips"]',
    ) as HTMLElement | null;
    expect(chipsRegion?.textContent).toContain('Preço: Até R$ 500 mil');
    expect(chipsRegion?.textContent).toContain('Metragem: 50 m²+');
    expect(chipsRegion?.textContent).toContain('Vagas: Vaga inclusa');
    expect(chipsRegion?.textContent).toContain('Entrega: Até 2028');

    component.clearFilters();
    await fixture.whenStable();

    expect(component.maxPriceFilter()).toBeNull();
    expect(component.minAreaFilter()).toBeNull();
    expect(component.parkingFilter()).toBe('todas');
    expect(component.deliveryYearFilter()).toBeNull();
    expect(component.sortBy()).toBe('relevancia');
    expect(component.hasActiveFilters()).toBe(false);
    expect(component.selectedPriceLabel()).toBe('Preço: Todos');
    expect(component.selectedAreaLabel()).toBe('Metragem: Todas');
    expect(component.selectedParkingLabel()).toBe('Vagas: Todas');
    expect(component.selectedDeliveryLabel()).toBe('Entrega: Todas');
    expect(component.selectedSortLabel()).toBe('Ordenar: Relevância');
  });

  it('renders single-filter relaxation chips with live counts and restores launches on click', async () => {
    TestBed.resetTestingModule();
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
    const searchQuery = signal('');
    const bairroFilter = signal('');
    const activeFilter = signal('Todos');
    const tipologiaFilter = signal('Todas');
    const objetivoFilter = signal<string | null>(null);
    const maxPriceFilter = signal<number | null>(null);
    const minAreaFilter = signal<number | null>(null);
    const parkingFilter = signal<LancamentoParkingFilter>('todas');
    const deliveryYearFilter = signal<number | null>(null);
    const sortBy = signal<
      'relevancia' | 'menor-preco' | 'maior-preco' | 'maior-metragem' | 'entrega-proxima'
    >('relevancia');
    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentosSignal(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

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
            lancamentos: lancamentosSignal,
            filteredLancamentos,
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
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
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (v: number | null) => maxPriceFilter.set(v),
            setMinAreaFilter: (v: number | null) => minAreaFilter.set(v),
            setParkingFilter: (v: LancamentoParkingFilter) => parkingFilter.set(v),
            setDeliveryYearFilter: (v: number | null) => deliveryYearFilter.set(v),
            setSortBy: (
              v:
                'relevancia' | 'menor-preco' | 'maior-preco' | 'maior-metragem' | 'entrega-proxima',
            ) => sortBy.set(v),
          },
        },
      ],
    });

    const recoveryFixture = TestBed.createComponent(LaunchExplorerComponent);
    const recoveryComponent = recoveryFixture.componentInstance;
    await recoveryFixture.whenStable();

    recoveryComponent.onSearchInputChange('Serrano');
    recoveryComponent.selectTipologia('Studio');
    await recoveryFixture.whenStable();

    const hostEl = recoveryFixture.nativeElement as HTMLElement;
    expect(recoveryComponent.filteredLancamentos()).toHaveLength(0);

    const relaxRow = hostEl.querySelector('[data-testid="empty-state-relaxation-row"]');
    expect(relaxRow).not.toBeNull();
    expect(relaxRow?.textContent).toContain('Flexibilize um filtro para ver resultados:');
    const relaxPrompt = relaxRow?.querySelector('p');
    expect(relaxPrompt?.classList.contains('uppercase')).toBe(false);
    expect(relaxPrompt?.classList.contains('tracking-wide')).toBe(false);

    const botanicalArch = hostEl.querySelector('[data-testid="empty-state-botanical-arch"]');
    expect(botanicalArch).not.toBeNull();
    expect(botanicalArch?.classList.contains('hidden')).toBe(false);
    expect(botanicalArch?.classList.contains('h-20')).toBe(true);
    expect(botanicalArch?.classList.contains('w-24')).toBe(true);
    expect(botanicalArch?.classList.contains('md:h-32')).toBe(true);
    expect(botanicalArch?.classList.contains('md:w-40')).toBe(true);

    const relaxTipologiaBtn = hostEl.querySelector<HTMLButtonElement>(
      '[data-testid="relax-filter-tipologia"]',
    );
    const relaxQueryBtn = hostEl.querySelector<HTMLButtonElement>('[data-testid="relax-filter-q"]');
    expect(relaxTipologiaBtn?.textContent).toContain('Remover tipologia: Studio (1 lançamento)');
    expect(relaxQueryBtn?.textContent).toContain('Remover busca: Serrano (2 lançamentos)');
    expect(relaxTipologiaBtn?.classList.contains('terraco-m3-chip')).toBe(true);
    expect(relaxTipologiaBtn?.classList.contains('terraco-m3-chip--active')).toBe(false);
    expect(relaxQueryBtn?.classList.contains('terraco-m3-chip')).toBe(true);
    expect(relaxQueryBtn?.classList.contains('terraco-m3-chip--active')).toBe(false);

    // Serrano has nearbyBairros unset and relaxation chips exist -> omit nearby section cleanly
    expect(hostEl.querySelector('[data-testid="nearby-recovery-section"]')).toBeNull();

    // Clicking the tipologia relaxation chip clears only tipologia and restores Horizon
    relaxTipologiaBtn?.click();
    await recoveryFixture.whenStable();

    expect(recoveryComponent.tipologiaFilter()).toBe('Todas');
    expect(recoveryComponent.searchQuery()).toBe('Serrano');
    expect(recoveryComponent.filteredLancamentos().map((item) => item.slug)).toEqual(['horizon']);
  });

  it('renders nearby launch cards for Buritis and hides nearby section for unmatched free-text queries', async () => {
    TestBed.resetTestingModule();
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
    const searchQuery = signal('');
    const bairroFilter = signal('');
    const activeFilter = signal('Todos');
    const tipologiaFilter = signal('Todas');
    const objetivoFilter = signal<string | null>(null);
    const maxPriceFilter = signal<number | null>(null);
    const minAreaFilter = signal<number | null>(null);
    const parkingFilter = signal<LancamentoParkingFilter>('todas');
    const deliveryYearFilter = signal<number | null>(null);
    const sortBy = signal<
      'relevancia' | 'menor-preco' | 'maior-preco' | 'maior-metragem' | 'entrega-proxima'
    >('relevancia');
    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentosSignal(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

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
            lancamentos: lancamentosSignal,
            filteredLancamentos,
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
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
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (v: number | null) => maxPriceFilter.set(v),
            setMinAreaFilter: (v: number | null) => minAreaFilter.set(v),
            setParkingFilter: (v: LancamentoParkingFilter) => parkingFilter.set(v),
            setDeliveryYearFilter: (v: number | null) => deliveryYearFilter.set(v),
            setSortBy: (
              v:
                'relevancia' | 'menor-preco' | 'maior-preco' | 'maior-metragem' | 'entrega-proxima',
            ) => sortBy.set(v),
          },
        },
      ],
    });

    const nearbyFixture = TestBed.createComponent(LaunchExplorerComponent);
    const nearbyComponent = nearbyFixture.componentInstance;
    await nearbyFixture.whenStable();

    // Buritis has nearbyBairros: ['Estoril'] -> shows Prime View below empty state
    nearbyComponent.selectNeighborhood('Buritis');
    await nearbyFixture.whenStable();

    const hostEl = nearbyFixture.nativeElement as HTMLElement;
    expect(nearbyComponent.filteredLancamentos()).toHaveLength(0);
    const nearbySection = hostEl.querySelector('[data-testid="nearby-recovery-section"]');
    expect(nearbySection).not.toBeNull();
    expect(nearbySection?.textContent).toContain('Lançamentos em bairros próximos');
    expect(nearbySection?.textContent).toContain('Prime View');

    const nearbyRail = nearbySection?.querySelector('.terraco-mobile-rail');
    expect(nearbyRail).not.toBeNull();
    expect(nearbyRail?.classList.contains('md:grid-cols-2')).toBe(true);
    expect(nearbyRail?.classList.contains('lg:grid-cols-3')).toBe(true);
    const nearbyCards = Array.from(nearbySection?.querySelectorAll('app-launch-card') ?? []);
    expect(nearbyCards.length).toBeGreaterThan(0);
    for (const card of nearbyCards) {
      expect(card.classList.contains('terraco-mobile-rail-item')).toBe(true);
    }

    // Preset labels display cleanly in dropdown triggers
    nearbyComponent.selectNeighborhood('Estoril / Buritis');
    nearbyComponent.selectTipologia('Studio ou 1 quarto');
    await nearbyFixture.whenStable();
    expect(nearbyComponent.selectedNeighborhoodLabel()).toBe('Bairro: Estoril / Buritis');
    expect(nearbyComponent.selectedTipologiaLabel()).toBe('Tipologia: Studio ou 1 quarto');
    expect(nearbyComponent.hasActiveNeighborhood()).toBe(true);

    // Free-text query that matches no neighborhood hides nearby launches grid
    nearbyComponent.clearBairro();
    nearbyComponent.selectTipologia('Todas');
    await nearbyFixture.whenStable();
    nearbyComponent.onSearchInputChange('BairroInexistenteXYZ');
    await nearbyFixture.whenStable();
    expect(nearbyComponent.filteredLancamentos()).toHaveLength(0);
    expect(hostEl.querySelector('[data-testid="nearby-recovery-section"]')).toBeNull();
  });

  it('does not mount active-filter-chips when only sortBy changes', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;

    component.selectSortOption('menor-preco');
    await fixture.whenStable();

    expect(component.sortBy()).toBe('menor-preco');
    expect(component.hasActiveFilterChips()).toBe(false);
    expect(hostEl.querySelector('[data-testid="active-filter-chips"]')).toBeNull();
  });

  it('renders all 8 active filter chips with terraco-m3-chip--active and updates mobile filter badge count', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(LancamentosService);

    service.setObjetivoFilter('Investir');
    component.onSearchInputChange('Prime');
    component.selectNeighborhood('Estoril');
    component.selectTipologia('2 quartos');
    component.selectPriceOption('500000');
    component.selectAreaOption('50');
    component.selectParkingOption('com-vaga');
    component.selectDeliveryOption('2028');
    await fixture.whenStable();

    const chipsRegion = hostEl.querySelector('[data-testid="active-filter-chips"]');
    expect(chipsRegion).not.toBeNull();
    const chipButtons = Array.from(
      chipsRegion?.querySelectorAll<HTMLButtonElement>('button.terraco-m3-chip') ?? [],
    );
    expect(chipButtons).toHaveLength(8);
    for (const chip of chipButtons) {
      expect(chip.classList.contains('terraco-m3-chip--active')).toBe(true);
    }

    const badge = hostEl.querySelector('[data-testid="mobile-filters-badge"]');
    expect(badge?.textContent?.trim()).toBe('6');
  });

  it('restores keyboard focus to the adjacent remaining chip and then fallback control on chip dismissal', async () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      await fixture.whenStable();
      component.selectNeighborhood('Estoril');
      component.selectTipologia('2 quartos');
      await fixture.whenStable();

      const chipsRegion = hostEl.querySelector('[data-testid="active-filter-chips"]')!;
      const initialChips = Array.from(
        chipsRegion.querySelectorAll<HTMLButtonElement>('button.terraco-m3-chip'),
      );
      expect(initialChips).toHaveLength(2);

      // Dismiss first chip -> focus moves to the remaining second chip
      initialChips[0]!.focus();
      initialChips[0]!.click();
      await fixture.whenStable();

      const remainingChips = Array.from(
        hostEl.querySelectorAll<HTMLButtonElement>(
          '[data-testid="active-filter-chips"] button.terraco-m3-chip',
        ),
      );
      expect(remainingChips).toHaveLength(1);
      expect(document.activeElement).toBe(remainingChips[0]);

      // Dismiss last chip -> focus moves to fallback (#explorer-search) instead of document.body
      remainingChips[0]!.click();
      await fixture.whenStable();

      expect(hostEl.querySelector('[data-testid="active-filter-chips"]')).toBeNull();
      const searchInput = hostEl.querySelector<HTMLInputElement>('#explorer-search');
      expect(document.activeElement).toBe(searchInput);
    } finally {
      hostEl.remove();
    }
  });

  it('uses M3 connected group for view-mode-toggle and horizontal rail for map-launch-list', async () => {
    TestBed.resetTestingModule();
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            filteredLancamentos: lancamentosSignal,
            quickNeighborhoods: signal(['Estoril', 'Prado']).asReadonly(),
            searchQuery: signal('').asReadonly(),
            bairroFilter: signal('').asReadonly(),
            activeFilter: signal('Todos').asReadonly(),
            tipologiaFilter: signal('Todas').asReadonly(),
            objetivoFilter: signal<string | null>(null).asReadonly(),
            maxPriceFilter: signal<number | null>(null).asReadonly(),
            minAreaFilter: signal<number | null>(null).asReadonly(),
            parkingFilter: signal<'todas'>('todas').asReadonly(),
            deliveryYearFilter: signal<number | null>(null).asReadonly(),
            sortBy: signal<'relevancia'>('relevancia').asReadonly(),
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: () => undefined,
            setBairroFilter: () => undefined,
            setActiveFilter: () => undefined,
            setTipologiaFilter: () => undefined,
            setObjetivoFilter: () => undefined,
            setMaxPriceFilter: () => undefined,
            setMinAreaFilter: () => undefined,
            setParkingFilter: () => undefined,
            setDeliveryYearFilter: () => undefined,
            setSortBy: () => undefined,
          },
        },
      ],
    });

    const mapFixture = TestBed.createComponent(LaunchExplorerComponent);
    const mapComponent = mapFixture.componentInstance;
    await mapFixture.whenStable();

    const hostEl = mapFixture.nativeElement as HTMLElement;
    const toggleGroup = hostEl.querySelector<HTMLElement>('[data-testid="view-mode-toggle"]')!;
    const listaBtn = hostEl.querySelector<HTMLButtonElement>('[data-testid="view-mode-lista"]')!;
    const mapaBtn = hostEl.querySelector<HTMLButtonElement>('[data-testid="view-mode-mapa"]')!;

    expect(toggleGroup.classList.contains('terraco-m3-group')).toBe(true);
    expect(listaBtn.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(listaBtn.classList.contains('terraco-m3-group-item--active')).toBe(true);
    expect(mapaBtn.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(mapaBtn.classList.contains('terraco-m3-group-item--active')).toBe(false);

    mapComponent.setViewMode('mapa');
    await mapFixture.whenStable();

    expect(listaBtn.classList.contains('terraco-m3-group-item--active')).toBe(false);
    expect(mapaBtn.classList.contains('terraco-m3-group-item--active')).toBe(true);

    const mapList = hostEl.querySelector<HTMLElement>('[data-testid="map-launch-list"]')!;
    expect(mapList).not.toBeNull();
    expect(mapList.classList.contains('terraco-mobile-rail')).toBe(true);
    expect(mapList.classList.contains('lg:w-[45%]')).toBe(true);

    const cards = Array.from(mapList.querySelectorAll('app-launch-map-list-card'));
    expect(cards).toHaveLength(LANCAMENTOS.length);
    for (const card of cards) {
      expect(card.classList.contains('terraco-mobile-rail-item')).toBe(true);
    }
  });

  it('renders grammatical empty-state headings without interpolating non-location filters into em "..."', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;

    component.selectPriceOption('500000');
    component.selectAreaOption('100');
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);
    const emptyHeading = hostEl.querySelector<HTMLHeadingElement>('#resultados-lancamentos h2');
    expect(emptyHeading?.textContent?.trim()).toBe(
      'Nenhum lançamento combina com os filtros selecionados',
    );
    expect(emptyHeading?.textContent).not.toContain('em "');

    component.selectNeighborhood('Estoril');
    await fixture.whenStable();
    expect(emptyHeading?.textContent?.trim()).toBe(
      'Nenhum lançamento em "Estoril" com esses filtros',
    );
  });

  it('shows inline recovery card and unavailable toolbar status instead of empty-filter copy when listError is true, and recovers on retry', async () => {
    const lancamentos = signal<typeof LANCAMENTOS>([]);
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
    const isLoadingList = signal(false);
    const listError = signal(true);
    let resolveRetry!: (value: typeof LANCAMENTOS) => void;

    const retryList = vi.fn().mockImplementation(() => {
      isLoadingList.set(true);
      return new Promise<typeof LANCAMENTOS>((resolve) => {
        resolveRetry = resolve;
      });
    });

    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentos(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: { bairros: signal(BAIRROS_BH) },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos,
            filteredLancamentos,
            quickNeighborhoods: computed(() => ['Estoril', 'Prado']),
            searchQuery,
            bairroFilter,
            activeFilter,
            tipologiaFilter,
            objetivoFilter,
            maxPriceFilter,
            minAreaFilter,
            parkingFilter,
            deliveryYearFilter,
            sortBy,
            isLoadingList,
            listError,
            retryList,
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

    const errorFixture = TestBed.createComponent(LaunchExplorerComponent);
    await errorFixture.whenStable();

    const hostEl = errorFixture.nativeElement as HTMLElement;
    expect(hostEl.textContent).toContain('Catálogo temporariamente indisponível');
    expect(hostEl.textContent).not.toContain('Nenhum lançamento encontrado');
    expect(hostEl.textContent).not.toContain('Ver todos os lançamentos');

    const alertCard = hostEl.querySelector<HTMLElement>(
      '[data-testid="lancamentos-error-recovery"]',
    );
    expect(alertCard).not.toBeNull();
    expect(alertCard?.getAttribute('role')).toBe('alert');
    expect(alertCard?.textContent).toContain('Não foi possível carregar os lançamentos agora');
    expect(alertCard?.textContent).toContain('Perguntar no WhatsApp');

    const retryButton = alertCard?.querySelector<HTMLButtonElement>('button');
    expect(retryButton).not.toBeNull();
    expect(retryButton?.disabled).toBe(false);
    expect(retryButton?.textContent?.trim()).toBe('Tentar novamente');

    retryButton?.click();
    await errorFixture.whenStable();

    expect(retryList).toHaveBeenCalledTimes(1);
    expect(retryButton?.disabled).toBe(true);
    expect(retryButton?.getAttribute('aria-busy')).toBe('true');
    expect(retryButton?.textContent?.trim()).toBe('Tentando novamente…');

    lancamentos.set(LANCAMENTOS);
    listError.set(false);
    isLoadingList.set(false);
    resolveRetry(LANCAMENTOS);
    await errorFixture.whenStable();

    expect(hostEl.querySelector('[data-testid="lancamentos-error-recovery"]')).toBeNull();
    expect(hostEl.querySelectorAll('app-launch-card').length).toBe(LANCAMENTOS.length);

    errorFixture.destroy();
  });

  it('debounces URL sync on live typing with replaceUrl and removes q when backspaced to empty', async () => {
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    vi.useFakeTimers();
    try {
      component.onSearchInputChange('E');
      vi.advanceTimersByTime(150);
      component.onSearchInputChange('Es');
      vi.advanceTimersByTime(150);
      component.onSearchInputChange('Estoril');
      expect(navigateSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(280);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: 'Estoril' }),
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );

      navigateSpy.mockClear();
      component.onSearchInputChange('Estori');
      vi.advanceTimersByTime(100);
      component.onSearchInputChange('');
      vi.advanceTimersByTime(280);

      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: null }),
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );
    } finally {
      vi.useRealTimers();
      navigateSpy.mockRestore();
    }
  });

  it('cancels pending debounced URL sync on immediate actions and component destruction', async () => {
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    vi.useFakeTimers();
    try {
      // 1. onSearchSubmitted cancels pending debounce
      component.onSearchInputChange('Prime');
      component.onSearchSubmitted('Prime View');
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: 'Prime View' }),
          replaceUrl: true,
        }),
      );

      // 2. clearSearchQuery cancels pending debounce
      navigateSpy.mockClear();
      component.onSearchInputChange('Estoril');
      component.clearSearchQuery();
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: null }),
          replaceUrl: true,
        }),
      );

      // 3. onAutocompleteNeighborhoodSelected cancels pending debounce
      navigateSpy.mockClear();
      component.onSearchInputChange('Est');
      component.onAutocompleteNeighborhoodSelected('Estoril');
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: null, bairro: 'Estoril' }),
          replaceUrl: true,
        }),
      );

      // 4. onAutocompleteLaunchSelected cancels pending debounce
      navigateSpy.mockClear();
      component.onSearchInputChange('Pri');
      component.onAutocompleteLaunchSelected({
        slug: 'prime-view',
        name: 'Prime View',
        bairro: 'Estoril',
        quartos: '1 e 2 quartos com suíte',
        prefix: '',
        match: 'Pri',
        suffix: 'me View',
      });
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: 'Prime View' }),
          replaceUrl: true,
        }),
      );

      // 5. clearFilters cancels pending debounce
      navigateSpy.mockClear();
      component.onSearchInputChange('Studio');
      component.clearFilters();
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(navigateSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({
          queryParams: expect.objectContaining({ q: null, bairro: null }),
          replaceUrl: true,
        }),
      );

      // 6. Component destruction cancels pending debounce
      navigateSpy.mockClear();
      component.onSearchInputChange('Horizon');
      fixture.destroy();
      vi.advanceTimersByTime(400);
      expect(navigateSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      navigateSpy.mockRestore();
    }
  });

  it('promotes inbound ?q=Estoril to bairro=Estoril with replaceUrl and leaves no Busca chip', async () => {
    TestBed.resetTestingModule();
    const queryParamMap$ = new BehaviorSubject(convertToParamMap({ q: 'Estoril' }));

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const promoFixture = TestBed.createComponent(LaunchExplorerComponent);
    const promoComponent = promoFixture.componentInstance;
    await promoFixture.whenStable();

    expect(promoComponent.bairroFilter()).toBe('Estoril');
    expect(promoComponent.searchQuery()).toBe('');
    expect(promoComponent.searchInput()).toBe('');
    expect(promoComponent.selectedNeighborhoodLabel()).toBe('Bairro: Estoril');
    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ q: null, bairro: 'Estoril' }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );

    const chipsRegion = promoFixture.nativeElement.querySelector(
      '[data-testid="active-filter-chips"]',
    ) as HTMLElement | null;
    expect(chipsRegion?.textContent).toContain('Bairro: Estoril');
    expect(chipsRegion?.textContent).not.toContain('Busca: Estoril');
  });

  it('clears conflicting q in selectNeighborhood for another neighborhood or outside launch while keeping free-text keywords', async () => {
    TestBed.resetTestingModule();
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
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
    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentosSignal(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: BairrosService,
          useValue: { bairros: signal([...BAIRROS_BH]).asReadonly() },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            filteredLancamentos,
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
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
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (v: number | null) => maxPriceFilter.set(v),
            setMinAreaFilter: (v: number | null) => minAreaFilter.set(v),
            setParkingFilter: (v: LancamentoParkingFilter) => parkingFilter.set(v),
            setDeliveryYearFilter: (v: number | null) => deliveryYearFilter.set(v),
            setSortBy: (v: LancamentoSortBy) => sortBy.set(v),
          },
        },
      ],
    });

    const conflictFixture = TestBed.createComponent(LaunchExplorerComponent);
    const conflictComponent = conflictFixture.componentInstance;

    // Start with Estoril typed in q, then switch to Prado -> clears conflicting q
    conflictComponent.onSearchInputChange('Estoril');
    await conflictFixture.whenStable();
    conflictComponent.selectNeighborhood('Prado');
    await conflictFixture.whenStable();

    expect(conflictComponent.bairroFilter()).toBe('Prado');
    expect(conflictComponent.searchQuery()).toBe('');
    expect(conflictComponent.searchInput()).toBe('');
    expect(conflictComponent.filteredLancamentos().length).toBeGreaterThan(0);
    expect(conflictComponent.filteredLancamentos().every((item) => item.bairro === 'Prado')).toBe(
      true,
    );

    // Conflicting launch name outside Prado is cleared when selecting Prado
    conflictComponent.onSearchInputChange('Prime View');
    conflictComponent.selectNeighborhood('Prado');
    await conflictFixture.whenStable();

    expect(conflictComponent.bairroFilter()).toBe('Prado');
    expect(conflictComponent.searchQuery()).toBe('');
    expect(conflictComponent.searchInput()).toBe('');

    // Non-conflicting free-text keyword is preserved
    conflictComponent.onSearchInputChange('varanda');
    conflictComponent.selectNeighborhood('Estoril');
    await conflictFixture.whenStable();

    expect(conflictComponent.bairroFilter()).toBe('Estoril');
    expect(conflictComponent.searchQuery()).toBe('varanda');
    expect(conflictComponent.searchInput()).toBe('varanda');
  });

  it('renders objective chip with ranking copy and accessible label for ?objetivo=Investir and restores focus on dismissal', async () => {
    TestBed.resetTestingModule();
    const queryParamMap$ = new BehaviorSubject(convertToParamMap({ objetivo: 'Investir' }));
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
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
    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentosSignal(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
        {
          provide: BairrosService,
          useValue: { bairros: signal([...BAIRROS_BH]).asReadonly() },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            filteredLancamentos,
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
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
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (v: number | null) => maxPriceFilter.set(v),
            setMinAreaFilter: (v: number | null) => minAreaFilter.set(v),
            setParkingFilter: (v: LancamentoParkingFilter) => parkingFilter.set(v),
            setDeliveryYearFilter: (v: number | null) => deliveryYearFilter.set(v),
            setSortBy: (v: LancamentoSortBy) => sortBy.set(v),
          },
        },
      ],
    });

    const objFixture = TestBed.createComponent(LaunchExplorerComponent);
    const objComponent = objFixture.componentInstance;
    const hostEl = objFixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    try {
      await objFixture.whenStable();

      expect(objComponent.objetivoFilter()).toBe('Investir');
      expect(objComponent.sortBy()).toBe('relevancia');
      expect(objComponent.filteredLancamentos()).toHaveLength(LANCAMENTOS.length);

      const objetivoChip = hostEl.querySelector<HTMLButtonElement>(
        '[data-testid="active-filter-chips"] button.terraco-m3-chip',
      );
      expect(objetivoChip).not.toBeNull();
      expect(objetivoChip?.textContent?.trim()).toBe('Ordenado para: Investir');
      expect(objetivoChip?.getAttribute('aria-label')).toBe(
        'Remover ordenação por objetivo Investir',
      );

      // Dismiss objective chip -> clears objetivoFilter and restores focus to #explorer-search
      objetivoChip!.focus();
      objetivoChip!.click();
      await objFixture.whenStable();

      expect(objComponent.objetivoFilter()).toBeNull();
      expect(hostEl.querySelector('[data-testid="active-filter-chips"]')).toBeNull();
      expect(document.activeElement).toBe(hostEl.querySelector('#explorer-search'));
    } finally {
      hostEl.remove();
    }
  });

  it('clears objetivoFilter, removes objetivo from URL, and hides objective chip when selecting any non-relevance sort mode', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(LancamentosService);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    try {
      for (const sortMode of [
        'menor-preco',
        'maior-preco',
        'maior-metragem',
        'entrega-proxima',
      ] as const) {
        service.setSortBy('relevancia');
        service.setObjetivoFilter('Investir');
        await fixture.whenStable();

        expect(hostEl.textContent).toContain('Ordenado para: Investir');
        navigateSpy.mockClear();

        component.selectSortOption(sortMode);
        await fixture.whenStable();

        expect(component.sortBy()).toBe(sortMode);
        expect(component.objetivoFilter()).toBeNull();
        expect(component.hasActiveFilterChips()).toBe(false);
        expect(hostEl.querySelector('[data-testid="active-filter-chips"]')).toBeNull();
        expect(navigateSpy).toHaveBeenCalledWith(
          [],
          expect.objectContaining({
            queryParams: expect.objectContaining({
              ordenar: sortMode,
              objetivo: null,
            }),
            queryParamsHandling: 'merge',
            replaceUrl: true,
          }),
        );
      }
    } finally {
      navigateSpy.mockRestore();
    }
  });

  it('honors ordenar=menor-preco and renders no objective chip when opening ?objetivo=Investir&ordenar=menor-preco', async () => {
    TestBed.resetTestingModule();
    const queryParamMap$ = new BehaviorSubject(
      convertToParamMap({ objetivo: 'Investir', ordenar: 'menor-preco' }),
    );
    const lancamentosSignal = signal([...LANCAMENTOS]).asReadonly();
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
    const filteredLancamentos = computed(() =>
      filterLancamentos(
        searchQuery(),
        activeFilter(),
        lancamentosSignal(),
        tipologiaFilter(),
        objetivoFilter(),
        bairroFilter(),
        {
          maxPrice: maxPriceFilter(),
          minArea: minAreaFilter(),
          parking: parkingFilter(),
          deliveryYear: deliveryYearFilter(),
          sortBy: sortBy(),
        },
      ),
    );

    TestBed.configureTestingModule({
      imports: [LaunchExplorerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParamMap$.asObservable() },
        },
        {
          provide: BairrosService,
          useValue: { bairros: signal([...BAIRROS_BH]).asReadonly() },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: lancamentosSignal,
            filteredLancamentos,
            quickNeighborhoods: signal([
              'Estoril',
              'Prado',
              'Santa Efigênia',
              'Serrano',
            ]).asReadonly(),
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
            isLoadingList: signal(false).asReadonly(),
            setSearchQuery: (q: string) => searchQuery.set(q),
            setBairroFilter: (b: string) => bairroFilter.set(b),
            setActiveFilter: (f: string) => activeFilter.set(f),
            setTipologiaFilter: (t: string) => tipologiaFilter.set(t),
            setObjetivoFilter: (o: string | null) => objetivoFilter.set(o),
            setMaxPriceFilter: (v: number | null) => maxPriceFilter.set(v),
            setMinAreaFilter: (v: number | null) => minAreaFilter.set(v),
            setParkingFilter: (v: LancamentoParkingFilter) => parkingFilter.set(v),
            setDeliveryYearFilter: (v: number | null) => deliveryYearFilter.set(v),
            setSortBy: (v: LancamentoSortBy) => sortBy.set(v),
          },
        },
      ],
    });

    const urlFixture = TestBed.createComponent(LaunchExplorerComponent);
    const urlComponent = urlFixture.componentInstance;
    await urlFixture.whenStable();

    expect(urlComponent.sortBy()).toBe('menor-preco');
    expect(urlComponent.objetivoFilter()).toBeNull();
    expect(urlComponent.hasActiveFilterChips()).toBe(false);
    expect(
      urlFixture.nativeElement.querySelector('[data-testid="active-filter-chips"]'),
    ).toBeNull();

    const prices = urlComponent
      .filteredLancamentos()
      .map((item) => item.precoAPartirDe)
      .filter((price): price is number => typeof price === 'number' && price > 0);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('renders the location-only empty heading when a location filter has zero results and objetivoFilter is set', async () => {
    await fixture.whenStable();
    const hostEl = fixture.nativeElement as HTMLElement;
    const service = TestBed.inject(LancamentosService);

    service.setObjetivoFilter('Investir');
    component.selectNeighborhood('Buritis');
    await fixture.whenStable();

    expect(component.filteredLancamentos()).toHaveLength(0);
    const emptyHeading = hostEl.querySelector<HTMLHeadingElement>('#resultados-lancamentos h2');
    expect(emptyHeading?.textContent?.trim()).toBe(
      'Ainda não temos lançamentos em "Buritis" por aqui',
    );
  });
});
