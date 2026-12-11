import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  BairrosService,
  DEFAULT_ANNOUNCE_DEBOUNCE_MS,
  LancamentosService,
  LiveAnnouncerService,
} from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { M3SearchBarComponent } from './m3-search-bar.component';

describe('M3SearchBarComponent', () => {
  let fixture: ComponentFixture<M3SearchBarComponent>;
  let component: M3SearchBarComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([
              { bairro: 'Estoril' },
              { bairro: 'Buritis' },
              { bairro: 'Santa Efigênia' },
            ]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(M3SearchBarComponent);
    component = fixture.componentInstance;
  });

  it('renders Buscar as the default submit button label with primary variant and supports tonal', async () => {
    await fixture.whenStable();
    const submitButton = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement | null;

    expect(submitButton).not.toBeNull();
    expect(submitButton?.textContent?.trim()).toBe('Buscar');
    expect(submitButton?.classList.contains('terraco-btn')).toBe(true);
    expect(submitButton?.classList.contains('bg-action')).toBe(true);

    fixture.componentRef.setInput('submitVariant', 'tonal');
    await fixture.whenStable();

    expect(submitButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(submitButton?.classList.contains('bg-action')).toBe(false);
  });

  it('renders native GET form targeting /lancamentos with input name="q" for non-JS submission', async () => {
    await fixture.whenStable();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement | null;
    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement | null;

    expect(form).not.toBeNull();
    expect(form?.getAttribute('action')).toBe('/lancamentos');
    expect(form?.getAttribute('method')).toBe('get');
    expect(input).not.toBeNull();
  });

  it('omits aria-controls when the suggestions dropdown is closed', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
    const listbox = fixture.nativeElement.querySelector('[role="listbox"]');

    expect(component.isDropdownVisible()).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(listbox).toBeNull();
  });

  it('sets aria-controls to listboxId when suggestions are visible and removes it on Escape', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;

    component.onFocus();
    input.value = 'Estoril';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.isDropdownVisible()).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());

    const listbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement | null;
    expect(listbox).not.toBeNull();
    expect(listbox?.id).toBe(component.listboxId());

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(component.isDropdownVisible()).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
  });

  it('navigates suggestions with ArrowDown, ArrowUp, Home, End and selects on Enter', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
    const selected: string[] = [];
    component.neighborhoodSelected.subscribe((name) => selected.push(name));

    component.onFocus();
    input.value = 's';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.matchingNeighborhoods().map((n) => n.name)).toEqual([
      'Santa Efigênia',
      'Buritis',
      'Estoril',
    ]);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(0);
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(0));

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(2);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(1);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(0);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();

    expect(selected).toEqual(['Santa Efigênia']);
    expect(component.query()).toBe('Santa Efigênia');
    expect(component.isDropdownVisible()).toBe(false);
  });

  it('emits cleared and resets query when clear button is clicked', async () => {
    await fixture.whenStable();
    let clearedCount = 0;
    component.cleared.subscribe(() => {
      clearedCount += 1;
    });

    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
    input.value = 'Estoril';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const clearBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar busca"]',
    ) as HTMLButtonElement | null;
    expect(clearBtn).not.toBeNull();
    clearBtn?.click();
    await fixture.whenStable();

    expect(component.query()).toBe('');
    expect(clearedCount).toBe(1);
  });

  it('renders search and suggestion map-pin icons via app-icon on the 24x24 grid', async () => {
    await fixture.whenStable();
    const searchIconSvg = fixture.nativeElement.querySelector(
      'form app-icon svg',
    ) as SVGElement | null;
    expect(searchIconSvg).not.toBeNull();
    expect(searchIconSvg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(searchIconSvg?.getAttribute('stroke-width')).toBe('1.75');

    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
    component.onFocus();
    input.value = 'Estoril';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const suggestionIconSvg = fixture.nativeElement.querySelector(
      'app-m3-search-suggestions app-icon svg',
    ) as SVGElement | null;
    expect(suggestionIconSvg).not.toBeNull();
    expect(suggestionIconSvg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(suggestionIconSvg?.getAttribute('stroke-width')).toBe('1.75');
  });

  it('displays inline zero-match feedback when focused non-empty query matches nothing and closes on Escape', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;

    component.onFocus();
    input.value = 'Savassi';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.isDropdownVisible()).toBe(true);
    expect(component.allSuggestions()).toHaveLength(0);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    const emptyState = fixture.nativeElement.querySelector(
      '[data-testid="search-suggestions-empty"]',
    ) as HTMLElement | null;
    expect(emptyState).not.toBeNull();
    expect(emptyState?.textContent).toContain('Savassi');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(component.isDropdownVisible()).toBe(false);
  });

  it('groups Bairros and Lançamentos, navigates across groups with keyboard, and emits launchSelected', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([
              {
                slug: 'prime-view',
                nome: 'Prime View',
                bairro: 'Estoril',
                quartos: '1 e 2 quartos com suíte',
              },
              {
                slug: 'upside-square',
                nome: 'Upside Square',
                bairro: 'Santa Efigênia',
                quartos: 'Studios, 1 quarto e 2 suítes',
              },
            ]),
          },
        },
      ],
    });

    const groupedFixture = TestBed.createComponent(M3SearchBarComponent);
    const groupedComponent = groupedFixture.componentInstance;
    await groupedFixture.whenStable();

    const selectedLaunches: string[] = [];
    groupedComponent.launchSelected.subscribe((launch) => selectedLaunches.push(launch.name));

    const input = groupedFixture.nativeElement.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    groupedComponent.onFocus();
    input.value = 'Estoril';
    input.dispatchEvent(new Event('input'));
    await groupedFixture.whenStable();

    expect(groupedComponent.matchingNeighborhoods().map((n) => n.name)).toEqual(['Estoril']);
    expect(groupedComponent.matchingLaunches().map((l) => l.name)).toEqual(['Prime View']);
    expect(groupedComponent.allSuggestions()).toHaveLength(2);

    // First ArrowDown activates Bairros[0] (Estoril) with high-contrast border-brand
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await groupedFixture.whenStable();

    const neighborhoodOption = groupedFixture.nativeElement.querySelector(
      `#${groupedComponent.optionId(0)}`,
    ) as HTMLElement | null;
    const launchOption = groupedFixture.nativeElement.querySelector(
      `#${groupedComponent.optionId(1)}`,
    ) as HTMLElement | null;

    expect(groupedComponent.activeIndex()).toBe(0);
    expect(input.getAttribute('aria-activedescendant')).toBe(groupedComponent.optionId(0));
    expect(neighborhoodOption?.classList.contains('border-2')).toBe(true);
    expect(neighborhoodOption?.classList.contains('border-brand')).toBe(true);
    expect(launchOption?.classList.contains('border-2')).toBe(true);
    expect(launchOption?.classList.contains('border-transparent')).toBe(true);
    expect(launchOption?.classList.contains('border-brand')).toBe(false);

    // Second ArrowDown moves from Bairros[0] (Estoril) to Lançamentos[0] (Prime View)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await groupedFixture.whenStable();

    expect(groupedComponent.activeIndex()).toBe(1);
    expect(input.getAttribute('aria-activedescendant')).toBe(groupedComponent.optionId(1));
    expect(neighborhoodOption?.classList.contains('border-transparent')).toBe(true);
    expect(neighborhoodOption?.classList.contains('border-brand')).toBe(false);
    expect(launchOption?.classList.contains('border-2')).toBe(true);
    expect(launchOption?.classList.contains('border-brand')).toBe(true);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await groupedFixture.whenStable();

    expect(selectedLaunches).toEqual(['Prime View']);
    expect(groupedComponent.query()).toBe('Prime View');
    expect(groupedComponent.isDropdownVisible()).toBe(false);
  });

  it('lists matching launches with highlighted quartos metadata for typology queries like 2 quartos and studio', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
          },
        },
      ],
    });

    const typologyFixture = TestBed.createComponent(M3SearchBarComponent);
    const typologyComponent = typologyFixture.componentInstance;
    await typologyFixture.whenStable();

    const input = typologyFixture.nativeElement.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    typologyComponent.onFocus();
    input.value = '2 quartos';
    input.dispatchEvent(new Event('input'));
    await typologyFixture.whenStable();

    expect(typologyComponent.matchingLaunches().map((l) => l.name)).toEqual([
      'Horizon',
      'Prime View',
      'Upside Square',
    ]);
    expect(
      typologyFixture.nativeElement.querySelector('[data-testid="search-suggestions-empty"]'),
    ).toBeNull();

    const launchHighlights = Array.from(
      typologyFixture.nativeElement.querySelectorAll(
        'app-m3-search-suggestions [role="option"] .text-highlight-text',
      ),
    ).map((el) => (el as HTMLElement).textContent?.trim());
    expect(launchHighlights).toEqual(['2 quartos', '2 quartos', '2 quartos']);

    input.value = 'studio';
    input.dispatchEvent(new Event('input'));
    await typologyFixture.whenStable();

    expect(typologyComponent.matchingLaunches().map((l) => l.name)).toEqual([
      'Brumadinho 165',
      'Upside Square',
    ]);
    expect(
      typologyFixture.nativeElement.querySelector('[data-testid="search-suggestions-empty"]'),
    ).toBeNull();

    const studioHighlights = Array.from(
      typologyFixture.nativeElement.querySelectorAll(
        'app-m3-search-suggestions [role="option"] .text-highlight-text',
      ),
    ).map((el) => (el as HTMLElement).textContent?.trim());
    expect(studioHighlights).toEqual(['Studio', 'Studio']);

    // Unmatched query renders empty-state copy reflecting neighborhood, launch, and typology search
    input.value = 'cobertura triplex inexistente';
    input.dispatchEvent(new Event('input'));
    await typologyFixture.whenStable();

    const emptyState = typologyFixture.nativeElement.querySelector(
      '[data-testid="search-suggestions-empty"]',
    ) as HTMLElement | null;
    expect(emptyState).not.toBeNull();
    expect(emptyState?.textContent).toContain('Nenhum bairro, lançamento ou tipologia encontrado');
    expect(emptyState?.textContent).toContain('tipologia');
  });

  it('opens curated Bairros em BH suggestions on empty focus, shows Buritis nearby badge, and dismisses on Escape', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([...BAIRROS_BH]),
          },
        },
      ],
    });

    const catalogFixture = TestBed.createComponent(M3SearchBarComponent);
    const catalogComponent = catalogFixture.componentInstance;
    await catalogFixture.whenStable();

    const input = catalogFixture.nativeElement.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    expect(catalogComponent.isDropdownVisible()).toBe(false);

    catalogComponent.onFocus();
    await catalogFixture.whenStable();

    expect(catalogComponent.isDropdownVisible()).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(catalogComponent.listboxId());

    const heading = catalogFixture.nativeElement.querySelector(
      `#${catalogComponent.inputId()}-group-bairros`,
    ) as HTMLElement | null;
    expect(heading?.textContent?.trim()).toBe('Bairros em BH');

    const names = catalogComponent.matchingNeighborhoods().map((n) => n.name);
    expect(names).toEqual(['Estoril', 'Prado', 'Santa Efigênia', 'Serrano', 'Buritis']);
    expect(catalogComponent.matchingLaunches()).toEqual([]);

    const options = Array.from(
      catalogFixture.nativeElement.querySelectorAll('app-m3-search-suggestions [role="option"]'),
    ) as HTMLElement[];
    const buritisOption = options.find((el) => el.textContent?.includes('Buritis'));
    expect(buritisOption?.textContent?.replace(/\s+/g, ' ').trim()).toContain(
      '1 próximo · Estoril',
    );

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await catalogFixture.whenStable();

    expect(catalogComponent.isDropdownVisible()).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
  });

  it('surfaces Buritis nearby launches on autocomplete while keeping empty-state feedback for Savassi', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([...BAIRROS_BH]),
          },
        },
      ],
    });

    const catalogFixture = TestBed.createComponent(M3SearchBarComponent);
    const catalogComponent = catalogFixture.componentInstance;
    await catalogFixture.whenStable();

    const input = catalogFixture.nativeElement.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;

    catalogComponent.onFocus();
    input.value = 'Buritis';
    input.dispatchEvent(new Event('input'));
    await catalogFixture.whenStable();

    const heading = catalogFixture.nativeElement.querySelector(
      `#${catalogComponent.inputId()}-group-bairros`,
    ) as HTMLElement | null;
    expect(heading?.textContent?.trim()).toBe('Bairros');

    expect(catalogComponent.matchingNeighborhoods()).toEqual([
      {
        name: 'Buritis',
        count: 0,
        nearbyBairros: ['Estoril'],
        nearbyCount: 1,
        prefix: '',
        match: 'Buritis',
        suffix: '',
      },
    ]);
    expect(catalogComponent.matchingLaunches().map((l) => l.name)).toEqual(['Prime View']);
    expect(
      catalogFixture.nativeElement.querySelector('[data-testid="search-suggestions-empty"]'),
    ).toBeNull();

    // Unknown neighborhood without a published guide keeps the empty-state feedback
    input.value = 'Savassi';
    input.dispatchEvent(new Event('input'));
    await catalogFixture.whenStable();

    expect(catalogComponent.allSuggestions()).toHaveLength(0);
    const emptyState = catalogFixture.nativeElement.querySelector(
      '[data-testid="search-suggestions-empty"]',
    ) as HTMLElement | null;
    expect(emptyState).not.toBeNull();
    expect(emptyState?.textContent).toContain('Savassi');
  });

  it('announces debounced suggestion counts and zero-match state via LiveAnnouncerService and cancels stale announcements on clear', async () => {
    await fixture.whenStable();
    const liveAnnouncer = TestBed.inject(LiveAnnouncerService);
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;

    vi.useFakeTimers();
    try {
      component.onFocus();

      // Multiple matches ("s" matches Santa Efigênia, Buritis, Estoril)
      input.value = 's';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(liveAnnouncer.message()).toBe('');

      vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
      expect(liveAnnouncer.message()).toBe('3 sugestões encontradas para "s".');

      // Single match ("Estoril")
      input.value = 'Estoril';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
      expect(liveAnnouncer.message()).toBe('1 sugestão encontrada para "Estoril".');

      // Zero matches ("Savassi") without inline duplicate aria-live
      input.value = 'Savassi';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      const emptyState = fixture.nativeElement.querySelector(
        '[data-testid="search-suggestions-empty"]',
      ) as HTMLElement | null;
      expect(emptyState?.getAttribute('role')).toBeNull();
      expect(emptyState?.getAttribute('aria-live')).toBeNull();

      vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
      expect(liveAnnouncer.message()).toBe(
        'Nenhum bairro, lançamento ou tipologia encontrado para "Savassi".',
      );

      // Clearing before debounce completes cancels stale announcements
      input.value = 'Buritis';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      component.handleClear();
      fixture.detectChanges();

      vi.advanceTimersByTime(DEFAULT_ANNOUNCE_DEBOUNCE_MS);
      expect(liveAnnouncer.message()).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
