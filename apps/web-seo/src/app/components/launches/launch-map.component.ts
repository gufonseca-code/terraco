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
  type GeoBounds,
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
  type LaunchMapPoi,
  type MappableLancamento,
  buildGoogleMapsUrl,
  clearLeafletMarkers,
  createInteractionHintController,
  createProgrammaticMoveGuard,
  extractLeafletGeoBounds,
  filterMappableLaunches,
  filterMappablePois,
  isCoarsePointer,
} from './launch-map.helpers';
import { destroyMountedLeafletMap, mountLeafletMap } from './launch-map-lifecycle.helpers';
import {
  type LaunchMapMode,
  type MarkerEntry,
  type PoiMarkerEntry,
  createLaunchMapMarkers,
  createPoiMapMarkers,
  panMapToPoi,
  panMapToSelectedLaunch,
  syncMapMarkerStates,
  syncPoiMarkerStates,
  updateMapViewport,
} from './launch-map.leaflet';

export type { LaunchMapMode };
export type LaunchMapState = 'loading' | 'ready' | 'error';
export type LeafletLoader = () => Promise<typeof Leaflet & { default?: typeof Leaflet }>;

export const LEAFLET_LOADER = new InjectionToken<LeafletLoader>('LEAFLET_LOADER', {
  providedIn: 'root',
  factory: () => () => import('leaflet'),
});

const DEFAULT_MAP_HEIGHT = 'h-[460px] lg:h-[600px]';

@Component({
  selector: 'app-launch-map',
  imports: [EditorialLinkComponent, M3ButtonDirective, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'block', '(document:keydown.escape)': 'onDocumentEscape()' },
  styleUrl: './launch-map.component.css',
  templateUrl: './launch-map.component.html',
})
export class LaunchMapComponent {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadLeaflet = inject(LEAFLET_LOADER);

  readonly launches = input<readonly LancamentoSummary[]>([]);
  readonly mode = input<LaunchMapMode>('catalog');
  readonly center = input<GeoCoordinates | null>(null);
  readonly zoom = input<number>(13);
  readonly selectedSlug = input<string | null>(null);
  readonly hoveredSlug = input<string | null>(null);
  readonly pois = input<readonly LaunchMapPoi[]>([]);
  readonly selectedPoiId = input<string | null>(null);
  readonly hasActiveBoundsFilter = input<boolean>(false);
  readonly mapHeightClass = input<string>(DEFAULT_MAP_HEIGHT);
  readonly ariaLabel = input<string>('Mapa interativo de lançamentos em Belo Horizonte');

  readonly pinSelected = output<string | null>();
  readonly pinHovered = output<string | null>();
  readonly poiSelected = output<string | null>();
  readonly boundsChanged = output<GeoBounds>();

  private readonly mapCanvasRef = viewChild<ElementRef<HTMLDivElement>>('mapCanvas');
  private readonly internalSelectedSlug = signal<string | null>(null);
  private readonly internalSelectedPoiId = signal<string | null>(null);
  private readonly mapStateSignal = signal<LaunchMapState>('loading');
  readonly mapState = this.mapStateSignal.asReadonly();
  readonly interactionHint = signal<string | null>(null);
  readonly showSearchAreaButton = signal<boolean>(false);
  readonly touchScrollGuarded = signal<boolean>(false);
  readonly canZoomIn = signal<boolean>(true);
  readonly canZoomOut = signal<boolean>(true);

  private readonly moveGuard = createProgrammaticMoveGuard();
  private readonly hintController = createInteractionHintController((msg) =>
    this.interactionHint.set(msg),
  );
  private leafletModule: typeof Leaflet | null = null;
  private mountedMap: ReturnType<typeof mountLeafletMap> | null = null;
  private markerEntries: MarkerEntry[] = [];
  private poiMarkerEntries: PoiMarkerEntry[] = [];
  private isInitializing = false;
  private lastPannedSlug: string | null = null;
  private lastPannedPoiId: string | null = null;
  private destroyed = false;

  private get mapInstance(): Leaflet.Map | null {
    return this.mountedMap?.map ?? null;
  }
  private get tileLayer(): Leaflet.TileLayer | null {
    return this.mountedMap?.tileLayer ?? null;
  }

  readonly mappableLaunches = computed<readonly MappableLancamento[]>(() =>
    filterMappableLaunches(this.launches()),
  );
  readonly mappablePois = computed<readonly LaunchMapPoi[]>(() =>
    this.mode() === 'single' ? filterMappablePois(this.pois()) : [],
  );
  readonly showPreviewCard = computed<boolean>(() => this.mode() !== 'single');

  readonly effectiveSelectedSlug = computed<string | null>(() => {
    const candidate = this.selectedSlug() ?? this.internalSelectedSlug();
    return candidate && this.mappableLaunches().some((i) => i.slug === candidate)
      ? candidate
      : null;
  });

  readonly activePreviewLaunch = computed<MappableLancamento | null>(() => {
    const slug = this.effectiveSelectedSlug();
    return slug ? (this.mappableLaunches().find((i) => i.slug === slug) ?? null) : null;
  });

  readonly effectiveSelectedPoiId = computed<string | null>(() => {
    const candidate = this.selectedPoiId() ?? this.internalSelectedPoiId();
    return candidate && this.mappablePois().some((p) => p.id === candidate) ? candidate : null;
  });

  readonly activeSelectedPoi = computed<LaunchMapPoi | null>(() => {
    const id = this.effectiveSelectedPoiId();
    return id ? (this.mappablePois().find((p) => p.id === id) ?? null) : null;
  });

  readonly googleMapsHref = computed<string>(() =>
    buildGoogleMapsUrl(this.activePreviewLaunch()?.geo ?? this.resolveInitialCenter()),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.hintController.clearTimer();
      this.moveGuard.destroy();
      if (this.mountedMap) {
        destroyMountedLeafletMap(this.mountedMap, () => this.clearAllMarkers());
        this.mountedMap = null;
      }
    });

    if (this.isBrowser) afterNextRender(() => void this.initMap());

    effect(() => {
      if (this.mapState() !== 'ready') return;
      const items = this.mappableLaunches();
      const poiItems = this.mappablePois();
      const mapMode = this.mode();
      this.renderMarkers(items, mapMode);
      this.renderPoiMarkers(poiItems, mapMode);
      if (this.leafletModule && this.mapInstance) {
        if (!(mapMode === 'catalog' && this.hasActiveBoundsFilter())) {
          this.moveGuard.run(() =>
            updateMapViewport(
              this.leafletModule!,
              this.mapInstance!,
              items,
              this.center(),
              this.zoom(),
              mapMode,
              poiItems,
            ),
          );
          this.showSearchAreaButton.set(false);
        }
        this.syncZoomBounds();
      }
      untracked(() => this.syncAllMarkerStates(mapMode));
    });

    effect(() => {
      if (this.mapState() === 'ready') this.syncAllMarkerStates(this.mode());
    });

    effect(() => {
      if (this.mapState() !== 'ready') return;
      const selectedPoi = this.activeSelectedPoi();
      syncPoiMarkerStates(this.poiMarkerEntries, selectedPoi?.id ?? null);
      if (this.mode() !== 'single' || !selectedPoi) {
        this.lastPannedPoiId = null;
        return;
      }
      if (selectedPoi.id !== this.lastPannedPoiId && this.mapInstance) {
        this.lastPannedPoiId = selectedPoi.id;
        this.moveGuard.run(() => panMapToPoi(this.mapInstance!, selectedPoi), true);
      }
    });

    effect(() => {
      if (this.mapState() !== 'ready') return;
      const selected = this.activePreviewLaunch();
      if (this.mode() === 'single' || !selected) {
        this.lastPannedSlug = null;
        return;
      }
      if (selected.slug !== this.lastPannedSlug && this.leafletModule && this.mapInstance) {
        this.lastPannedSlug = selected.slug;
        this.moveGuard.run(
          () => panMapToSelectedLaunch(this.leafletModule!, this.mapInstance!, selected),
          true,
        );
      }
    });
  }

  zoomIn = (): void => {
    if (this.canZoomIn()) this.mapInstance?.zoomIn();
  };
  zoomOut = (): void => {
    if (this.canZoomOut()) this.mapInstance?.zoomOut();
  };
  clearSelection = (): void => {
    this.internalSelectedSlug.set(null);
    this.pinSelected.emit(null);
  };
  clearPoiSelection = (): void => {
    this.internalSelectedPoiId.set(null);
    this.poiSelected.emit(null);
  };
  formatPrice = (value: number): string => formatCurrencyBRL(value);

  searchCurrentArea(): void {
    const bounds = this.mapInstance ? extractLeafletGeoBounds(this.mapInstance) : null;
    if (!bounds) return;
    this.showSearchAreaButton.set(false);
    this.boundsChanged.emit(bounds);
  }

  protected onDocumentEscape(): void {
    if (this.showPreviewCard() && this.activePreviewLaunch()) this.clearSelection();
    else if (this.mode() === 'single' && this.activeSelectedPoi()) this.clearPoiSelection();
  }

  retryMap(): void {
    if (!this.isBrowser || this.destroyed) return;
    this.hintController.dismiss();
    this.mountedMap?.tileTracker.reset();
    this.mapStateSignal.set('loading');
    if (this.mountedMap) {
      this.mountedMap.tileLayer.redraw();
      this.mountedMap.map.invalidateSize({ animate: false });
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

    this.mountedMap = mountLeafletMap(L, container, {
      coarsePointer,
      initialCenter: this.resolveInitialCenter(),
      zoom: this.zoom(),
      isDestroyed: () => this.destroyed,
      isInteractive: () =>
        !this.destroyed && this.mapStateSignal() === 'ready' && !!this.mapInstance,
      getMode: () => this.mode(),
      shouldIgnoreMoveEnd: () => this.mode() !== 'catalog' || this.moveGuard.shouldIgnoreMoveEnd(),
      onTileLoad: () => {
        if (this.mapStateSignal() !== 'ready') this.mapStateSignal.set('ready');
      },
      onTileErrorThreshold: () => this.mapStateSignal.set('error'),
      onZoomEnd: () => this.syncZoomBounds(),
      onUserMoveEnd: () => this.showSearchAreaButton.set(true),
      onMapClick: () => {
        if (this.mode() !== 'single') this.clearSelection();
        else if (this.activeSelectedPoi()) this.clearPoiSelection();
      },
      onZoomIn: () => this.zoomIn(),
      onZoomOut: () => this.zoomOut(),
      onShowHint: (message) => this.hintController.show(message),
      onDismissHint: () => this.hintController.dismiss(),
    });
    this.syncZoomBounds();
    this.mapStateSignal.set('ready');
    requestAnimationFrame(() => this.mapInstance?.invalidateSize({ animate: false }));
  }

  private syncAllMarkerStates(mode: LaunchMapMode): void {
    syncMapMarkerStates(this.markerEntries, this.effectiveSelectedSlug(), this.hoveredSlug(), mode);
    syncPoiMarkerStates(this.poiMarkerEntries, this.effectiveSelectedPoiId());
  }

  private resolveInitialCenter(): GeoCoordinates {
    const customCenter = this.center();
    return isValidGeoCoordinates(customCenter)
      ? customCenter
      : (this.mappableLaunches()[0]?.geo ?? DEFAULT_BH_CENTER);
  }

  private renderMarkers(items: readonly MappableLancamento[], mode: LaunchMapMode): void {
    if (!this.leafletModule || !this.mapInstance) return;
    clearLeafletMarkers(this.markerEntries);
    this.markerEntries = createLaunchMapMarkers(this.leafletModule, this.mapInstance, items, mode, {
      onSelect: (slug) => {
        this.internalSelectedSlug.set(slug);
        this.pinSelected.emit(slug);
      },
      onHover: (slug) => this.pinHovered.emit(slug),
    });
  }

  private renderPoiMarkers(pois: readonly LaunchMapPoi[], mode: LaunchMapMode): void {
    if (!this.leafletModule || !this.mapInstance) return;
    clearLeafletMarkers(this.poiMarkerEntries);
    this.poiMarkerEntries =
      mode === 'single' && pois.length > 0
        ? createPoiMapMarkers(this.leafletModule, this.mapInstance, pois, (id) => {
            this.internalSelectedPoiId.set(id);
            this.poiSelected.emit(id);
          })
        : [];
  }

  private syncZoomBounds(): void {
    const map = this.mapInstance;
    if (!map) return;
    const currentZoom = map.getZoom();
    this.canZoomIn.set(currentZoom < map.getMaxZoom());
    this.canZoomOut.set(currentZoom > map.getMinZoom());
  }

  private clearAllMarkers(): void {
    clearLeafletMarkers(this.markerEntries);
    clearLeafletMarkers(this.poiMarkerEntries);
    this.markerEntries = [];
    this.poiMarkerEntries = [];
  }
}
