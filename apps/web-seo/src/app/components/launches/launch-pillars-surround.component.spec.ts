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
});
