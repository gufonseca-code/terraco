import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  BAIRROS_BH,
  BairrosService,
  LANCAMENTOS,
  LancamentosService,
  toLancamentoListSummary,
} from '../../core';
import { M3SearchBarComponent } from './m3-search-bar.component';

describe('M3SearchBarComponent', () => {
  let fixture: ComponentFixture<M3SearchBarComponent>;
  let component: M3SearchBarComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const lancamentosService = TestBed.inject(LancamentosService);
    const bairrosService = TestBed.inject(BairrosService);
    lancamentosService.lancamentos.set([...LANCAMENTOS]);
    bairrosService.bairros.set([...BAIRROS_BH]);

    fixture = TestBed.createComponent(M3SearchBarComponent);
    component = fixture.componentInstance;
  });

  function getCombobox(): HTMLInputElement {
    return fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
  }

  it('reopens dismissed suggestions on ArrowDown and ArrowUp with matching options', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'e';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const optionCount = component.allSuggestions().length;
    expect(optionCount).toBeGreaterThan(1);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    // Dismiss with Escape
    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    input.dispatchEvent(escapeEvent);
    await fixture.whenStable();

    expect(escapeEvent.defaultPrevented).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    // Reopen with ArrowDown -> highlights first option
    const arrowDownEvent = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDownEvent);
    await fixture.whenStable();

    expect(arrowDownEvent.defaultPrevented).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(0));

    // Dismiss again with Escape
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();
    expect(input.getAttribute('aria-expanded')).toBe('false');

    // Reopen with ArrowUp -> highlights last option
    const arrowUpEvent = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUpEvent);
    await fixture.whenStable();

    expect(arrowUpEvent.defaultPrevented).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(optionCount - 1));
  });

  it('keeps empty-state open without trapping ArrowDown/ArrowUp and does not reopen after Escape', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'zzzz-sem-correspondencia';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.allSuggestions().length).toBe(0);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();

    const arrowDownOpen = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDownOpen);
    await fixture.whenStable();

    expect(arrowDownOpen.defaultPrevented).toBe(false);
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    const arrowUpOpen = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUpOpen);
    await fixture.whenStable();

    expect(arrowUpOpen.defaultPrevented).toBe(false);
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    input.dispatchEvent(escapeEvent);
    await fixture.whenStable();

    expect(escapeEvent.defaultPrevented).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();

    const arrowDownDismissed = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDownDismissed);
    await fixture.whenStable();

    expect(arrowDownDismissed.defaultPrevented).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    const arrowUpDismissed = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUpDismissed);
    await fixture.whenStable();

    expect(arrowUpDismissed.defaultPrevented).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
  });

  it('binds aria-controls only when the listbox is mounted', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    // Closed initially
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();

    // Open with matching query
    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'e';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());
    const listbox = fixture.nativeElement.querySelector(`[id="${component.listboxId()}"]`);
    expect(listbox?.getAttribute('role')).toBe('listbox');

    // Dismiss with Escape clears aria-controls
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();

    // Reopen with ArrowDown restores aria-controls
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId());

    // Blur clears aria-controls
    input.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();

    // Zero-result query opens inline empty state while keeping aria-controls unset (no listbox)
    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'zzzz-sem-correspondencia';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('matches typology queries like 2 quartos and studio and displays quartos in the subtitle', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = '2 quartos';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    const twoBedroomSlugs = component.matchingLaunches().map((item) => item.slug);
    expect(twoBedroomSlugs).toEqual(['horizon', 'prime-view', 'upside-square']);
    expect(component.matchingLaunches().every((item) => item.showQuartos)).toBe(true);
    expect(component.matchingLaunches()[0]?.quartosMatch).toBe('2 quartos');
    expect(component.matchingLaunches()[1]?.quartosMatch).toBe('2 quartos');
    expect(component.matchingLaunches()[2]?.quartosMatch).toBe('');

    const renderedText = (fixture.nativeElement.textContent as string) ?? '';
    expect(renderedText).toContain('Estoril');
    expect(renderedText).toContain('1 e 2 quartos com suíte');
    expect(renderedText).toContain('Studios, 1 quarto e 2 suítes');

    input.value = 'studio';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    const studioSlugs = component.matchingLaunches().map((item) => item.slug);
    expect(studioSlugs).toEqual(['brumadinho-165', 'upside-square']);
    expect(component.matchingLaunches().every((item) => item.showQuartos)).toBe(true);
  });

  it('matches all 3 launches for 1 quarto and 2 suítes with both raw launches and structured summaries', async () => {
    const lancamentosService = TestBed.inject(LancamentosService);
    await fixture.whenStable();
    const input = getCombobox();

    for (const dataset of [[...LANCAMENTOS], LANCAMENTOS.map(toLancamentoListSummary)]) {
      lancamentosService.lancamentos.set(dataset);
      await fixture.whenStable();

      input.dispatchEvent(new FocusEvent('focus'));
      input.value = '1 quarto';
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();

      expect(component.matchingLaunches().map((item) => item.slug)).toEqual([
        'horizon',
        'prime-view',
        'upside-square',
      ]);
      expect(component.matchingLaunches().every((item) => item.showQuartos)).toBe(true);

      input.value = '2 suítes';
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();

      expect(component.matchingLaunches().map((item) => item.slug)).toEqual([
        'horizon',
        'prime-view',
        'upside-square',
      ]);
    }
  });

  it('ranks launch suggestions by name prefix, name match, neighborhood match, then typology match', async () => {
    const lancamentosService = TestBed.inject(LancamentosService);
    const baseLaunch = LANCAMENTOS[0];
    lancamentosService.lancamentos.set([
      {
        ...baseLaunch,
        slug: 'typology-match',
        nome: 'Alpha Residencial',
        bairro: 'Centro',
        quartos: '2 quartos',
        tipologias: 'Studio exclusivo',
        tags: [],
      },
      {
        ...baseLaunch,
        slug: 'bairro-match',
        nome: 'Beta Tower',
        bairro: 'Studio Park',
        quartos: '3 quartos',
        tipologias: 'Tipo',
        tags: [],
      },
      {
        ...baseLaunch,
        slug: 'name-contains',
        nome: 'Grand Studio BH',
        bairro: 'Funcionários',
        quartos: '1 quarto',
        tipologias: 'Tipo',
        tags: [],
      },
      {
        ...baseLaunch,
        slug: 'name-prefix',
        nome: 'Studio Prime',
        bairro: 'Lourdes',
        quartos: '1 quarto',
        tipologias: 'Tipo',
        tags: [],
      },
    ]);

    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'studio';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.matchingLaunches().map((item) => item.slug)).toEqual([
      'name-prefix',
      'name-contains',
      'bairro-match',
      'typology-match',
    ]);
  });

  it('does not treat "todas" as a wildcard typology match', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'todas';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.matchingLaunches().length).toBe(0);
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('renders inline empty state for uncovered neighborhoods with clear and view-all recovery actions', async () => {
    const clearedSpy = vi.fn();
    const submittedSpy = vi.fn();
    component.cleared.subscribe(clearedSpy);
    component.submitted.subscribe(submittedSpy);

    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'Savassi';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('true');
    const statusEl = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement | null;
    expect(statusEl).not.toBeNull();
    expect(statusEl?.textContent).toContain('Savassi');

    const buttons = Array.from(statusEl?.querySelectorAll('button') ?? []) as HTMLButtonElement[];
    const clearButton = buttons.find((btn) => btn.textContent?.includes('Limpar busca'));
    const viewAllButton = buttons.find((btn) =>
      btn.textContent?.includes('Ver todos os lançamentos'),
    );
    expect(clearButton).toBeDefined();
    expect(viewAllButton).toBeDefined();

    // Test Clear action
    clearButton?.click();
    await fixture.whenStable();

    expect(clearedSpy).toHaveBeenCalledTimes(1);
    expect(component.query()).toBe('');
    expect(input.getAttribute('aria-expanded')).toBe('false');

    // Re-enter uncovered neighborhood and test View All action
    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'Savassi';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const reopenedStatus = fixture.nativeElement.querySelector(
      '[role="status"]',
    ) as HTMLElement | null;
    const reopenedViewAll = Array.from(reopenedStatus?.querySelectorAll('button') ?? []).find(
      (btn) => btn.textContent?.includes('Ver todos os lançamentos'),
    ) as HTMLButtonElement | undefined;
    reopenedViewAll?.click();
    await fixture.whenStable();

    expect(submittedSpy).toHaveBeenCalledWith('');
    expect(component.query()).toBe('');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('exposes default accessible label and placeholder mentioning typology', async () => {
    await fixture.whenStable();
    const input = getCombobox();
    const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement | null;

    expect(label?.textContent?.trim()).toBe('Buscar por bairro, lançamento ou tipologia');
    expect(input.getAttribute('placeholder')).toBe('Bairro, lançamento ou tipologia');
  });

  it('renders direct listbox > group > option hierarchy without ul or li wrappers', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'e';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement | null;
    expect(listbox).not.toBeNull();
    expect(listbox?.id).toBe(component.listboxId());
    expect(listbox?.querySelectorAll('ul, li').length).toBe(0);

    const groups = Array.from(listbox?.querySelectorAll('[role="group"]') ?? []);
    expect(groups.length).toBe(2);
    for (const group of groups) {
      expect(group.parentElement).toBe(listbox);
    }

    const options = Array.from(listbox?.querySelectorAll('[role="option"]') ?? []);
    expect(options.length).toBe(component.allSuggestions().length);
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(option.tagName).toBe('DIV');
      expect(option.parentElement?.getAttribute('role')).toBe('group');
      expect(option.parentElement?.parentElement).toBe(listbox);
    }

    // Divider renders when both groups are present
    expect(listbox?.querySelectorAll(':scope > [aria-hidden="true"].border-t').length).toBe(1);

    // Single-group edge case: only neighborhoods match (no launches)
    const lancamentosService = TestBed.inject(LancamentosService);
    lancamentosService.lancamentos.set([]);
    await fixture.whenStable();

    const updatedListbox = fixture.nativeElement.querySelector(
      '[role="listbox"]',
    ) as HTMLElement | null;
    expect(updatedListbox?.querySelectorAll('[role="group"]').length).toBe(1);
    expect(updatedListbox?.querySelectorAll(':scope > [aria-hidden="true"].border-t').length).toBe(
      0,
    );
  });
});
