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
    <button id="outside-control" type="button">Fora do filtro</button>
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
      // Gutter 16 - (-24) = +40px
      expect(listbox?.style.marginLeft).toBe('40px');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalGetBCR;
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });

  it('binds aria-controls on the trigger only while the listbox is open', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector(
      'app-filter-dropdown button',
    ) as HTMLButtonElement;
    expect(trigger.getAttribute('aria-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('#test-filter-listbox')).toBeNull();

    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    expect(trigger.getAttribute('aria-controls')).toBe('test-filter-listbox');
    expect(fixture.nativeElement.querySelector('#test-filter-listbox')).not.toBeNull();

    fixture.componentInstance.open.set(false);
    await fixture.whenStable();

    expect(trigger.getAttribute('aria-controls')).toBeNull();
  });

  it('closes without refocusing the trigger when focus moves outside the host on focusout', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    document.body.appendChild(fixture.nativeElement);

    try {
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      const host = fixture.nativeElement.querySelector('app-filter-dropdown') as HTMLElement;
      const trigger = host.querySelector('button') as HTMLButtonElement;
      const outside = fixture.nativeElement.querySelector('#outside-control') as HTMLButtonElement;
      const listbox = host.querySelector('#test-filter-listbox') as HTMLElement;

      // Focus moving inside the host must keep the dropdown open
      trigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: listbox }));
      await fixture.whenStable();
      expect(fixture.componentInstance.open()).toBe(true);

      // Focus moving outside the host must close the dropdown without stealing focus back
      outside.focus();
      trigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
      await fixture.whenStable();

      expect(fixture.componentInstance.open()).toBe(false);
      expect(document.activeElement).toBe(outside);
    } finally {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
  });

  it('returns focus to the trigger on Escape only when focus is inside the dropdown host', async () => {
    const fixture = TestBed.createComponent(FilterDropdownHostComponent);
    document.body.appendChild(fixture.nativeElement);

    try {
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      const host = fixture.nativeElement.querySelector('app-filter-dropdown') as HTMLElement;
      const trigger = host.querySelector('button') as HTMLButtonElement;
      const listbox = host.querySelector('#test-filter-listbox') as HTMLElement;
      const outside = fixture.nativeElement.querySelector('#outside-control') as HTMLButtonElement;

      // Escape with focus inside the dropdown closes and restores focus to trigger
      listbox.focus();
      expect(host.contains(document.activeElement)).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(fixture.componentInstance.open()).toBe(false);
      expect(document.activeElement).toBe(trigger);

      // Reopen and move focus outside without triggering focusout, then press Escape
      fixture.componentInstance.open.set(true);
      await fixture.whenStable();

      outside.focus();
      expect(document.activeElement).toBe(outside);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(fixture.componentInstance.open()).toBe(false);
      expect(document.activeElement).toBe(outside);
    } finally {
      fixture.destroy();
      fixture.nativeElement.remove();
    }
  });
});
