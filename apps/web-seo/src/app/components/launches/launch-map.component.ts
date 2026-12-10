import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  InjectionToken,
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
  MAP_PAN_STEP_PX,
  type MappableLancamento,
  buildGoogleMapsUrl,
  buildSelectionAnnouncement,
  filterMappableLaunches,
  isCoarsePointer,
} from './launch-map.helpers';
import {
  type LaunchMapMode,
  type MarkerEntry,
  attachCooperativeMapInteractions,
  createLaunchMapMarkers,
  focusMarkerPinBySlug,
  initializeLeafletMap,
  observeContainerResize,
  panMapToSelectedLaunch,
  syncMapMarkerStates,
  updateMapViewport,
} from './launch-map.leaflet';

export type { LaunchMapMode };
export type LaunchMapState = 'loading' | 'ready' | 'error';
export type LeafletLoader = () => Promise<typeof Leaflet & { default?: typeof Leaflet }>;

export const LEAFLET_LOADER = new InjectionToken<LeafletLoader>('LEAFLET_LOADER', {
  providedIn: 'root',
  factory: () => () => import('leaflet'),
});

const HINT_AUTO_DISMISS_MS = 2200;

@Component({
  selector: 'app-launch-map',
  imports: [EditorialLinkComponent, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'block',
    '(document:keydown.escape)': 'onEscape()',
  },
  styleUrl: './launch-map.component.css',
  templateUrl: './launch-map.component.html',
})
export class LaunchMapComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadLeaflet = inject(LEAFLET_LOADER);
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
  private readonly mapStateSignal = signal<LaunchMapState>('loading');
  readonly mapState = this.mapStateSignal.asReadonly();
  readonly interactionHint = signal<string | null>(null);
  readonly statusAnnouncement = signal<string>('');
  readonly touchScrollGuarded = signal<boolean>(false);
  readonly canZoomIn = signal<boolean>(true);
  readonly canZoomOut = signal<boolean>(true);
  protected readonly panStepPx = MAP_PAN_STEP_PX;

  private leafletModule: typeof Leaflet | null = null;
  private mapInstance: Leaflet.Map | null = null;
  private tileLayer: Leaflet.TileLayer | null = null;
  private tileTracker: { reset: () => void } | null = null;
  private markerEntries: MarkerEntry[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private cleanupInteractionListeners: (() => void) | null = null;
  private hintTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isInitializing = false;
  private lastPannedSlug: string | null = null;
  private lastAnnouncedLaunch: MappableLancamento | null = null;
  private destroyed = false;

  readonly mappableLaunches = computed<readonly MappableLancamento[]>(() =>
    filterMappableLaunches(this.launches()),
  );
  readonly showPreviewCard = computed<boolean>(() => this.mode() !== 'single');

  readonly effectiveSelectedSlug = computed<string | null>(() => {
    const candidate = this.selectedSlug() ?? this.internalSelectedSlug();
    return candidate && this.mappableLaunches().some((item) => item.slug === candidate)
      ? candidate
      : null;
  });

  readonly activePreviewLaunch = computed<MappableLancamento | null>(() => {
    const slug = this.effectiveSelectedSlug();
    return slug ? (this.mappableLaunches().find((item) => item.slug === slug) ?? null) : null;
  });

  readonly googleMapsHref = computed<string>(() =>
    buildGoogleMapsUrl(this.activePreviewLaunch()?.geo ?? this.resolveInitialCenter()),
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.teardownMap());

    if (this.isBrowser) {
      afterNextRender(() => void this.initMap());
    }

    // Re-render pins and fit bounds whenever launches, center, zoom, or map readiness changes
    effect(() => {
      if (this.mapState() !== 'ready') return;
      const items = this.mappableLaunches();
      const customCenter = this.center();
      const targetZoom = this.zoom();
      const mapMode = this.mode();
      this.renderMarkers(items, mapMode);
      if (this.leafletModule && this.mapInstance) {
        updateMapViewport(
          this.leafletModule,
          this.mapInstance,
          items,
          customCenter,
          targetZoom,
          mapMode,
        );
        this.syncZoomBounds();
      }
      untracked(() =>
        syncMapMarkerStates(
          this.markerEntries,
          this.effectiveSelectedSlug(),
          this.hoveredSlug(),
          mapMode,
        ),
      );
    });

    // Update marker active/hover styling in place without destroying DOM nodes
    effect(() => {
      if (this.mapState() !== 'ready') return;
      syncMapMarkerStates(
        this.markerEntries,
        this.effectiveSelectedSlug(),
        this.hoveredSlug(),
        this.mode(),
      );
    });

    // Pan smoothly with a vertical offset when a pin is selected so the preview card never covers it
    effect(() => {
      if (this.mapState() !== 'ready') return;
      const selected = this.activePreviewLaunch();
      if (this.mode() === 'single' || !selected) {
        this.lastPannedSlug = null;
        return;
      }
      if (selected.slug === this.lastPannedSlug) return;
      this.lastPannedSlug = selected.slug;
      if (this.leafletModule && this.mapInstance) {
        panMapToSelectedLaunch(this.leafletModule, this.mapInstance, selected);
      }
    });

    // Announce preview card selection and dismissal via polite live region (WCAG 4.1.3)
    effect(() => {
      if (!this.showPreviewCard()) {
        this.lastAnnouncedLaunch = null;
        return;
      }
      const selected = this.activePreviewLaunch();
      if (selected) {
        if (this.lastAnnouncedLaunch?.slug !== selected.slug) {
          this.lastAnnouncedLaunch = selected;
          this.statusAnnouncement.set(buildSelectionAnnouncement(selected));
        }
      } else if (this.lastAnnouncedLaunch) {
        const dismissed = this.lastAnnouncedLaunch;
        this.lastAnnouncedLaunch = null;
        this.statusAnnouncement.set(`Prévia de ${dismissed.nome} fechada.`);
      }
    });
  }

  zoomIn(): void {
    if (this.canZoomIn()) this.mapInstance?.zoomIn();
  }

  zoomOut(): void {
    if (this.canZoomOut()) this.mapInstance?.zoomOut();
  }

  panByDirection(dx: number, dy: number): void {
    this.mapInstance?.panBy([dx, dy]);
  }

  clearSelection(restoreFocus = true): void {
    const previousLaunch = this.activePreviewLaunch();
    const previousSlug = previousLaunch?.slug ?? this.effectiveSelectedSlug();
    if (this.showPreviewCard() && previousLaunch) {
      this.lastAnnouncedLaunch = null;
      this.statusAnnouncement.set(`Prévia de ${previousLaunch.nome} fechada.`);
    }
    this.internalSelectedSlug.set(null);
    this.pinSelected.emit(null);
    if (restoreFocus && previousSlug) focusMarkerPinBySlug(this.markerEntries, previousSlug);
  }

  protected onEscape(event?: Event): void {
    if (!this.showPreviewCard() || !this.activePreviewLaunch()) return;
    event?.stopPropagation();
    this.clearSelection(true);
  }

  formatPrice(value: number): string {
    return formatCurrencyBRL(value);
  }

  retryMap(): void {
    if (!this.isBrowser || this.destroyed) return;
    this.dismissHint();
    this.tileTracker?.reset();
    this.mapStateSignal.set('loading');

    if (this.tileLayer && this.mapInstance) {
      this.tileLayer.redraw();
      this.mapInstance.invalidateSize({ animate: false });
      return;
    }
    void this.initMap();
  }

  private async initMap(): Promise<void> {
    if (!this.isBrowser || this.destroyed || this.mapInstance || this.isInitializing) return;
    const container = this.mapCanvasRef()?.nativeElement;
    if (!container) return;

    this.isInitializing = true;
    let L: typeof Leaflet;
    try {
      const imported = await this.loadLeaflet();
      L = imported.default ?? imported;
    } catch {
      if (!this.destroyed) this.mapStateSignal.set('error');
      return;
    } finally {
      this.isInitializing = false;
    }
    if (this.destroyed) return;

    this.leafletModule = L;
    const coarsePointer = isCoarsePointer();
    this.touchScrollGuarded.set(coarsePointer);

    const { map, tileLayer, tileTracker } = initializeLeafletMap(L, container, {
      center: this.resolveInitialCenter(),
      zoom: this.zoom(),
      coarsePointer,
      isDestroyed: () => this.destroyed,
      onTileLoad: () => {
        if (this.mapStateSignal() !== 'ready') this.mapStateSignal.set('ready');
      },
      onTileErrorThreshold: () => this.mapStateSignal.set('error'),
    });
    this.tileLayer = tileLayer;
    this.tileTracker = tileTracker;

    map.on('zoomend', () => this.syncZoomBounds());
    if (this.mode() !== 'single') {
      map.on('click', () => this.clearSelection(false));
    }

    this.mapInstance = map;
    this.syncZoomBounds();
    this.cleanupInteractionListeners?.();
    this.cleanupInteractionListeners = attachCooperativeMapInteractions(container, {
      coarsePointer,
      isInteractive: () =>
        !this.destroyed && this.mapStateSignal() === 'ready' && !!this.mapInstance,
      getMode: () => this.mode(),
      setDraggingEnabled: (enabled) =>
        enabled ? this.mapInstance?.dragging?.enable() : this.mapInstance?.dragging?.disable(),
      onZoomIn: () => this.zoomIn(),
      onZoomOut: () => this.zoomOut(),
      onShowHint: (message) => this.showHint(message),
      onDismissHint: () => this.dismissHint(),
    });

    this.resizeObserver = observeContainerResize(container, () =>
      this.mapInstance?.invalidateSize({ animate: false }),
    );

    this.mapStateSignal.set('ready');
    requestAnimationFrame(() => this.mapInstance?.invalidateSize({ animate: false }));
  }

  private showHint(message: string): void {
    this.dismissHint();
    this.interactionHint.set(message);
    this.hintTimeoutId = setTimeout(() => {
      this.interactionHint.set(null);
      this.hintTimeoutId = null;
    }, HINT_AUTO_DISMISS_MS);
  }

  private dismissHint(): void {
    if (this.hintTimeoutId !== null) {
      clearTimeout(this.hintTimeoutId);
      this.hintTimeoutId = null;
    }
    this.interactionHint.set(null);
  }

  private resolveInitialCenter(): GeoCoordinates {
    const customCenter = this.center();
    if (isValidGeoCoordinates(customCenter)) return customCenter;
    return this.mappableLaunches()[0]?.geo ?? DEFAULT_BH_CENTER;
  }

  private renderMarkers(items: readonly MappableLancamento[], mode: LaunchMapMode): void {
    if (!this.leafletModule || !this.mapInstance) return;
    this.clearMarkers();
    this.markerEntries = createLaunchMapMarkers(this.leafletModule, this.mapInstance, items, mode, {
      onSelect: (slug) => {
        this.internalSelectedSlug.set(slug);
        this.pinSelected.emit(slug);
      },
      onHover: (slug) => this.pinHovered.emit(slug),
    });
  }

  private syncZoomBounds(): void {
    const map = this.mapInstance;
    if (!map) return;
    const currentZoom = map.getZoom();
    this.canZoomIn.set(currentZoom < map.getMaxZoom());
    this.canZoomOut.set(currentZoom > map.getMinZoom());
  }

  private teardownMap(): void {
    this.destroyed = true;
    this.dismissHint();
    this.cleanupInteractionListeners?.();
    this.resizeObserver?.disconnect();
    this.tileLayer?.off();
    this.clearMarkers();
    this.mapInstance?.remove();
    this.cleanupInteractionListeners =
      this.resizeObserver =
      this.tileLayer =
      this.mapInstance =
        null;
  }

  private clearMarkers(): void {
    for (const entry of this.markerEntries) entry.marker.remove();
    this.markerEntries = [];
  }
}
