import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchPillarsSurroundComponent } from './launch-pillars-surround.component';

describe('LaunchPillarsSurroundComponent', () => {
  it('uses lat,lng in googleMapsHref and renders surround map container when launch has valid geo', () => {
    TestBed.configureTestingModule({
      imports: [LaunchPillarsSurroundComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchPillarsSurroundComponent);
    const prime = LANCAMENTOS[0]!;
    fixture.componentRef.setInput('item', prime);
    fixture.detectChanges();

    expect(fixture.componentInstance.hasValidGeo()).toBe(true);
    expect(fixture.componentInstance.googleMapsHref()).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${prime.geo!.lat},${prime.geo!.lng}`)}`,
    );

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="launch-surround-map"]')).toBeTruthy();
  });

  it('hides surround map container and falls back to address query when launch lacks geo', () => {
    TestBed.configureTestingModule({
      imports: [LaunchPillarsSurroundComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchPillarsSurroundComponent);
    const withoutGeo = { ...LANCAMENTOS[0]!, geo: undefined };
    fixture.componentRef.setInput('item', withoutGeo);
    fixture.detectChanges();

    expect(fixture.componentInstance.hasValidGeo()).toBe(false);
    expect(fixture.componentInstance.googleMapsHref()).toContain(
      encodeURIComponent(withoutGeo.endereco),
    );

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="launch-surround-map"]')).toBeNull();
  });

  it('renders #pilares as M3 underline tabs, #entorno switcher as connected M3 group, and single-border grid rows', () => {
    TestBed.configureTestingModule({
      imports: [LaunchPillarsSurroundComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchPillarsSurroundComponent);
    const prime = LANCAMENTOS[0]!;
    fixture.componentRef.setInput('item', prime);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    const pilaresTabList = el.querySelector('#pilares [ngTabList], #pilares [role="tablist"]');
    expect(pilaresTabList?.classList.contains('terraco-scroll-strip')).toBe(true);
    const pilaresTabs = Array.from(el.querySelectorAll('#pilares [role="tab"]'));
    expect(pilaresTabs.length).toBeGreaterThan(0);
    for (const tab of pilaresTabs) {
      expect(tab.classList.contains('terraco-m3-tab')).toBe(true);
      expect(tab.classList.contains('terraco-m3-chip')).toBe(false);
    }

    const entornoGroup = el.querySelector('#entorno [role="tablist"]');
    expect(entornoGroup?.classList.contains('terraco-m3-group')).toBe(true);
    const entornoButtons = Array.from(el.querySelectorAll('#entorno [role="tab"]'));
    expect(entornoButtons).toHaveLength(2);
    for (const button of entornoButtons) {
      expect(button.classList.contains('terraco-m3-group-item')).toBe(true);
      expect(button.classList.contains('terraco-m3-chip')).toBe(false);
    }

    const entornoLists = Array.from(el.querySelectorAll('#entorno ul'));
    expect(entornoLists.length).toBeGreaterThan(0);
    for (const list of entornoLists) {
      expect(list.classList.contains('border-t')).toBe(true);
      expect(list.classList.contains('divide-y')).toBe(false);
      expect(list.classList.contains('border-y')).toBe(false);
      const items = Array.from(list.querySelectorAll('li'));
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.classList.contains('border-b')).toBe(true);
      }
    }
  });

  it('filters visible POI pins and nearby rows by category chip and supports bidirectional selection', () => {
    TestBed.configureTestingModule({
      imports: [LaunchPillarsSurroundComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchPillarsSurroundComponent);
    const prime = LANCAMENTOS[0]!;
    fixture.componentRef.setInput('item', prime);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="entorno-category-chips"]')).toBeTruthy();
    const initialCount = comp.visibleMapPois().length;
    expect(initialCount).toBeGreaterThan(1);

    const saudeChip = el.querySelector<HTMLButtonElement>(
      '[data-testid="entorno-category-chip-saude"]',
    )!;
    expect(saudeChip).toBeTruthy();
    saudeChip.click();
    fixture.detectChanges();

    expect(comp.activeCategory()).toBe('saude');
    expect(comp.visibleMapPois().every((poi) => poi.categoria === 'saude')).toBe(true);
    expect(comp.visibleEntornoItems().every((item) => item.categoria === 'saude')).toBe(true);

    // Click place row -> selects POI
    const firstPoiId = comp.visibleMapPois()[0]!.id;
    const placeBtn = el.querySelector<HTMLButtonElement>(
      `[data-testid="entorno-place-${firstPoiId}"]`,
    )!;
    expect(placeBtn).toBeTruthy();
    placeBtn.click();
    fixture.detectChanges();

    expect(comp.effectiveSelectedPoiId()).toBe(firstPoiId);
    expect(placeBtn.getAttribute('aria-pressed')).toBe('true');

    // Pin selection from map updates highlighted row
    comp.onMapPoiSelected(null);
    fixture.detectChanges();
    expect(comp.effectiveSelectedPoiId()).toBeNull();
    expect(placeBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('hides category chips and renders plain non-interactive rows when entorno items lack geo', () => {
    TestBed.configureTestingModule({
      imports: [LaunchPillarsSurroundComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchPillarsSurroundComponent);
    const prime = LANCAMENTOS[0]!;
    const withoutPoiGeo = {
      ...prime,
      entorno: [
        { local: 'Padaria Local', tempo: '4 min' },
        { local: 'Escola Bairro', tempo: '7 min' },
      ],
    };
    fixture.componentRef.setInput('item', withoutPoiGeo);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="launch-surround-map"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="entorno-category-chips"]')).toBeNull();
    expect(fixture.componentInstance.visibleMapPois()).toEqual([]);
    expect(el.querySelectorAll('#entorno ul button')).toHaveLength(0);
    expect(el.querySelector('#entorno ul')?.textContent).toContain('Padaria Local');
  });
});
