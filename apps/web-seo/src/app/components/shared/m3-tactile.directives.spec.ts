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
  M3TabDirective,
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
    M3TabDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" appM3Button variant="moss" data-testid="moss-btn">Moss</button>
    <button type="button" appM3Button variant="ink" data-testid="ink-btn">Ink</button>
    <button type="button" appM3Button variant="tonal" data-testid="tonal-btn">Tonal</button>
    <button type="button" appM3Button variant="tonal" tone="canvas" data-testid="canvas-tonal-btn">
      Canvas tonal
    </button>
    <button
      type="button"
      appM3Button
      variant="outline"
      tone="canvas"
      data-testid="canvas-outline-btn"
    >
      Canvas outline
    </button>
    <button type="button" appM3Button variant="outline" data-testid="outline-btn">Outline</button>
    <button
      type="button"
      appM3Button
      variant="ghost"
      [active]="ghostActive()"
      data-testid="ghost-btn"
    >
      Ghost
    </button>
    <button type="button" appM3Button variant="outline" tone="dark" data-testid="dark-outline-btn">
      Dark outline
    </button>
    <button type="button" appM3Button variant="tonal" tone="dark" data-testid="dark-tonal-btn">
      Dark tonal
    </button>
    <button type="button" appM3Button variant="ghost" tone="dark" data-testid="dark-ghost-btn">
      Dark ghost
    </button>
    <button type="button" appM3Button variant="icon" disabled data-testid="icon-btn">Icon</button>
    <button type="button" appM3Button variant="inverse" data-testid="inverse-btn">Inverse</button>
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
    <a href="#entorno" appM3Tab [active]="tabActive()" data-testid="m3-tab">Entorno</a>
  `,
})
class TestHostComponent {
  readonly dropdownActive = signal(false);
  readonly ghostActive = signal(false);
  readonly lightChipActive = signal(false);
  readonly navChipActive = signal(false);
  readonly selected = signal(0);
  readonly optionActive = signal(false);
  readonly tabActive = signal(false);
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

  it('applies moss, ghost, icon, and inverse button variants with disabled cursor guards', () => {
    const moss = hostEl.querySelector('[data-testid="moss-btn"]')!;
    expect(moss.classList.contains('terraco-btn')).toBe(true);
    expect(moss.classList.contains('terraco-btn-moss')).toBe(true);
    expect(moss.classList.contains('bg-brand')).toBe(true);
    expect(moss.classList.contains('disabled:cursor-not-allowed')).toBe(true);

    const ink = hostEl.querySelector('[data-testid="ink-btn"]')!;
    expect(ink.classList.contains('terraco-btn')).toBe(true);
    expect(ink.classList.contains('bg-ink')).toBe(true);
    expect(ink.classList.contains('text-ink-inverse')).toBe(true);
    expect(ink.classList.contains('bg-action')).toBe(false);

    const ghost = hostEl.querySelector('[data-testid="ghost-btn"]')!;
    expect(ghost.classList.contains('terraco-btn')).toBe(true);
    expect(ghost.classList.contains('text-ink-muted')).toBe(true);
    expect(ghost.classList.contains('disabled:cursor-not-allowed')).toBe(true);

    fixture.componentInstance.ghostActive.set(true);
    fixture.detectChanges();
    expect(ghost.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(ghost.classList.contains('bg-action-soft')).toBe(true);
    expect(ghost.classList.contains('text-action')).toBe(true);
    fixture.componentInstance.ghostActive.set(false);
    fixture.detectChanges();

    const icon = hostEl.querySelector('[data-testid="icon-btn"]')!;
    expect(icon.classList.contains('terraco-m3-icon-btn')).toBe(true);
    expect(icon.classList.contains('disabled:cursor-not-allowed')).toBe(true);

    const inverse = hostEl.querySelector('[data-testid="inverse-btn"]')!;
    expect(inverse.classList.contains('terraco-btn')).toBe(true);
    expect(inverse.classList.contains('terraco-m3-icon-btn')).toBe(false);
    expect(inverse.classList.contains('cursor-pointer')).toBe(true);
    expect(inverse.classList.contains('disabled:cursor-not-allowed')).toBe(true);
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
    expect(item0.classList.contains('disabled:cursor-not-allowed')).toBe(true);
    expect(item0.classList.contains('disabled:opacity-60')).toBe(true);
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
    expect(option.classList.contains('border-2')).toBe(true);
    expect(option.classList.contains('border-transparent')).toBe(true);
    expect(option.classList.contains('border-brand')).toBe(false);
    expect(option.classList.contains('data-[active=true]:border-brand')).toBe(true);
    expect(option.classList.contains('bg-surface-container')).toBe(false);
    expect(option.classList.contains('font-normal')).toBe(true);

    fixture.componentInstance.optionActive.set(true);
    await fixture.whenStable();

    expect(option.classList.contains('border-2')).toBe(true);
    expect(option.classList.contains('border-brand')).toBe(true);
    expect(option.classList.contains('border-transparent')).toBe(false);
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

  it('applies M3 underline tab classes without chip scaling', async () => {
    const tab = hostEl.querySelector('[data-testid="m3-tab"]')!;
    expect(tab.classList.contains('terraco-m3-tab')).toBe(true);
    expect(tab.classList.contains('terraco-m3-tab--active')).toBe(false);
    expect(tab.classList.contains('terraco-m3-chip')).toBe(false);
    expect(tab.classList.contains('text-ink-muted')).toBe(true);

    fixture.componentInstance.tabActive.set(true);
    await fixture.whenStable();

    expect(tab.classList.contains('terraco-m3-tab--active')).toBe(true);
    expect(tab.classList.contains('text-ink')).toBe(true);
    expect(tab.classList.contains('font-medium')).toBe(true);
  });

  it('applies dark-tone classes and M3 expressive motion for outline, tonal, and ghost buttons without altering light defaults', () => {
    const lightOutline = hostEl.querySelector('[data-testid="outline-btn"]')!;
    expect(lightOutline.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(lightOutline.classList.contains('border-border-strong/70')).toBe(true);
    expect(lightOutline.classList.contains('text-ink')).toBe(true);
    expect(lightOutline.classList.contains('border-ink-inverse/40')).toBe(false);

    const darkOutline = hostEl.querySelector('[data-testid="dark-outline-btn"]')!;
    expect(darkOutline.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(darkOutline.classList.contains('cursor-pointer')).toBe(true);
    expect(darkOutline.classList.contains('disabled:cursor-not-allowed')).toBe(true);
    expect(darkOutline.classList.contains('border')).toBe(true);
    expect(darkOutline.classList.contains('border-ink-inverse/40')).toBe(true);
    expect(darkOutline.classList.contains('bg-transparent')).toBe(true);
    expect(darkOutline.classList.contains('text-ink-inverse/90')).toBe(true);
    expect(darkOutline.classList.contains('hover:border-ink-inverse/65')).toBe(true);
    expect(darkOutline.classList.contains('hover:bg-ink-inverse/10')).toBe(true);
    expect(darkOutline.classList.contains('hover:text-ink-inverse')).toBe(true);

    const darkTonal = hostEl.querySelector('[data-testid="dark-tonal-btn"]')!;
    expect(darkTonal.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(darkTonal.classList.contains('cursor-pointer')).toBe(true);
    expect(darkTonal.classList.contains('disabled:cursor-not-allowed')).toBe(true);
    expect(darkTonal.classList.contains('border')).toBe(true);
    expect(darkTonal.classList.contains('border-ink-inverse/35')).toBe(true);
    expect(darkTonal.classList.contains('bg-white/[0.10]')).toBe(true);
    expect(darkTonal.classList.contains('text-ink-inverse')).toBe(true);
    expect(darkTonal.classList.contains('hover:bg-white/[0.16]')).toBe(true);

    const darkGhost = hostEl.querySelector('[data-testid="dark-ghost-btn"]')!;
    expect(darkGhost.classList.contains('terraco-btn')).toBe(true);
    expect(darkGhost.classList.contains('terraco-m3-tonal-btn')).toBe(false);
    expect(darkGhost.classList.contains('cursor-pointer')).toBe(true);
    expect(darkGhost.classList.contains('disabled:cursor-not-allowed')).toBe(true);
    expect(darkGhost.classList.contains('text-ink-inverse/85')).toBe(true);
    expect(darkGhost.classList.contains('hover:bg-ink-inverse/10')).toBe(true);
    expect(darkGhost.classList.contains('hover:text-ink-inverse')).toBe(true);
  });

  it('applies canvas-tone paper fill classes for tonal buttons without altering light defaults', () => {
    const lightTonal = hostEl.querySelector('[data-testid="tonal-btn"]')!;
    expect(lightTonal.classList.contains('bg-surface-container')).toBe(true);
    expect(lightTonal.classList.contains('hover:bg-surface-container-high')).toBe(true);
    expect(lightTonal.classList.contains('bg-surface-container-low')).toBe(false);

    const canvasTonal = hostEl.querySelector('[data-testid="canvas-tonal-btn"]')!;
    expect(canvasTonal.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(canvasTonal.classList.contains('cursor-pointer')).toBe(true);
    expect(canvasTonal.classList.contains('disabled:cursor-not-allowed')).toBe(true);
    expect(canvasTonal.classList.contains('border')).toBe(true);
    expect(canvasTonal.classList.contains('border-border-control')).toBe(true);
    expect(canvasTonal.classList.contains('bg-surface-container-low')).toBe(true);
    expect(canvasTonal.classList.contains('bg-surface-container')).toBe(false);
    expect(canvasTonal.classList.contains('text-ink')).toBe(true);
    expect(canvasTonal.classList.contains('font-medium')).toBe(true);
    expect(canvasTonal.classList.contains('hover:border-ink-muted')).toBe(true);
    expect(canvasTonal.classList.contains('hover:bg-surface-container-lowest')).toBe(true);

    const canvasOutline = hostEl.querySelector('[data-testid="canvas-outline-btn"]')!;
    expect(canvasOutline.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(canvasOutline.classList.contains('border-border-strong/70')).toBe(true);
    expect(canvasOutline.classList.contains('bg-surface/80')).toBe(true);
  });
});
