import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  M3FilterDropdownComponent,
  type M3FilterDropdownOption,
} from './m3-filter-dropdown.component';

const SAMPLE_OPTIONS: readonly M3FilterDropdownOption[] = [
  { value: 'Todos', label: 'Todos os bairros' },
  { value: 'Estoril', label: 'Estoril' },
  { value: 'Prado', label: 'Prado' },
];

describe('M3FilterDropdownComponent', () => {
  let fixture: ComponentFixture<M3FilterDropdownComponent>;
  let component: M3FilterDropdownComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [M3FilterDropdownComponent],
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(M3FilterDropdownComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('listboxId', 'bairro-filter-listbox');
    fixture.componentRef.setInput('listboxAriaLabel', 'Filtrar por bairro');
    fixture.componentRef.setInput('triggerLabel', 'Bairro: Todos');
    fixture.componentRef.setInput('options', SAMPLE_OPTIONS);
    fixture.componentRef.setInput('selectedValue', 'Todos');
    fixture.componentRef.setInput('active', false);
    fixture.componentRef.setInput('open', false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders trigger label, ARIA attributes, active filter styling, and neutral sort styling without stacking .terraco-btn', async () => {
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(trigger.textContent?.trim()).toContain('Bairro: Todos');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-controls')).toBe('bairro-filter-listbox');
    expect(trigger.classList.contains('terraco-dropdown-trigger')).toBe(true);
    expect(trigger.classList.contains('terraco-btn')).toBe(false);
    expect(trigger.className).toContain('bg-elevated');
    expect(trigger.className).toContain('sm:min-h-[42px]');

    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    expect(trigger.classList.contains('terraco-btn')).toBe(false);
    expect(trigger.className).toContain('bg-brand');
    expect(trigger.className).toContain('text-ink-inverse');
    expect(trigger.querySelector('.terraco-dropdown-chevron')?.getAttribute('class')).toContain(
      'text-ink-inverse',
    );

    fixture.componentRef.setInput('triggerVariant', 'sort');
    await fixture.whenStable();
    expect(trigger.classList.contains('terraco-dropdown-trigger')).toBe(true);
    expect(trigger.classList.contains('terraco-btn')).toBe(false);
    expect(trigger.className).toContain('bg-elevated');
    expect(trigger.className).toContain('sm:min-h-[38px]');
    expect(trigger.querySelector('.terraco-dropdown-chevron')?.getAttribute('class')).toContain(
      'text-ink/75',
    );
  });

  it('emits openChange on trigger click and ArrowDown/ArrowUp keydown', async () => {
    await fixture.whenStable();
    const openEvents: boolean[] = [];
    component.openChange.subscribe((next) => openEvents.push(next));

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.click();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));

    expect(openEvents).toEqual([true, true, true]);

    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    trigger.click();

    expect(openEvents).toEqual([true, true, true, false]);
  });

  it('focuses the selected option when opened and restores trigger focus on Escape dismissal', async () => {
    fixture.componentRef.setInput('selectedValue', 'Estoril');
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const openEvents: boolean[] = [];
    component.openChange.subscribe((next) => openEvents.push(next));

    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    expect(listbox).not.toBeNull();
    expect(listbox.getAttribute('aria-label')).toBe('Filtrar por bairro');

    const selectedOption = listbox.querySelector('[aria-selected="true"]') as HTMLElement;
    expect(selectedOption).not.toBeNull();
    expect(selectedOption.textContent).toContain('Estoril');
    expect(selectedOption.textContent).toContain('✓');
    expect(document.activeElement).toBe(selectedOption);

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(openEvents).toEqual([false]);
    expect(document.activeElement).toBe(trigger);
  });

  it('emits valueSelected once, emits openChange(false), and restores trigger focus on click, Enter, and Space', async () => {
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const selectedValues: string[] = [];
    const openEvents: boolean[] = [];
    component.valueSelected.subscribe((value) => selectedValues.push(value));
    component.openChange.subscribe((next) => openEvents.push(next));

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'));
    options[1].click();
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril']);
    expect(openEvents).toEqual([false]);
    expect(document.activeElement).toBe(trigger);

    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril', 'Prado']);
    expect(openEvents).toEqual([false, false]);
    expect(document.activeElement).toBe(trigger);

    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril', 'Prado', 'Estoril']);
    expect(openEvents).toEqual([false, false, false]);
    expect(document.activeElement).toBe(trigger);
  });

  it('emits openChange(false) when focus leaves the dropdown but stays open for internal focus', async () => {
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const openEvents: boolean[] = [];
    component.openChange.subscribe((next) => openEvents.push(next));

    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    const secondOption = listbox.querySelectorAll<HTMLElement>('[role="option"]')[1];

    listbox.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: secondOption }),
    );
    expect(openEvents).toEqual([]);

    const outsideButton = document.createElement('button');
    document.body.appendChild(outsideButton);
    try {
      listbox.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: outsideButton }),
      );
      expect(openEvents).toEqual([false]);
    } finally {
      outsideButton.remove();
    }
  });

  it('applies panelClass width override and flips/clamps on narrow viewports (390px and 320px)', async () => {
    fixture.componentRef.setInput('panelClass', 'min-w-[240px]');
    await fixture.whenStable();

    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });

    try {
      const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      const rectSpy = vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
        left: 190,
        right: 370,
        top: 200,
        bottom: 244,
        width: 180,
        height: 44,
        x: 190,
        y: 200,
        toJSON: () => ({}),
      });

      fixture.componentRef.setInput('open', true);
      await fixture.whenStable();

      const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
      expect(listbox.className).toContain('min-w-[240px]');
      expect(listbox.className).toContain('max-w-[calc(100vw-2rem)]');
      expect(listbox.className).toContain('right-0');
      expect(listbox.className).toContain('left-auto');
      expect(listbox.style.right).toBe('');

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 });
      rectSpy.mockReturnValue({
        left: 140,
        right: 220,
        top: 200,
        bottom: 244,
        width: 80,
        height: 44,
        x: 140,
        y: 200,
        toJSON: () => ({}),
      });
      window.dispatchEvent(new Event('resize'));
      await fixture.whenStable();

      expect(listbox.className).toContain('right-0');
      expect(listbox.className).toContain('left-auto');
      expect(listbox.style.right).toBe('-36px');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('renders optional caption and hairline divider classes for pinned options', async () => {
    fixture.componentRef.setInput('options', [
      { value: 'Todos', label: 'Todos os bairros' },
      { value: 'Buritis', label: 'Buritis', caption: 'Sem lançamentos', pinned: true },
      { value: 'Estoril', label: 'Estoril' },
    ]);
    fixture.componentRef.setInput('selectedValue', 'Buritis');
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#bairro-filter-listbox li[role="option"]'),
    ) as HTMLElement[];
    expect(options).toHaveLength(3);
    expect(options[0].getAttribute('aria-selected')).toBe('false');
    expect(options[1].textContent).toContain('Buritis');
    expect(options[1].textContent).toContain('Sem lançamentos');
    expect(options[1].textContent).toContain('✓');
    expect(options[1].getAttribute('aria-selected')).toBe('true');
    expect(options[1].className).toContain('after:h-px');
    expect(options[2].className).not.toContain('after:h-px');
    expect(document.activeElement).toBe(options[1]);
  });

  it('caps open filter dropdown panel stacking at z-30 below the sticky header', async () => {
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    expect(listbox.classList.contains('z-30')).toBe(true);
    expect(listbox.classList.contains('z-40')).toBe(false);
  });
});
