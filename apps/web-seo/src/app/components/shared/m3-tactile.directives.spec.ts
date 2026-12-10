import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  M3AccordionTriggerDirective,
  M3ButtonDirective,
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
  M3MediaTileDirective,
  M3OptionDirective,
} from './m3-tactile.directives';

@Component({
  imports: [
    M3AccordionTriggerDirective,
    M3ButtonDirective,
    M3ChipDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    M3MediaTileDirective,
    M3OptionDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" appM3Button variant="moss" data-testid="moss-btn">Moss</button>
    <button type="button" appM3Button variant="ink" data-testid="ink-btn">Ink</button>
    <button type="button" appM3Button variant="tonal" data-testid="tonal-btn">Tonal</button>
    <button type="button" appM3Button variant="ghost" data-testid="ghost-btn">Ghost</button>
    <button type="button" appM3Button variant="icon" data-testid="icon-btn">Icon</button>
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

    <div appM3Group layout="stack-sm" data-testid="stack-sm-group">
      <button type="button" appM3GroupItem [active]="true">Opção longa 1</button>
      <button type="button" appM3GroupItem [active]="false">Opção longa 2</button>
    </div>

    <ul>
      <li appM3Option [active]="optionActive()" data-testid="option-item">Savassi</li>
    </ul>

    <button type="button" appM3MediaTile data-testid="media-tile-default">Tile</button>
    <button type="button" appM3MediaTile cursor="zoom-in" data-testid="media-tile-zoom">
      Hero
    </button>
    <button type="button" appM3AccordionTrigger data-testid="accordion-trigger">FAQ</button>
  `,
})
class TestHostComponent {
  readonly dropdownActive = signal(false);
  readonly lightChipActive = signal(false);
  readonly navChipActive = signal(false);
  readonly selected = signal(0);
  readonly optionActive = signal(false);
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

  it('applies moss, ink, ghost, and icon button variants with 48px touch-target floor', () => {
    const moss = hostEl.querySelector('[data-testid="moss-btn"]')!;
    expect(moss.classList.contains('terraco-btn')).toBe(true);
    expect(moss.classList.contains('terraco-btn-moss')).toBe(true);
    expect(moss.classList.contains('bg-brand')).toBe(true);
    expect(moss.classList.contains('min-h-12')).toBe(true);

    const ink = hostEl.querySelector('[data-testid="ink-btn"]')!;
    expect(ink.classList.contains('terraco-btn')).toBe(true);
    expect(ink.classList.contains('bg-ink')).toBe(true);
    expect(ink.classList.contains('text-ink-inverse')).toBe(true);
    expect(ink.classList.contains('min-h-12')).toBe(true);

    const ghost = hostEl.querySelector('[data-testid="ghost-btn"]')!;
    expect(ghost.classList.contains('terraco-btn')).toBe(true);
    expect(ghost.classList.contains('text-ink-muted')).toBe(true);
    expect(ghost.classList.contains('min-h-12')).toBe(true);

    const icon = hostEl.querySelector('[data-testid="icon-btn"]')!;
    expect(icon.classList.contains('terraco-m3-icon-btn')).toBe(true);
    expect(icon.classList.contains('min-h-12')).toBe(true);
  });

  it('enforces min-h-12 across chips, group items, dropdown triggers, and options', () => {
    expect(hostEl.querySelector('[data-testid="light-chip"]')!.classList.contains('min-h-12')).toBe(
      true,
    );
    expect(hostEl.querySelector('[data-testid="nav-chip"]')!.classList.contains('min-h-12')).toBe(
      true,
    );
    expect(
      hostEl.querySelector('[data-testid="dropdown-btn"]')!.classList.contains('min-h-12'),
    ).toBe(true);
    expect(hostEl.querySelector('[data-testid="item-0"]')!.classList.contains('min-h-12')).toBe(
      true,
    );
    expect(
      hostEl.querySelector('[data-testid="option-item"]')!.classList.contains('min-h-12'),
    ).toBe(true);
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
    const stackSmGroup = hostEl.querySelector('[data-testid="stack-sm-group"]')!;
    const item0 = hostEl.querySelector('[data-testid="item-0"]')!;
    const item1 = hostEl.querySelector('[data-testid="item-1"]')!;

    expect(flexGroup.classList.contains('terraco-m3-group')).toBe(true);
    expect(gridGroup.classList.contains('terraco-m3-group-grid')).toBe(true);
    expect(stackSmGroup.classList.contains('terraco-m3-group-stack-sm')).toBe(true);
    expect(item0.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(item0.classList.contains('terraco-m3-group-item--active')).toBe(true);
    expect(item1.classList.contains('terraco-m3-group-item')).toBe(true);
    expect(item1.classList.contains('terraco-m3-group-item--active')).toBe(false);

    fixture.componentInstance.selected.set(1);
    await fixture.whenStable();

    expect(item0.classList.contains('terraco-m3-group-item--active')).toBe(false);
    expect(item1.classList.contains('terraco-m3-group-item--active')).toBe(true);
  });

  it('applies M3 option classes and toggles active tonal state', async () => {
    const option = hostEl.querySelector('[data-testid="option-item"]')!;
    expect(option.classList.contains('terraco-dropdown-option')).toBe(true);
    expect(option.classList.contains('cursor-pointer')).toBe(true);
    expect(option.classList.contains('bg-surface-container')).toBe(false);
    expect(option.classList.contains('font-normal')).toBe(true);

    fixture.componentInstance.optionActive.set(true);
    await fixture.whenStable();

    expect(option.classList.contains('bg-surface-container')).toBe(true);
    expect(option.classList.contains('font-medium')).toBe(true);
  });

  it('applies M3 media tile and accordion trigger tactile classes', () => {
    const tileDefault = hostEl.querySelector('[data-testid="media-tile-default"]')!;
    expect(tileDefault.classList.contains('terraco-m3-media-tile')).toBe(true);
    expect(tileDefault.classList.contains('cursor-pointer')).toBe(true);

    const tileZoom = hostEl.querySelector('[data-testid="media-tile-zoom"]')!;
    expect(tileZoom.classList.contains('terraco-m3-media-tile')).toBe(true);
    expect(tileZoom.classList.contains('cursor-zoom-in')).toBe(true);

    const accordionTrigger = hostEl.querySelector('[data-testid="accordion-trigger"]')!;
    expect(accordionTrigger.classList.contains('terraco-m3-accordion-trigger')).toBe(true);
    expect(accordionTrigger.classList.contains('cursor-pointer')).toBe(true);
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
