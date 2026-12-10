import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  PLATFORM_ID,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type * as Leaflet from 'leaflet';
import {
  type GeoCoordinates,
  type LancamentoSummary,
  formatCurrencyBRL,
  isValidGeoCoordinates,
} from '../../core';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  DEFAULT_BH_CENTER,
  type MappableLancamento,
  OPENSTREETMAP_TILE_URL,
  buildPinAriaLabel,
  filterMappableLaunches,
  formatCompactPricePin,
} from './launch-map.helpers';

export type LaunchMapMode = 'catalog' | 'single' | 'neighborhood';

interface MarkerEntry {
  readonly slug: string;
  readonly marker: Leaflet.Marker;
  readonly button: HTMLButtonElement;
}

@Component({
  selector: 'app-launch-map',
  imports: [RouterLink, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block',
  },
  styleUrl: './launch-map.component.css',
  templateUrl: './launch-map.component.html',
})
export class LaunchMapComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly launches = input<readonly LancamentoSummary[]>([]);
  readonly mode = input<LaunchMapMode>('catalog');
  readonly center = input<GeoCoordinates | null>(null);
  readonly zoom = input<number>(13);
  readonly selectedSlug = input<string | null>(null);
  readonly hoveredSlug = input<string | null>(null);
  readonly mapHeightClass = input<string>('h-[460px] lg:h-[600px]');
  readonly ariaLabel = input<string>('Mapa interativo de lançamentos em Belo Horizonte');

  readonly pinSelected = output<string | null>();
  readonly pinHovered = output<string | null>();

  private readonly mapCanvasRef = viewChild<ElementRef<HTMLDivElement>>('mapCanvas');

  private readonly internalSelectedSlug = signal<string | null>(null);
  private readonly leafletReady = signal<boolean>(false);

  private leafletModule: typeof Leaflet | null = null;
  private mapInstance: Leaflet.Map | null = null;
  private markerEntries: MarkerEntry[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  readonly mappableLaunches = computed<readonly MappableLancamento[]>(() =>
    filterMappableLaunches(this.launches()),
  );

  readonly showPreviewCard = computed<boolean>(() => this.mode() !== 'single');

  readonly effectiveSelectedSlug = computed<string | null>(() => {
    const external = this.selectedSlug();
    const candidate = external !== null ? external : this.internalSelectedSlug();
    if (!candidate) {
      return null;
    }
    return this.mappableLaunches().some((item) => item.slug === candidate) ? candidate : null;
  });

  readonly activePreviewLaunch = computed<MappableLancamento | null>(() => {
    const slug = this.effectiveSelectedSlug();
    if (!slug) {
      return null;
    }
    return this.mappableLaunches().find((item) => item.slug === slug) ?? null;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
      this.clearMarkers();
      this.mapInstance?.remove();
      this.mapInstance = null;
    });

    if (this.isBrowser) {
      afterNextRender(() => {
        void this.initMap();
      });
    }

    // Re-render pins and fit bounds whenever launches, center, zoom, or map readiness changes
    effect(() => {
      if (!this.leafletReady()) {
        return;
      }
      const items = this.mappableLaunches();
      const customCenter = this.center();
      const targetZoom = this.zoom();
      const mapMode = this.mode();
      this.renderMarkers(items, mapMode);
      this.updateViewport(items, customCenter, targetZoom, mapMode);
      this.syncMarkerStates(this.effectiveSelectedSlug(), this.hoveredSlug(), mapMode);
    });

    // Update marker active/hover styling in place without destroying DOM nodes
    effect(() => {
      if (!this.leafletReady()) {
        return;
      }
      this.syncMarkerStates(this.effectiveSelectedSlug(), this.hoveredSlug(), this.mode());
    });
  }

  zoomIn(): void {
    this.mapInstance?.zoomIn();
  }

  zoomOut(): void {
    this.mapInstance?.zoomOut();
  }

  clearSelection(): void {
    this.internalSelectedSlug.set(null);
    this.pinSelected.emit(null);
  }

  formatPrice(value: number): string {
    return formatCurrencyBRL(value);
  }

  private async initMap(): Promise<void> {
    if (!this.isBrowser || this.destroyed || this.mapInstance) {
      return;
    }

    const container = this.mapCanvasRef()?.nativeElement;
    if (!container) {
      return;
    }

    const imported = (await import('leaflet')) as typeof Leaflet & { default?: typeof Leaflet };
    const L: typeof Leaflet = imported.default ?? imported;
    if (this.destroyed) {
      return;
    }

    this.leafletModule = L;

    const initialCenter = this.resolveInitialCenter();
    const map = L.map(container, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: this.zoom(),
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: this.mode() === 'catalog',
    });

    L.tileLayer(OPENSTREETMAP_TILE_URL, {
      maxZoom: 19,
    }).addTo(map);

    if (this.mode() !== 'single') {
      map.on('click', () => {
        this.clearSelection();
      });
    }

    this.mapInstance = map;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.mapInstance?.invalidateSize({ animate: false });
      });
      this.resizeObserver.observe(container);
    }

    this.leafletReady.set(true);
    requestAnimationFrame(() => {
      this.mapInstance?.invalidateSize({ animate: false });
    });
  }

  private resolveInitialCenter(): GeoCoordinates {
    const customCenter = this.center();
    if (isValidGeoCoordinates(customCenter)) {
      return customCenter;
    }
    const first = this.mappableLaunches()[0];
    return first ? first.geo : DEFAULT_BH_CENTER;
  }

  private renderMarkers(items: readonly MappableLancamento[], mode: LaunchMapMode): void {
    const L = this.leafletModule;
    const map = this.mapInstance;
    if (!L || !map) {
      return;
    }

    this.clearMarkers();

    for (const launch of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'terraco-map-pin';
      button.dataset['slug'] = launch.slug;
      button.setAttribute('data-testid', `map-pin-${launch.slug}`);
      button.setAttribute('aria-label', buildPinAriaLabel(launch));
      button.textContent =
        mode === 'single' ? launch.nome : formatCompactPricePin(launch.precoAPartirDe);

      if (mode !== 'single') {
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          this.internalSelectedSlug.set(launch.slug);
          this.pinSelected.emit(launch.slug);
        });
        button.addEventListener('mouseenter', () => {
          this.pinHovered.emit(launch.slug);
        });
        button.addEventListener('mouseleave', () => {
          this.pinHovered.emit(null);
        });
        button.addEventListener('focus', () => {
          this.pinHovered.emit(launch.slug);
        });
        button.addEventListener('blur', () => {
          this.pinHovered.emit(null);
        });
      }

      const icon = L.divIcon({
        html: button,
        className: 'terraco-map-pin-icon',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([launch.geo.lat, launch.geo.lng], {
        icon,
        keyboard: false,
      }).addTo(map);

      this.markerEntries.push({ slug: launch.slug, marker, button });
    }
  }

  private syncMarkerStates(
    selected: string | null,
    hovered: string | null,
    mode: LaunchMapMode,
  ): void {
    for (const entry of this.markerEntries) {
      const isSelected = mode === 'single' || entry.slug === selected;
      const isHovered = entry.slug === hovered && !isSelected;

      entry.button.classList.toggle('terraco-map-pin--active', isSelected);
      entry.button.classList.toggle('terraco-map-pin--hovered', isHovered);

      if (mode !== 'single') {
        entry.button.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      }

      entry.marker.setZIndexOffset(isSelected ? 1000 : isHovered ? 500 : 0);
    }
  }

  private updateViewport(
    items: readonly MappableLancamento[],
    customCenter: GeoCoordinates | null,
    targetZoom: number,
    mode: LaunchMapMode,
  ): void {
    const L = this.leafletModule;
    const map = this.mapInstance;
    if (!L || !map) {
      return;
    }

    if (mode === 'single') {
      const point = isValidGeoCoordinates(customCenter)
        ? customCenter
        : (items[0]?.geo ?? DEFAULT_BH_CENTER);
      map.setView([point.lat, point.lng], targetZoom, { animate: false });
      return;
    }

    const points: [number, number][] = items.map((item) => [item.geo.lat, item.geo.lng]);
    if (mode === 'neighborhood' && isValidGeoCoordinates(customCenter)) {
      points.push([customCenter.lat, customCenter.lng]);
    }

    if (points.length === 0) {
      const fallback = isValidGeoCoordinates(customCenter) ? customCenter : DEFAULT_BH_CENTER;
      map.setView([fallback.lat, fallback.lng], targetZoom, { animate: false });
      return;
    }

    if (points.length === 1) {
      const [lat, lng] = points[0]!;
      map.setView([lat, lng], Math.max(targetZoom, 14), { animate: false });
      return;
    }

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, {
      paddingTopLeft: [48, 48],
      paddingBottomRight: [48, 128],
      maxZoom: 15,
      animate: false,
    });
  }

  private clearMarkers(): void {
    for (const entry of this.markerEntries) {
      entry.marker.remove();
    }
    this.markerEntries = [];
  }
}
