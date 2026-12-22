import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BAIRROS_BH, BairrosService, LANCAMENTOS, LancamentosService } from '../../core';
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

  it('does not reopen listbox on ArrowDown or ArrowUp when no suggestions match', async () => {
    await fixture.whenStable();
    const input = getCombobox();

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'zzzz-sem-correspondencia';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.allSuggestions().length).toBe(0);
    expect(input.getAttribute('aria-expanded')).toBe('false');

    const arrowDownEvent = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    input.dispatchEvent(arrowDownEvent);
    await fixture.whenStable();

    expect(arrowDownEvent.defaultPrevented).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    const arrowUpEvent = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
    input.dispatchEvent(arrowUpEvent);
    await fixture.whenStable();

    expect(arrowUpEvent.defaultPrevented).toBe(false);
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

    // Zero-result query keeps aria-controls unset
    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'zzzz-sem-correspondencia';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-controls')).toBeNull();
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
