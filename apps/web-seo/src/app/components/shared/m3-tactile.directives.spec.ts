import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  M3ConnectedGroupDirective,
  M3ConnectedGroupItemDirective,
  M3TabDirective,
  M3TablistDirective,
  type M3ConnectedTone,
} from './m3-tactile.directives';

@Component({
  imports: [M3ConnectedGroupDirective, M3ConnectedGroupItemDirective],
  template: `
    <div appM3ConnectedGroup [tone]="tone()" aria-label="Opções">
      @for (option of options; track option) {
        <button
          type="button"
          appM3ConnectedGroupItem
          [active]="selected() === option"
          (click)="selected.set(option)"
        >
          {{ option }}
        </button>
      }
    </div>
  `,
})
class ConnectedGroupHostComponent {
  readonly tone = signal<M3ConnectedTone>('canvas');
  readonly options = ['A', 'B', 'C'] as const;
  readonly selected = signal<string>('A');
}

@Component({
  imports: [M3TablistDirective, M3TabDirective],
  template: `
    <div appM3Tablist tone="light" aria-label="Dimensões">
      @for (tab of tabs; track tab.id) {
        <button
          type="button"
          appM3Tab
          [id]="'tab-' + tab.id"
          [selected]="activeTab() === tab.id"
          controls="active-tabpanel"
          [disabled]="tab.disabled"
          (click)="activeTab.set(tab.id)"
        >
          {{ tab.label }}
        </button>
      }
    </div>
    <div
      id="active-tabpanel"
      role="tabpanel"
      [attr.aria-labelledby]="'tab-' + activeTab()"
      tabindex="0"
    >
      {{ activeTab() }}
    </div>
  `,
})
class TablistHostComponent {
  readonly tabs = [
    { id: 'lazer', label: 'Lazer', disabled: false },
    { id: 'apto', label: 'Apartamento', disabled: false },
    { id: 'seguranca', label: 'Segurança', disabled: false },
  ] as const;
  readonly activeTab = signal<string>('lazer');
}

describe('M3ConnectedGroupDirective & M3ConnectedGroupItemDirective', () => {
  it('renders role="group", connected classes, aria-pressed, and inherits tone palette', async () => {
    const fixture = TestBed.createComponent(ConnectedGroupHostComponent);
    await fixture.whenStable();

    const group = fixture.nativeElement.querySelector('[role="group"]') as HTMLElement;
    expect(group).not.toBeNull();
    expect(group.classList.contains('terraco-m3-connected-group')).toBe(true);

    const buttons = Array.from(group.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(3);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].classList.contains('terraco-m3-connected-item')).toBe(true);
    expect(buttons[0].classList.contains('terraco-m3-connected-item--active')).toBe(true);
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].className).toContain('bg-canvas');

    buttons[1].click();
    await fixture.whenStable();

    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');

    fixture.componentInstance.tone.set('dark');
    await fixture.whenStable();
    expect(buttons[1].className).toContain('bg-[#F3EFE6]');
    expect(buttons[0].className).toContain('bg-white/[0.08]');
  });
});

describe('M3TablistDirective & M3TabDirective', () => {
  it('manages role="tablist", role="tab", aria-selected, aria-controls, and roving tabindex', async () => {
    const fixture = TestBed.createComponent(TablistHostComponent);
    await fixture.whenStable();

    const tablist = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;
    expect(tablist).not.toBeNull();
    expect(tablist.classList.contains('terraco-m3-connected-group')).toBe(true);

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]')) as HTMLButtonElement[];
    expect(tabs).toHaveLength(3);

    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(tabs[0].getAttribute('aria-controls')).toBe('active-tabpanel');

    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
    expect(tabs[1].getAttribute('tabindex')).toBe('-1');
    expect(tabs[2].getAttribute('aria-selected')).toBe('false');
    expect(tabs[2].getAttribute('tabindex')).toBe('-1');
  });

  it('navigates and wraps with ArrowRight, ArrowLeft, Home, and End keys', async () => {
    const fixture = TestBed.createComponent(TablistHostComponent);
    await fixture.whenStable();

    const tabs = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    ) as HTMLButtonElement[];

    tabs[0].focus();
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('apto');
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute('tabindex')).toBe('0');
    expect(tabs[0].getAttribute('tabindex')).toBe('-1');

    // End moves to last tab
    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('seguranca');
    expect(document.activeElement).toBe(tabs[2]);
    expect(tabs[2].getAttribute('tabindex')).toBe('0');

    // ArrowRight wraps from last tab to first tab
    tabs[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('lazer');
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute('tabindex')).toBe('0');

    // ArrowLeft wraps from first tab to last tab
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('seguranca');
    expect(document.activeElement).toBe(tabs[2]);

    // Home moves to first tab
    tabs[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('lazer');
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('ignores modified arrow key combinations like Alt+ArrowLeft', async () => {
    const fixture = TestBed.createComponent(TablistHostComponent);
    await fixture.whenStable();

    const tabs = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    ) as HTMLButtonElement[];

    tabs[0].focus();
    tabs[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.activeTab()).toBe('lazer');
    expect(document.activeElement).toBe(tabs[0]);
  });
});
