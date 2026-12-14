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
});
