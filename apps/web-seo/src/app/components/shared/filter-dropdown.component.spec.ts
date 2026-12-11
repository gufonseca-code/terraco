import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FilterDropdownComponent, type FilterDropdownOption } from './filter-dropdown.component';

@Component({
  imports: [FilterDropdownComponent],
  template: `
    <app-filter-dropdown
      listboxId="test-filter-listbox"
      ariaLabel="Filtrar opções"
      triggerLabel="Ordenar: Relevância"
      [options]="options"
      [selectedValue]="selected()"
      [align]="align()"
      [(open)]="open"
      (optionSelected)="selected.set($event)"
    />
    <button type="button" data-outside>Fora</button>
  `,
})
class FilterDropdownHostComponent {
  readonly options: readonly FilterDropdownOption[] = [
    { value: 'relevancia', label: 'Relevância' },
    { value: 'menor-preco', label: 'Menor preço' },
    { value: 'maior-preco', label: 'Maior preço' },
  ];
  readonly selected = signal('relevancia');
  readonly align = signal<'start' | 'end'>('start');
  readonly open = signal(false);
}

describe('FilterDropdownComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FilterDropdownHostComponent],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('applies vertical scroll containment and un-gated align="end" classes on the listbox panel', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    fixture.componentInstance.align.set('end');
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    const listbox = fixture.nativeElement.querySelector(
      '#test-filter-listbox',
    ) as HTMLElement | null;
    expect(listbox).not.toBeNull();
    expect(listbox?.classList.contains('max-h-[min(60vh,320px)]')).toBe(true);
    expect(listbox?.classList.contains('overflow-y-auto')).toBe(true);
    expect(listbox?.classList.contains('left-auto')).toBe(true);
    expect(listbox?.classList.contains('right-0')).toBe(true);
    expect(listbox?.classList.contains('sm:right-0')).toBe(false);
  });

  it('clamps horizontal placement when the opened panel would overflow the right viewport edge', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    const originalInnerWidth = window.innerWidth;
    const originalGetBCR = HTMLElement.prototype.getBoundingClientRect;

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 360,
    });
    HTMLElement.prototype.getBoundingClientRect = vi.fn(function (this: HTMLElement) {
      if (this.id === 'test-filter-listbox') {
        return {
          x: 200,
          y: 120,
          width: 220,
          height: 180,
          top: 120,
          right: 420,
          bottom: 300,
          left: 200,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return originalGetBCR.call(this);
    });

    try {
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      const listbox = fixture.nativeElement.querySelector(
        '#test-filter-listbox',
      ) as HTMLElement | null;
      expect(listbox).not.toBeNull();
      // Viewport 360 - 16px gutter = 344; rect.right = 420 => shift = -76px
      expect(listbox?.style.marginLeft).toBe('-76px');
      expect(listbox?.style.marginRight).toBe('');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalGetBCR;
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('clamps horizontal placement when align="end" panel would overflow the left viewport edge', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    const originalInnerWidth = window.innerWidth;
    const originalGetBCR = HTMLElement.prototype.getBoundingClientRect;

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 360,
    });
    HTMLElement.prototype.getBoundingClientRect = vi.fn(function (this: HTMLElement) {
      if (this.id === 'test-filter-listbox') {
        return {
          x: -24,
          y: 120,
          width: 220,
          height: 180,
          top: 120,
          right: 196,
          bottom: 300,
          left: -24,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return originalGetBCR.call(this);
    });

    try {
      fixture.componentInstance.align.set('end');
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      const listbox = fixture.nativeElement.querySelector(
        '#test-filter-listbox',
      ) as HTMLElement | null;
      expect(listbox).not.toBeNull();
      // Gutter 16 - (-24) = +40px => anchored at right-0, so marginRight = -40px
      expect(listbox?.style.marginRight).toBe('-40px');
      expect(listbox?.style.marginLeft).toBe('');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalGetBCR;
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('closes the menu when focus moves outside the host without restoring focus to the trigger', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    const host = fixture.nativeElement.querySelector('app-filter-dropdown') as HTMLElement;
    const trigger = host.querySelector('button') as HTMLButtonElement;
    const outsideButton = fixture.nativeElement.querySelector(
      '[data-outside]',
    ) as HTMLButtonElement;
    const focusSpy = vi.spyOn(trigger, 'focus');

    outsideButton.focus();
    host.dispatchEvent(
      new FocusEvent('focusout', {
        bubbles: true,
        relatedTarget: outsideButton,
      }),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('keeps the menu open when focus moves between the trigger and listbox options', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    const host = fixture.nativeElement.querySelector('app-filter-dropdown') as HTMLElement;
    const trigger = host.querySelector('button') as HTMLButtonElement;
    const option = host.querySelector('[role="option"]') as HTMLElement;
    expect(option).not.toBeNull();

    trigger.dispatchEvent(
      new FocusEvent('focusout', {
        bubbles: true,
        relatedTarget: option,
      }),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('checks document.activeElement on a microtask when focusout has null relatedTarget', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    document.body.appendChild(fixture.nativeElement);
    try {
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      const host = fixture.nativeElement.querySelector('app-filter-dropdown') as HTMLElement;
      const trigger = host.querySelector('button') as HTMLButtonElement;
      const outsideButton = fixture.nativeElement.querySelector(
        '[data-outside]',
      ) as HTMLButtonElement;

      // Active element still inside host: should stay open
      trigger.focus();
      host.dispatchEvent(
        new FocusEvent('focusout', {
          bubbles: true,
          relatedTarget: null,
        }),
      );
      await Promise.resolve();
      await fixture.whenStable();
      expect(fixture.componentInstance.open()).toBe(true);

      // Active element moved outside host: should close on microtask
      outsideButton.focus();
      host.dispatchEvent(
        new FocusEvent('focusout', {
          bubbles: true,
          relatedTarget: null,
        }),
      );
      await Promise.resolve();
      await fixture.whenStable();
      expect(fixture.componentInstance.open()).toBe(false);
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('renders the selected option check icon with text-brand to match the green option border', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    const selectedOption = fixture.nativeElement.querySelector(
      '#test-filter-listbox [role="option"][aria-selected="true"]',
    ) as HTMLElement | null;
    expect(selectedOption).not.toBeNull();

    const checkSvg = selectedOption?.querySelector('svg');
    expect(checkSvg).not.toBeNull();
    expect(checkSvg?.classList.contains('text-brand')).toBe(true);
    expect(checkSvg?.classList.contains('text-highlight-text')).toBe(false);
  });
});
