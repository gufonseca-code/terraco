import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
} from './m3-tactile.directives';

@Component({
  imports: [M3ButtonDirective, M3ChipDirective, M3GroupDirective, M3GroupItemDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" appM3Button variant="moss" data-testid="moss-btn">Moss</button>
    <button type="button" appM3Button variant="tonal" data-testid="tonal-btn">Tonal</button>
    <button type="button" appM3Button variant="ghost" data-testid="ghost-btn">Ghost</button>
    <button
      type="button"
      appM3Chip
      tone="light"
      [active]="lightChipActive()"
      data-testid="light-chip"
    >
      Light chip
    </button>
    <a href="#plantas" appM3Chip tone="nav" [active]="navChipActive()" data-testid="nav-chip">
      Plantas
    </a>
    <button
      type="button"
      appM3Button
      variant="dropdown"
      [active]="dropdownActive()"
      data-testid="dropdown-btn"
    >
      Dropdown
    </button>

    <div appM3Group data-testid="flex-group">
      <button type="button" appM3GroupItem [active]="selected() === 0" data-testid="item-0">
        A
      </button>
      <button type="button" appM3GroupItem [active]="selected() === 1" data-testid="item-1">
        B
      </button>
    </div>

    <div appM3Group layout="grid" data-testid="grid-group">
      <button type="button" appM3GroupItem [active]="true">1</button>
    </div>
  `,
})
class TestHostComponent {
  readonly dropdownActive = signal(false);
  readonly lightChipActive = signal(false);
  readonly navChipActive = signal(false);
  readonly selected = signal(0);
}

describe('M3 tactile directives', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(TestHostComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('applies moss and ghost button variants cleanly', () => {
    const moss = hostEl.querySelector('[data-testid="moss-btn"]')!;
    expect(moss.classList.contains('terraco-btn')).toBe(true);
    expect(moss.classList.contains('terraco-btn-moss')).toBe(true);
    expect(moss.classList.contains('bg-brand')).toBe(true);

    const ghost = hostEl.querySelector('[data-testid="ghost-btn"]')!;
    expect(ghost.classList.contains('terraco-btn')).toBe(true);
    expect(ghost.classList.contains('text-ink-muted')).toBe(true);
  });

  it('applies dropdown trigger classes without stacking .terraco-btn', async () => {
    const dropdown = hostEl.querySelector('[data-testid="dropdown-btn"]')!;
    expect(dropdown.classList.contains('terraco-dropdown-trigger')).toBe(true);
    expect(dropdown.classList.contains('terraco-btn')).toBe(false);
    expect(dropdown.classList.contains('bg-elevated')).toBe(true);

    fixture.componentInstance.dropdownActive.set(true);
    await fixture.whenStable();

    expect(dropdown.classList.contains('terraco-dropdown-trigger')).toBe(true);
    expect(dropdown.classList.contains('terraco-btn')).toBe(false);
    expect(dropdown.classList.contains('bg-brand')).toBe(true);
  });

  it('applies connected group and group item classes for flex and grid layouts', async () => {
    const flexGroup = hostEl.querySelector('[data-testid="flex-group"]')!;
    const gridGroup = hostEl.querySelector('[data-testid="grid-group"]')!;
    const item0 = hostEl.querySelector('[data-testid="item-0"]')!;
    const item1 = hostEl.querySelector('[data-testid="item-1"]')!;

    expect(flexGroup.classList.contains('terraco-m3-group')).toBe(true);
    expect(gridGroup.classList.contains('terraco-m3-group-grid')).toBe(true);
    expect(item0.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(item0.classList.contains('terraco-m3-group-item--active')).toBe(true);
    expect(item1.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(item1.classList.contains('terraco-m3-group-item--active')).toBe(false);

    fixture.componentInstance.selected.set(1);
    await fixture.whenStable();

    expect(item0.classList.contains('terraco-m3-group-item--active')).toBe(false);
    expect(item1.classList.contains('terraco-m3-group-item--active')).toBe(true);
  });

  it('applies compliant control borders to tonal buttons and inactive light chips', async () => {
    const tonal = hostEl.querySelector('[data-testid="tonal-btn"]')!;
    expect(tonal.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(tonal.classList.contains('border')).toBe(true);
    expect(tonal.classList.contains('border-border-control')).toBe(true);

    const lightChip = hostEl.querySelector('[data-testid="light-chip"]')!;
    expect(lightChip.classList.contains('border')).toBe(true);
    expect(lightChip.classList.contains('border-border-control')).toBe(true);

    fixture.componentInstance.lightChipActive.set(true);
    await fixture.whenStable();

    expect(lightChip.classList.contains('bg-ink')).toBe(true);
    expect(lightChip.classList.contains('text-ink-inverse')).toBe(true);
    expect(lightChip.classList.contains('border-border-control')).toBe(false);
  });

  it('renders active nav chips with high-contrast dark graphite fill and inverse text', async () => {
    const navChip = hostEl.querySelector('[data-testid="nav-chip"]')!;
    expect(navChip.classList.contains('bg-transparent')).toBe(true);
    expect(navChip.classList.contains('text-ink-muted')).toBe(true);

    fixture.componentInstance.navChipActive.set(true);
    await fixture.whenStable();

    expect(navChip.classList.contains('terraco-m3-chip--active')).toBe(true);
    expect(navChip.classList.contains('bg-ink')).toBe(true);
    expect(navChip.classList.contains('text-ink-inverse')).toBe(true);
  });
});
