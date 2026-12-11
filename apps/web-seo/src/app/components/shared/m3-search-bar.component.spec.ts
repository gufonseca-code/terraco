import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BairrosService, LancamentosService } from '../../core';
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

  it('navigates suggestions with ArrowDown/ArrowUp, preserves native Home/End caret movement, and selects on Enter', async () => {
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

    const firstDown = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(firstDown);
    await fixture.whenStable();
    expect(firstDown.defaultPrevented).toBe(true);
    expect(component.activeIndex()).toBe(0);
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(0));

    const endEvent = new KeyboardEvent('keydown', { key: 'End', cancelable: true });
    input.dispatchEvent(endEvent);
    await fixture.whenStable();
    expect(endEvent.defaultPrevented).toBe(false);
    expect(component.activeIndex()).toBe(-1);
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    // Enter after Home/End does not select a stale option
    const enterAfterEnd = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    input.dispatchEvent(enterAfterEnd);
    await fixture.whenStable();
    expect(enterAfterEnd.defaultPrevented).toBe(false);
    expect(selected).toEqual([]);

    const upEvent = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(upEvent);
    await fixture.whenStable();
    expect(upEvent.defaultPrevented).toBe(true);
    expect(component.activeIndex()).toBe(2);

    const secondUp = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(secondUp);
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(1);

    const homeEvent = new KeyboardEvent('keydown', { key: 'Home', cancelable: true });
    input.dispatchEvent(homeEvent);
    await fixture.whenStable();
    expect(homeEvent.defaultPrevented).toBe(false);
    expect(component.activeIndex()).toBe(-1);
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    await fixture.whenStable();
    expect(component.activeIndex()).toBe(0);

    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    input.dispatchEvent(enterEvent);
    await fixture.whenStable();

    expect(enterEvent.defaultPrevented).toBe(true);
    expect(selected).toEqual(['Santa Efigênia']);
    expect(component.query()).toBe('Santa Efigênia');
    expect(component.isDropdownVisible()).toBe(false);
  });

  it('reopens dismissed suggestions with ArrowDown, Alt+ArrowDown, and ArrowUp and restores ARIA attributes', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;

    component.onFocus();
    input.value = 's';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.allSuggestions()).toHaveLength(3);

    // Dismiss with Escape, then reopen with ArrowDown -> highlights first option (index 0)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();
    expect(component.isDropdownVisible()).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();

    const arrowDown = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDown);
    await fixture.whenStable();
    expect(arrowDown.defaultPrevented).toBe(true);
    expect(component.isDropdownVisible()).toBe(true);
    expect(component.activeIndex()).toBe(0);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(0));

    // Dismiss with Escape, then reopen with Alt+ArrowDown -> opens without highlighting an option (-1)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();
    expect(component.isDropdownVisible()).toBe(false);

    const altArrowDown = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      altKey: true,
      cancelable: true,
    });
    input.dispatchEvent(altArrowDown);
    await fixture.whenStable();
    expect(altArrowDown.defaultPrevented).toBe(true);
    expect(component.isDropdownVisible()).toBe(true);
    expect(component.activeIndex()).toBe(-1);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    // Dismiss with Escape, then reopen with ArrowUp -> highlights last option
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();
    expect(component.isDropdownVisible()).toBe(false);

    const arrowUp = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUp);
    await fixture.whenStable();
    expect(arrowUp.defaultPrevented).toBe(true);
    expect(component.isDropdownVisible()).toBe(true);
    expect(component.activeIndex()).toBe(2);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(2));

    // Outside click clears isFocused while input retains DOM focus -> ArrowDown still reopens
    component.onOutsideClick();
    await fixture.whenStable();
    expect(component.isDropdownVisible()).toBe(false);

    const reopenAfterOutside = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(reopenAfterOutside);
    await fixture.whenStable();
    expect(reopenAfterOutside.defaultPrevented).toBe(true);
    expect(component.isDropdownVisible()).toBe(true);
    expect(component.activeIndex()).toBe(0);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());
  });

  it('ignores ArrowDown and ArrowUp without preventing default when no suggestions match', async () => {
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;

    component.onFocus();
    input.value = 'Savassi';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(component.allSuggestions()).toHaveLength(0);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();
    expect(component.isDropdownVisible()).toBe(false);

    const arrowDown = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDown);
    await fixture.whenStable();
    expect(arrowDown.defaultPrevented).toBe(false);
    expect(component.isDismissed()).toBe(true);
    expect(component.isDropdownVisible()).toBe(false);

    const arrowUp = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUp);
    await fixture.whenStable();
    expect(arrowUp.defaultPrevented).toBe(false);
    expect(component.isDismissed()).toBe(true);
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
    expect(buritisOption?.textContent?.replace(/\s+/g, ' ').trim()).toContain('Ver próximos');
    expect(buritisOption?.textContent).not.toContain('0 lançamentos');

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

    const buritisOption = catalogFixture.nativeElement.querySelector(
      'app-m3-search-suggestions [role="option"]',
    ) as HTMLElement | null;
    expect(buritisOption?.textContent?.replace(/\s+/g, ' ').trim()).toContain('Ver próximos');
    expect(buritisOption?.textContent).not.toContain('0 lançamentos');

    const selectedNeighborhoods: string[] = [];
    catalogComponent.neighborhoodSelected.subscribe((name) => selectedNeighborhoods.push(name));
    buritisOption?.click();
    await catalogFixture.whenStable();
    expect(selectedNeighborhoods).toEqual(['Buritis']);

    // Unknown neighborhood without a published guide keeps the empty-state feedback
    catalogComponent.onFocus();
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

  it('reads DOM-mutated FormData value on submit and responds to WebMCP SubmitEvent via respondWith()', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
            loadLancamentos: vi.fn().mockResolvedValue([...LANCAMENTOS]),
          },
        },
      ],
    });

    const webMcpFixture = TestBed.createComponent(M3SearchBarComponent);
    const webMcpComponent = webMcpFixture.componentInstance;
    await webMcpFixture.whenStable();

    const submittedValues: string[] = [];
    webMcpComponent.submitted.subscribe((value) => submittedValues.push(value));

    const form = webMcpFixture.nativeElement.querySelector('form') as HTMLFormElement;
    const input = webMcpFixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement;

    // Mutate DOM input directly without dispatching an `input` event (simulating WebMCP agent autofill)
    input.value = '  2 quartos Estoril  ';
    expect(webMcpComponent.query()).toBe('');

    const respondWith = vi.fn();
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true }) as Event & {
      agentInvoked: boolean;
      respondWith: ReturnType<typeof vi.fn>;
    };
    submitEvent.agentInvoked = true;
    submitEvent.respondWith = respondWith;

    form.dispatchEvent(submitEvent);
    await webMcpFixture.whenStable();

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(submittedValues).toEqual(['2 quartos Estoril']);
    expect(webMcpComponent.query()).toBe('2 quartos Estoril');
    expect(webMcpComponent.value()).toBe('2 quartos Estoril');
    expect(respondWith).toHaveBeenCalledTimes(1);

    const responsePromise = respondWith.mock.calls[0]?.[0] as Promise<string>;
    const rawResponse = await responsePromise;
    const parsed = JSON.parse(rawResponse) as { slug: string; bairro: string; url: string }[];
    expect(parsed.map((item) => item.slug)).toEqual(['prime-view']);
    expect(parsed[0]?.bairro).toBe('Estoril');
    expect(parsed[0]?.url).toContain('/lancamentos/prime-view');
  });

  it('keeps standard SPA submit behavior without invoking respondWith for human submissions', async () => {
    await fixture.whenStable();
    const submittedValues: string[] = [];
    component.submitted.subscribe((value) => submittedValues.push(value));

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement;

    input.value = 'Prado';
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(submitEvent);
    await fixture.whenStable();

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(submittedValues).toEqual(['Prado']);
    expect(component.query()).toBe('Prado');
  });
});
