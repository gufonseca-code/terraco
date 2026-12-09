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
});
