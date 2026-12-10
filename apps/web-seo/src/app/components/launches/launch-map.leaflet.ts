import type * as Leaflet from 'leaflet';
import { type GeoCoordinates, isValidGeoCoordinates } from '../../core';
import {
  DEFAULT_BH_CENTER,
  INITIAL_TILE_ERROR_THRESHOLD,
  type LaunchMapMode,
  type MappableLancamento,
  OPENSTREETMAP_TILE_URL,
  computeSelectionPanOffsetY,
  createMapPinElement,
} from './launch-map.helpers';

export type { LaunchMapMode };

export interface MarkerEntry {
  readonly slug: string;
  readonly marker: Leaflet.Marker;
  readonly element: HTMLElement;
}

export function createLaunchMapMarkers(
  L: typeof Leaflet,
  map: Leaflet.Map,
  items: readonly MappableLancamento[],
  mode: LaunchMapMode,
  handlers: {
    readonly onSelect: (slug: string) => void;
    readonly onHover: (slug: string | null) => void;
  },
): MarkerEntry[] {
  const entries: MarkerEntry[] = [];
  const isSingleMode = mode === 'single';

  for (const launch of items) {
    const element = createMapPinElement(launch, mode, handlers);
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
    entries.push({ slug: launch.slug, marker, element });
  }

  return entries;
}

export function attachTileLayerListeners(
  tileLayer: Leaflet.TileLayer,
  callbacks: {
    readonly isDestroyed: () => boolean;
    readonly onTileLoad: () => void;
    readonly onTileErrorThreshold: () => void;
  },
): { reset: () => void } {
  let hasLoadedAnyTile = false;
  let tileErrorCount = 0;

  tileLayer.on('tileload', () => {
    if (callbacks.isDestroyed()) return;
    hasLoadedAnyTile = true;
    tileErrorCount = 0;
    callbacks.onTileLoad();
  });

  tileLayer.on('tileerror', () => {
    if (callbacks.isDestroyed() || hasLoadedAnyTile) return;
    tileErrorCount += 1;
    if (tileErrorCount >= INITIAL_TILE_ERROR_THRESHOLD) {
      callbacks.onTileErrorThreshold();
    }
  });

  return {
    reset: () => {
      hasLoadedAnyTile = false;
      tileErrorCount = 0;
    },
  };
}

export function createOpenStreetMapTileLayer(L: typeof Leaflet): Leaflet.TileLayer {
  return L.tileLayer(OPENSTREETMAP_TILE_URL, { maxZoom: 19 });
}

export function initializeLeafletMap(
  L: typeof Leaflet,
  container: HTMLElement,
  options: {
    readonly center: GeoCoordinates;
    readonly zoom: number;
    readonly coarsePointer: boolean;
    readonly isDestroyed: () => boolean;
    readonly onTileLoad: () => void;
    readonly onTileErrorThreshold: () => void;
  },
): {
  readonly map: Leaflet.Map;
  readonly tileLayer: Leaflet.TileLayer;
  readonly tileTracker: { reset: () => void };
} {
  const map = L.map(container, {
    center: [options.center.lat, options.center.lng],
    zoom: options.zoom,
    zoomControl: false,
    attributionControl: false,
    scrollWheelZoom: false,
    dragging: !options.coarsePointer,
  });

  const tileLayer = createOpenStreetMapTileLayer(L);
  const tileTracker = attachTileLayerListeners(tileLayer, {
    isDestroyed: options.isDestroyed,
    onTileLoad: options.onTileLoad,
    onTileErrorThreshold: options.onTileErrorThreshold,
  });
  tileLayer.addTo(map);

  return { map, tileLayer, tileTracker };
}

export const WHEEL_ZOOM_HINT = 'Use Ctrl + scroll para dar zoom no mapa';
export const TOUCH_PAN_HINT = 'Use dois dedos para mover o mapa';
const WHEEL_ZOOM_COOLDOWN_MS = 120;
const TOUCH_SWIPE_THRESHOLD_PX = 10;

export interface CooperativeInteractionOptions {
  readonly coarsePointer: boolean;
  readonly isInteractive: () => boolean;
  readonly getMode: () => LaunchMapMode;
  readonly setDraggingEnabled: (enabled: boolean) => void;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onShowHint: (message: string) => void;
  readonly onDismissHint: () => void;
}

export function attachCooperativeMapInteractions(
  container: HTMLElement,
  options: CooperativeInteractionOptions,
): () => void {
  let touchStartX = 0;
  let touchStartY = 0;
  let singleFingerActive = false;
  let lastWheelZoomAt = 0;

  const onWheel = (event: WheelEvent) => {
    if (!options.isInteractive()) {
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      options.onDismissHint();
      const now = Date.now();
      if (now - lastWheelZoomAt < WHEEL_ZOOM_COOLDOWN_MS) {
        return;
      }
      lastWheelZoomAt = now;
      if (event.deltaY < 0) {
        options.onZoomIn();
      } else if (event.deltaY > 0) {
        options.onZoomOut();
      }
      return;
    }
    options.onShowHint(WHEEL_ZOOM_HINT);
  };

  const onTouchStart = (event: TouchEvent) => {
    if (!options.isInteractive()) {
      return;
    }
    const mode = options.getMode();
    if (event.touches.length >= 2) {
      singleFingerActive = false;
      options.onDismissHint();
      if (mode === 'catalog') {
        options.setDraggingEnabled(true);
      }
      return;
    }
    if (event.touches.length === 1) {
      const touch = event.touches[0];
      if (!touch) {
        return;
      }
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      singleFingerActive = true;
      if (options.coarsePointer || mode === 'catalog') {
        options.setDraggingEnabled(false);
      }
    }
  };

  const onTouchMove = (event: TouchEvent) => {
    if (
      !options.isInteractive() ||
      !singleFingerActive ||
      event.touches.length !== 1 ||
      options.getMode() !== 'catalog'
    ) {
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const deltaX = Math.abs(touch.clientX - touchStartX);
    const deltaY = Math.abs(touch.clientY - touchStartY);
    if (deltaY >= TOUCH_SWIPE_THRESHOLD_PX && deltaY >= deltaX) {
      options.onShowHint(TOUCH_PAN_HINT);
    }
  };

  const onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length < 2) {
      singleFingerActive = false;
      options.setDraggingEnabled(!options.coarsePointer);
    }
  };

  container.addEventListener('wheel', onWheel, { passive: false });
  container.addEventListener('touchstart', onTouchStart, { passive: true });
  container.addEventListener('touchmove', onTouchMove, { passive: true });
  container.addEventListener('touchend', onTouchEnd, { passive: true });
  container.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    container.removeEventListener('wheel', onWheel);
    container.removeEventListener('touchstart', onTouchStart);
    container.removeEventListener('touchmove', onTouchMove);
    container.removeEventListener('touchend', onTouchEnd);
    container.removeEventListener('touchcancel', onTouchEnd);
  };
}

export function observeContainerResize(
  container: HTMLElement,
  onResize: () => void,
): ResizeObserver | null {
  if (typeof ResizeObserver === 'undefined') return null;
  const observer = new ResizeObserver(onResize);
  observer.observe(container);
  return observer;
}

export function focusMarkerPinBySlug(entries: readonly MarkerEntry[], slug: string): void {
  const entry = entries.find((item) => item.slug === slug);
  if (entry && entry.element.isConnected && entry.element instanceof HTMLButtonElement) {
    entry.element.focus();
  }
}

export function syncMapMarkerStates(
  entries: readonly MarkerEntry[],
  selected: string | null,
  hovered: string | null,
  mode: LaunchMapMode,
): void {
  for (const entry of entries) {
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

export function panMapToSelectedLaunch(
  L: typeof Leaflet,
  map: Leaflet.Map,
  launch: MappableLancamento,
): void {
  if (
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
  const shiftedCenter = map.unproject(L.point(targetPoint.x, targetPoint.y + offsetY), currentZoom);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  map.panTo(shiftedCenter, { animate: !reducedMotion });
}

export function updateMapViewport(
  L: typeof Leaflet,
  map: Leaflet.Map,
  items: readonly MappableLancamento[],
  customCenter: GeoCoordinates | null,
  targetZoom: number,
  mode: LaunchMapMode,
): void {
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
