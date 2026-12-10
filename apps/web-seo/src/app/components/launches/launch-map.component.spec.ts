import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { toLancamentoSummary } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchMapComponent } from './launch-map.component';

async function waitForMapReady(
  fixture: { detectChanges: () => void; nativeElement: unknown },
  pinTestId: string,
): Promise<HTMLElement> {
  let pin: HTMLElement | null = null;
  await vi.waitFor(() => {
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    pin = el.querySelector<HTMLElement>(`[data-testid="${pinTestId}"]`);
    expect(pin).toBeTruthy();
  });
  return pin!;
}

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

  it('renders non-interactive span landmark badge with zero dead buttons in single mode', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const prime = toLancamentoSummary(LANCAMENTOS[0]!);
    const selectedEvents: (string | null)[] = [];
    fixture.componentInstance.pinSelected.subscribe((slug) => selectedEvents.push(slug));

    fixture.componentRef.setInput('mode', 'single');
    fixture.componentRef.setInput('launches', [prime]);
    fixture.detectChanges();

    const pin = await waitForMapReady(fixture, `map-pin-${prime.slug}`);
    const el = fixture.nativeElement as HTMLElement;
    expect(pin.tagName).toBe('SPAN');
    expect(pin.getAttribute('tabindex')).toBeNull();
    expect(pin.getAttribute('aria-pressed')).toBeNull();
    expect(pin.classList.contains('terraco-map-pin--static')).toBe(true);
    expect(pin.textContent).toBe(prime.nome);
    expect(el.querySelectorAll('[data-testid="launch-map-canvas"] button').length).toBe(0);

    pin.click();
    expect(selectedEvents).toEqual([]);
  });

  it('tracks zoomend bounds and disables zoom buttons at min and max zoom limits', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    fixture.componentRef.setInput('mode', 'catalog');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    await waitForMapReady(fixture, `map-pin-${summaries[0]!.slug}`);

    const el = fixture.nativeElement as HTMLElement;
    const zoomInBtn = el.querySelector<HTMLButtonElement>('[data-testid="map-zoom-in"]')!;
    const zoomOutBtn = el.querySelector<HTMLButtonElement>('[data-testid="map-zoom-out"]')!;

    expect(zoomInBtn.disabled).toBe(false);
    expect(zoomOutBtn.disabled).toBe(false);

    const mapInstance = (
      fixture.componentInstance as unknown as {
        mapInstance: {
          setZoom: (zoom: number, opts?: { animate?: boolean }) => void;
          getMaxZoom: () => number;
          getMinZoom: () => number;
        };
      }
    ).mapInstance;

    mapInstance.setZoom(mapInstance.getMaxZoom(), { animate: false });
    fixture.detectChanges();

    expect(fixture.componentInstance.canZoomIn()).toBe(false);
    expect(fixture.componentInstance.canZoomOut()).toBe(true);
    expect(zoomInBtn.disabled).toBe(true);
    expect(zoomOutBtn.disabled).toBe(false);

    mapInstance.setZoom(mapInstance.getMinZoom(), { animate: false });
    fixture.detectChanges();

    expect(fixture.componentInstance.canZoomIn()).toBe(true);
    expect(fixture.componentInstance.canZoomOut()).toBe(false);
    expect(zoomInBtn.disabled).toBe(false);
    expect(zoomOutBtn.disabled).toBe(true);
  });

  it('dismisses floating preview card on Escape key and emits null selection', () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    const emitted: (string | null)[] = [];
    fixture.componentInstance.pinSelected.subscribe((slug) => emitted.push(slug));

    fixture.componentRef.setInput('mode', 'neighborhood');
    fixture.componentRef.setInput('launches', summaries);
    fixture.componentRef.setInput('selectedSlug', summaries[0]!.slug);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="map-preview-card"]')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(emitted).toEqual([null]);
  });

  it('pans map with vertical offset when a pin is selected in catalog mode', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    fixture.componentRef.setInput('mode', 'catalog');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    const pin = await waitForMapReady(fixture, `map-pin-${summaries[0]!.slug}`);
    const mapInstance = (
      fixture.componentInstance as unknown as {
        mapInstance: { panTo: (center: { lat: number; lng: number }, opts?: unknown) => void };
      }
    ).mapInstance;
    const panSpy = vi.spyOn(mapInstance, 'panTo');

    expect(pin.tagName).toBe('BUTTON');
    pin.click();
    fixture.detectChanges();

    expect(panSpy).toHaveBeenCalled();
    const pannedCenter = panSpy.mock.calls.at(-1)?.[0] as { lat: number; lng: number };
    // Shifting center south (lower latitude in BH) moves the active pin upward above the preview card
    expect(pannedCenter.lat).toBeLessThan(summaries[0]!.geo!.lat);
  });
});
