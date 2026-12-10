import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LancamentosService } from '../../core';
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
});
