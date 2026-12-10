import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { toLancamentoSummary } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchMapComponent } from './launch-map.component';

describe('LaunchMapComponent', () => {
  it('renders SSR-safe map container and attribution without initializing Leaflet on server platform', () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    fixture.componentRef.setInput('launches', summaries);
    fixture.componentRef.setInput('selectedSlug', summaries[0]!.slug);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="launch-map-container"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="map-attribution"]')?.textContent).toContain(
      'OpenStreetMap',
    );

    const preview = el.querySelector('[data-testid="map-preview-card"]');
    expect(preview).toBeTruthy();
    expect(preview?.textContent).toContain('Prime View');

    const link = el.querySelector<HTMLAnchorElement>('[data-testid="map-preview-link"]');
    expect(link?.getAttribute('href')).toBe('/lancamentos/prime-view');
  });

  it('hides floating preview card in single-pin mode', () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const prime = toLancamentoSummary(LANCAMENTOS[0]!);
    fixture.componentRef.setInput('mode', 'single');
    fixture.componentRef.setInput('launches', [prime]);
    fixture.componentRef.setInput('selectedSlug', prime.slug);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="map-preview-card"]')).toBeNull();
  });
});
