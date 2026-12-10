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
  untracked,
  viewChild,
} from '@angular/core';
import type * as Leaflet from 'leaflet';
import {
  type GeoCoordinates,
  type LancamentoSummary,
  formatCurrencyBRL,
  isValidGeoCoordinates,
} from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import {
  DEFAULT_BH_CENTER,
  type MappableLancamento,
  OPENSTREETMAP_TILE_URL,
  computeSelectionPanOffsetY,
  createMapPinElement,
  filterMappableLaunches,
} from './launch-map.helpers';

export type LaunchMapMode = 'catalog' | 'single' | 'neighborhood';

interface MarkerEntry {
  readonly slug: string;
  readonly marker: Leaflet.Marker;
  readonly element: HTMLElement;
}

@Component({
  selector: 'app-launch-map',
  imports: [EditorialLinkComponent, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block',
    '(document:keydown.escape)': 'onDocumentEscape()',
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
  readonly canZoomIn = signal<boolean>(true);
  readonly canZoomOut = signal<boolean>(true);

  private leafletModule: typeof Leaflet | null = null;
  private mapInstance: Leaflet.Map | null = null;
  private markerEntries: MarkerEntry[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private lastPannedSlug: string | null = null;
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
      untracked(() =>
        this.syncMarkerStates(this.effectiveSelectedSlug(), this.hoveredSlug(), mapMode),
      );
    });

    // Update marker active/hover styling in place without destroying DOM nodes
    effect(() => {
      if (!this.leafletReady()) {
        return;
      }
      this.syncMarkerStates(this.effectiveSelectedSlug(), this.hoveredSlug(), this.mode());
    });

    // Pan smoothly with a vertical offset when a pin is selected so the preview card never covers it
    effect(() => {
      if (!this.leafletReady()) {
        return;
      }
      const mapMode = this.mode();
      const selected = this.activePreviewLaunch();
      if (mapMode === 'single' || !selected) {
        this.lastPannedSlug = null;
        return;
      }
      if (selected.slug === this.lastPannedSlug) {
        return;
      }
      this.lastPannedSlug = selected.slug;
      this.panToSelectedLaunch(selected);
    });
  }

  zoomIn(): void {
    if (this.canZoomIn()) this.mapInstance?.zoomIn();
  }

  zoomOut(): void {
    if (this.canZoomOut()) this.mapInstance?.zoomOut();
  }

  clearSelection(): void {
    this.internalSelectedSlug.set(null);
    this.pinSelected.emit(null);
  }

  protected onDocumentEscape(): void {
    if (this.showPreviewCard() && this.activePreviewLaunch()) this.clearSelection();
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

    map.on('zoomend', () => {
      this.syncZoomBounds();
    });

    if (this.mode() !== 'single') {
      map.on('click', () => {
        this.clearSelection();
      });
    }

    this.mapInstance = map;
    this.syncZoomBounds();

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
      const isSingleMode = mode === 'single';
      const element = createMapPinElement(launch, isSingleMode, {
        onSelect: (slug) => {
          this.internalSelectedSlug.set(slug);
          this.pinSelected.emit(slug);
        },
        onHover: (slug) => this.pinHovered.emit(slug),
      });

      const icon = L.divIcon({
        html: element,
        className: 'terraco-map-pin-icon',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([launch.geo.lat, launch.geo.lng], {
        icon,
        keyboard: false,
        interactive: !isSingleMode,
      }).addTo(map);

      this.markerEntries.push({ slug: launch.slug, marker, element });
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

      entry.element.classList.toggle('terraco-map-pin--active', isSelected);
      entry.element.classList.toggle('terraco-map-pin--hovered', isHovered);

      if (mode !== 'single') {
        entry.element.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      }

      entry.marker.setZIndexOffset(isSelected ? 1000 : isHovered ? 500 : 0);
    }
  }

  private syncZoomBounds(): void {
    const map = this.mapInstance;
    if (!map) {
      return;
    }
    const currentZoom = map.getZoom();
    this.canZoomIn.set(currentZoom < map.getMaxZoom());
    this.canZoomOut.set(currentZoom > map.getMinZoom());
  }

  private panToSelectedLaunch(launch: MappableLancamento): void {
    const L = this.leafletModule;
    const map = this.mapInstance;
    if (
      !L ||
      !map ||
      typeof map.project !== 'function' ||
      typeof map.unproject !== 'function' ||
      typeof map.panTo !== 'function'
    ) {
      return;
    }

    const currentZoom = map.getZoom();
    const mapSize = typeof map.getSize === 'function' ? map.getSize() : null;
    const offsetY = computeSelectionPanOffsetY(mapSize?.y ?? 0);
    const targetPoint = map.project([launch.geo.lat, launch.geo.lng], currentZoom);
    const shiftedCenter = map.unproject(
      L.point(targetPoint.x, targetPoint.y + offsetY),
      currentZoom,
    );
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    map.panTo(shiftedCenter, { animate: !reducedMotion });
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
      this.syncZoomBounds();
      return;
    }

    const points: [number, number][] = items.map((item) => [item.geo.lat, item.geo.lng]);
    if (mode === 'neighborhood' && isValidGeoCoordinates(customCenter)) {
      points.push([customCenter.lat, customCenter.lng]);
    }

    if (points.length === 0) {
      const fallback = isValidGeoCoordinates(customCenter) ? customCenter : DEFAULT_BH_CENTER;
      map.setView([fallback.lat, fallback.lng], targetZoom, { animate: false });
      this.syncZoomBounds();
      return;
    }

    if (points.length === 1) {
      const [lat, lng] = points[0]!;
      map.setView([lat, lng], Math.max(targetZoom, 14), { animate: false });
      this.syncZoomBounds();
      return;
    }

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, {
      paddingTopLeft: [48, 48],
      paddingBottomRight: [48, 128],
      maxZoom: 15,
      animate: false,
    });
    this.syncZoomBounds();
  }

  private clearMarkers(): void {
    for (const entry of this.markerEntries) {
      entry.marker.remove();
    }
    this.markerEntries = [];
  }
}
