import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { toLancamentoSummary } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchMapComponent, LEAFLET_LOADER, type LeafletLoader } from './launch-map.component';
import { INITIAL_TILE_ERROR_THRESHOLD, buildGoogleMapsUrl } from './launch-map.helpers';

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

  it('shows accessible loading skeleton until Leaflet initializes and then transitions to ready', async () => {
    let resolveLoader!: (mod: Awaited<ReturnType<LeafletLoader>>) => void;
    const deferredLoader: LeafletLoader = () =>
      new Promise((resolve) => {
        resolveLoader = resolve;
      });

    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: LEAFLET_LOADER, useValue: deferredLoader },
      ],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    fixture.componentRef.setInput('mode', 'neighborhood');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.mapState()).toBe('loading');
    const skeleton = el.querySelector<HTMLElement>('[data-testid="map-loading-overlay"]');
    expect(skeleton).toBeTruthy();
    expect(skeleton?.classList.contains('terraco-skeleton')).toBe(true);
    expect(skeleton?.getAttribute('role')).toBe('status');
    expect(skeleton?.getAttribute('aria-busy')).toBe('true');

    const realLeaflet = await import('leaflet');
    resolveLoader(realLeaflet);

    await waitForMapReady(fixture, `map-pin-${summaries[0]!.slug}`);
    expect(fixture.componentInstance.mapState()).toBe('ready');
    expect(el.querySelector('[data-testid="map-loading-overlay"]')).toBeNull();
  });

  it('transitions to error fallback on Leaflet chunk failure and recovers when clicking retry', async () => {
    let attempts = 0;
    const flakyLoader: LeafletLoader = async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('ChunkLoadError');
      }
      return import('leaflet');
    };

    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: LEAFLET_LOADER, useValue: flakyLoader },
      ],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const prime = toLancamentoSummary(LANCAMENTOS[0]!);
    fixture.componentRef.setInput('mode', 'single');
    fixture.componentRef.setInput('launches', [prime]);
    fixture.componentRef.setInput('center', prime.geo!);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.componentInstance.mapState()).toBe('error');
    });

    const fallback = el.querySelector('[data-testid="map-error-fallback"]');
    expect(fallback).toBeTruthy();
    expect(fallback?.textContent).toContain('Tentar novamente');
    expect(fallback?.textContent).toContain('Abrir no Google Maps');

    const mapsLink = el.querySelector<HTMLAnchorElement>('[data-testid="map-google-maps-link"]');
    expect(mapsLink?.getAttribute('href')).toBe(buildGoogleMapsUrl(prime.geo!));
    expect(mapsLink?.getAttribute('target')).toBe('_blank');

    const retryBtn = el.querySelector<HTMLButtonElement>('[data-testid="map-retry-button"]')!;
    retryBtn.click();
    fixture.detectChanges();

    await waitForMapReady(fixture, `map-pin-${prime.slug}`);
    expect(attempts).toBe(2);
    expect(fixture.componentInstance.mapState()).toBe('ready');
    expect(el.querySelector('[data-testid="map-error-fallback"]')).toBeNull();
  });

  it('shows fallback on repeated initial tileerror events and recovers after redraw + tileload', async () => {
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

    const tileLayer = (
      fixture.componentInstance as unknown as {
        tileLayer: {
          fire: (event: string) => void;
          redraw: () => void;
        };
      }
    ).tileLayer;

    const redrawSpy = vi.spyOn(tileLayer, 'redraw');

    for (let i = 0; i < INITIAL_TILE_ERROR_THRESHOLD; i += 1) {
      tileLayer.fire('tileerror');
    }
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.mapState()).toBe('error');
    expect(el.querySelector('[data-testid="map-error-fallback"]')).toBeTruthy();

    const retryBtn = el.querySelector<HTMLButtonElement>('[data-testid="map-retry-button"]')!;
    retryBtn.click();
    fixture.detectChanges();

    expect(redrawSpy).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.mapState()).toBe('loading');

    tileLayer.fire('tileload');
    fixture.detectChanges();

    expect(fixture.componentInstance.mapState()).toBe('ready');
    expect(el.querySelector('[data-testid="map-error-fallback"]')).toBeNull();

    // Subsequent tile errors after a successful tileload do not hide the map
    for (let i = 0; i < INITIAL_TILE_ERROR_THRESHOLD + 1; i += 1) {
      tileLayer.fire('tileerror');
    }
    fixture.detectChanges();
    expect(fixture.componentInstance.mapState()).toBe('ready');
  });

  it('disables default scrollWheelZoom, hints on plain wheel, and zooms only with Ctrl or Meta', async () => {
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

    const mapInstance = (
      fixture.componentInstance as unknown as {
        mapInstance: {
          options: { scrollWheelZoom?: boolean };
          zoomIn: () => void;
          zoomOut: () => void;
        };
      }
    ).mapInstance;
    expect(mapInstance.options.scrollWheelZoom).toBe(false);

    const zoomInSpy = vi.spyOn(mapInstance, 'zoomIn');
    const zoomOutSpy = vi.spyOn(mapInstance, 'zoomOut');

    const el = fixture.nativeElement as HTMLElement;
    const canvas = el.querySelector<HTMLElement>('[data-testid="launch-map-canvas"]')!;

    const plainWheel = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
    canvas.dispatchEvent(plainWheel);
    fixture.detectChanges();

    expect(plainWheel.defaultPrevented).toBe(false);
    expect(zoomInSpy).not.toHaveBeenCalled();
    expect(zoomOutSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="map-interaction-hint"]')?.textContent).toContain(
      'Ctrl + scroll',
    );

    const ctrlWheelUp = new WheelEvent('wheel', {
      deltaY: -100,
      ctrlKey: true,
      cancelable: true,
    });
    canvas.dispatchEvent(ctrlWheelUp);
    fixture.detectChanges();

    expect(ctrlWheelUp.defaultPrevented).toBe(true);
    expect(zoomInSpy).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[data-testid="map-interaction-hint"]')).toBeNull();
  });

  it('disables single-finger dragging on coarse touch pointers in neighborhood mode and guards catalog swipes with two-finger hint', async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      value: vi.fn((query: string) => ({
        matches: query === '(pointer: coarse)',
      })),
      configurable: true,
    });

    try {
      // 1) Neighborhood mode on coarse pointer: dragging disabled from init
      TestBed.configureTestingModule({
        imports: [LaunchMapComponent],
        providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
      });

      const neighborhoodFixture = TestBed.createComponent(LaunchMapComponent);
      const summaries = LANCAMENTOS.map(toLancamentoSummary);
      neighborhoodFixture.componentRef.setInput('mode', 'neighborhood');
      neighborhoodFixture.componentRef.setInput('launches', summaries);
      neighborhoodFixture.detectChanges();

      await waitForMapReady(neighborhoodFixture, `map-pin-${summaries[0]!.slug}`);

      const neighborhoodMap = (
        neighborhoodFixture.componentInstance as unknown as {
          mapInstance: { dragging: { enabled: () => boolean } };
        }
      ).mapInstance;
      expect(neighborhoodMap.dragging.enabled()).toBe(false);
      expect(neighborhoodFixture.componentInstance.touchScrollGuarded()).toBe(true);

      TestBed.resetTestingModule();

      // 2) Catalog mode on coarse pointer: single-finger vertical swipe shows two-finger hint; two fingers enable dragging
      TestBed.configureTestingModule({
        imports: [LaunchMapComponent],
        providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
      });

      const catalogFixture = TestBed.createComponent(LaunchMapComponent);
      catalogFixture.componentRef.setInput('mode', 'catalog');
      catalogFixture.componentRef.setInput('launches', summaries);
      catalogFixture.detectChanges();

      const pin = await waitForMapReady(catalogFixture, `map-pin-${summaries[0]!.slug}`);
      const catalogMap = (
        catalogFixture.componentInstance as unknown as {
          mapInstance: { dragging: { enabled: () => boolean } };
        }
      ).mapInstance;
      expect(catalogMap.dragging.enabled()).toBe(false);

      const el = catalogFixture.nativeElement as HTMLElement;
      const canvas = el.querySelector<HTMLElement>('[data-testid="launch-map-canvas"]')!;

      const startEvent = new Event('touchstart', { bubbles: true });
      Object.defineProperty(startEvent, 'touches', {
        value: [{ clientX: 120, clientY: 200 }],
      });
      canvas.dispatchEvent(startEvent);

      const moveEvent = new Event('touchmove', { bubbles: true });
      Object.defineProperty(moveEvent, 'touches', {
        value: [{ clientX: 122, clientY: 250 }],
      });
      canvas.dispatchEvent(moveEvent);
      catalogFixture.detectChanges();

      expect(el.querySelector('[data-testid="map-interaction-hint"]')?.textContent).toContain(
        'dois dedos',
      );
      expect(catalogMap.dragging.enabled()).toBe(false);

      // Two-finger touch enables dragging and dismisses the hint
      const twoFingerStart = new Event('touchstart', { bubbles: true });
      Object.defineProperty(twoFingerStart, 'touches', {
        value: [
          { clientX: 100, clientY: 200 },
          { clientX: 180, clientY: 200 },
        ],
      });
      canvas.dispatchEvent(twoFingerStart);
      catalogFixture.detectChanges();

      expect(catalogMap.dragging.enabled()).toBe(true);
      expect(el.querySelector('[data-testid="map-interaction-hint"]')).toBeNull();

      // Releasing fingers disables single-finger dragging again
      const endEvent = new Event('touchend', { bubbles: true });
      Object.defineProperty(endEvent, 'touches', { value: [] });
      canvas.dispatchEvent(endEvent);
      expect(catalogMap.dragging.enabled()).toBe(false);

      // Pin clicks and zoom buttons remain active
      pin.click();
      catalogFixture.detectChanges();
      expect(el.querySelector('[data-testid="map-preview-card"]')).toBeTruthy();
      expect(el.querySelector<HTMLButtonElement>('[data-testid="map-zoom-in"]')?.disabled).toBe(
        false,
      );
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        value: originalMatchMedia,
        configurable: true,
      });
    }
  });

  it('preserves pin DOM button nodes and keyboard focus across hover and selection updates', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    const first = summaries[0]!;
    fixture.componentRef.setInput('mode', 'catalog');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    const pinBefore = (await waitForMapReady(
      fixture,
      `map-pin-${first.slug}`,
    )) as HTMLButtonElement;
    const el = fixture.nativeElement as HTMLElement;

    const visibleLabel = pinBefore.textContent?.trim() ?? '';
    expect(pinBefore.getAttribute('aria-label')?.startsWith(visibleLabel)).toBe(true);

    pinBefore.focus();
    expect(document.activeElement).toBe(pinBefore);

    fixture.componentRef.setInput('hoveredSlug', first.slug);
    fixture.detectChanges();
    expect(el.querySelector(`[data-testid="map-pin-${first.slug}"]`)).toBe(pinBefore);
    expect(document.activeElement).toBe(pinBefore);

    pinBefore.click();
    fixture.componentRef.setInput('selectedSlug', first.slug);
    fixture.detectChanges();
    expect(el.querySelector(`[data-testid="map-pin-${first.slug}"]`)).toBe(pinBefore);
    expect(document.activeElement).toBe(pinBefore);
  });

  it('renders 4-way directional pan buttons and calls mapInstance.panBy with directional offsets', async () => {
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
    const mapInstance = (
      fixture.componentInstance as unknown as {
        mapInstance: { panBy: (offset: [number, number]) => void };
      }
    ).mapInstance;
    const panBySpy = vi.spyOn(mapInstance, 'panBy');

    const panGroup = el.querySelector('[data-testid="map-pan-controls"]');
    expect(panGroup?.getAttribute('role')).toBe('group');

    el.querySelector<HTMLButtonElement>('[data-testid="map-pan-up"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="map-pan-left"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="map-pan-right"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="map-pan-down"]')?.click();

    expect(panBySpy).toHaveBeenNthCalledWith(1, [0, -120]);
    expect(panBySpy).toHaveBeenNthCalledWith(2, [-120, 0]);
    expect(panBySpy).toHaveBeenNthCalledWith(3, [120, 0]);
    expect(panBySpy).toHaveBeenNthCalledWith(4, [0, 120]);
  });

  it('announces selected launch and dismissal in polite role="status" live region', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    const first = summaries[0]!;
    fixture.componentRef.setInput('mode', 'catalog');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    const pin = await waitForMapReady(fixture, `map-pin-${first.slug}`);
    const el = fixture.nativeElement as HTMLElement;
    const liveRegion = el.querySelector<HTMLElement>('[data-testid="map-status-live-region"]')!;

    expect(liveRegion.getAttribute('role')).toBe('status');
    expect(liveRegion.getAttribute('aria-live')).toBe('polite');
    expect(liveRegion.getAttribute('aria-atomic')).toBe('true');
    expect(liveRegion.textContent?.trim()).toBe('');

    pin.click();
    fixture.detectChanges();
    expect(liveRegion.textContent).toContain(first.nome);
    expect(liveRegion.textContent).toContain('aberta');

    el.querySelector<HTMLButtonElement>('[data-testid="map-preview-close"]')?.click();
    fixture.detectChanges();
    expect(liveRegion.textContent).toContain(first.nome);
    expect(liveRegion.textContent).toContain('fechada');
  });

  it('dismisses preview on Escape inside map container and restores focus to active pin button', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchMapComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchMapComponent);
    const summaries = LANCAMENTOS.map(toLancamentoSummary);
    const first = summaries[0]!;
    fixture.componentRef.setInput('mode', 'catalog');
    fixture.componentRef.setInput('launches', summaries);
    fixture.detectChanges();

    const pin = (await waitForMapReady(fixture, `map-pin-${first.slug}`)) as HTMLButtonElement;
    const el = fixture.nativeElement as HTMLElement;
    const container = el.querySelector<HTMLElement>('[data-testid="launch-map-container"]')!;

    pin.click();
    fixture.detectChanges();

    const closeBtn = el.querySelector<HTMLButtonElement>('[data-testid="map-preview-close"]')!;
    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);

    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="map-preview-card"]')).toBeNull();
    expect(document.activeElement).toBe(pin);

    // Guard against detached buttons when filters change concurrently
    pin.click();
    fixture.detectChanges();
    pin.remove();
    expect(() =>
      container.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    ).not.toThrow();
  });
});
