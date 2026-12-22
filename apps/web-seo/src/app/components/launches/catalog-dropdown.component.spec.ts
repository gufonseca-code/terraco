import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CatalogDropdownComponent, type CatalogDropdownOption } from './catalog-dropdown.component';

const SAMPLE_OPTIONS: readonly CatalogDropdownOption[] = [
  { value: 'Todos', label: 'Todos os bairros' },
  { value: 'Estoril', label: 'Estoril' },
  { value: 'Prado', label: 'Prado' },
];

describe('CatalogDropdownComponent', () => {
  let fixture: ComponentFixture<CatalogDropdownComponent>;
  let component: CatalogDropdownComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CatalogDropdownComponent],
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(CatalogDropdownComponent);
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

  it('renders trigger label, ARIA attributes, active filter styling, and neutral sort styling', async () => {
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(trigger.textContent?.trim()).toContain('Bairro: Todos');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    expect(trigger.getAttribute('aria-controls')).toBe('bairro-filter-listbox');
    expect(trigger.className).toContain('terraco-dropdown-trigger');
    expect(trigger.className).toContain('bg-elevated');
    expect(trigger.className).toContain('sm:min-h-[42px]');

    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    expect(trigger.className).toContain('bg-brand');
    expect(trigger.className).toContain('text-ink-inverse');
    expect(trigger.querySelector('.terraco-dropdown-chevron')?.getAttribute('class')).toContain(
      'text-ink-inverse',
    );

    fixture.componentRef.setInput('triggerVariant', 'sort');
    await fixture.whenStable();
    expect(trigger.className).toContain('bg-elevated');
    expect(trigger.className).toContain('sm:min-h-[38px]');
    expect(trigger.querySelector('.terraco-dropdown-chevron')?.getAttribute('class')).toContain(
      'text-[#1C1B19]/75',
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

  it('focuses the selected option when opened and restores trigger focus via focusTrigger()', async () => {
    fixture.componentRef.setInput('selectedValue', 'Estoril');
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    expect(listbox).not.toBeNull();
    expect(listbox.getAttribute('aria-label')).toBe('Filtrar por bairro');

    const selectedOption = listbox.querySelector('[aria-selected="true"]') as HTMLElement;
    expect(selectedOption).not.toBeNull();
    expect(selectedOption.textContent).toContain('Estoril');
    expect(selectedOption.textContent).toContain('✓');
    expect(document.activeElement).toBe(selectedOption);

    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    component.focusTrigger();
    expect(document.activeElement).toBe(trigger);
  });

  it('emits valueSelected once on click, Enter, and Space', async () => {
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();

    const selectedValues: string[] = [];
    component.valueSelected.subscribe((value) => selectedValues.push(value));

    const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'));
    options[1].click();
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril']);

    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril', 'Prado']);

    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    listbox.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();

    expect(selectedValues).toEqual(['Estoril', 'Prado', 'Estoril']);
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

  it('applies panelClass width override and flips/clamps on narrow viewports', async () => {
    fixture.componentRef.setInput('panelClass', 'min-w-[240px]');
    await fixture.whenStable();

    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });

    try {
      const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      const rectSpy = vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
        left: 160,
        right: 340,
        top: 200,
        bottom: 244,
        width: 180,
        height: 44,
        x: 160,
        y: 200,
        toJSON: () => ({}),
      });

      fixture.componentRef.setInput('open', true);
      await fixture.whenStable();

      const listbox = fixture.nativeElement.querySelector('#bairro-filter-listbox') as HTMLElement;
      expect(listbox.className).toContain('min-w-[240px]');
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
});
