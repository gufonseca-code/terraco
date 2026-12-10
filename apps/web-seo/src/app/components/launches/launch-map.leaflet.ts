import type * as Leaflet from 'leaflet';
import { type GeoCoordinates, isValidGeoCoordinates } from '../../core';
import {
  DEFAULT_BH_CENTER,
  INITIAL_TILE_ERROR_THRESHOLD,
  type LaunchMapPoi,
  type MappableLancamento,
  OPENSTREETMAP_TILE_URL,
  computeSelectionPanOffsetY,
  createMapPinElement,
  createPoiPinElement,
  createPoiTooltipElement,
} from './launch-map.helpers';

export type LaunchMapMode = 'catalog' | 'single' | 'neighborhood';

export interface MarkerEntry {
  readonly slug: string;
  readonly marker: Leaflet.Marker;
  readonly element: HTMLElement;
}

export interface PoiMarkerEntry {
  readonly id: string;
  readonly poi: LaunchMapPoi;
  readonly marker: Leaflet.Marker;
  readonly element: HTMLButtonElement;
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
    const element = createMapPinElement(launch, isSingleMode, handlers);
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

export function createPoiMapMarkers(
  L: typeof Leaflet,
  map: Leaflet.Map,
  pois: readonly LaunchMapPoi[],
  onSelect: (id: string) => void,
): PoiMarkerEntry[] {
  const entries: PoiMarkerEntry[] = [];

  for (const poi of pois) {
    const element = createPoiPinElement(poi, onSelect);
    const icon = L.divIcon({
      html: element,
      className: 'terraco-map-pin-icon',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
    const marker = L.marker([poi.geo.lat, poi.geo.lng], {
      icon,
      keyboard: false,
      interactive: true,
    }).addTo(map);
    marker.bindTooltip(createPoiTooltipElement(poi), {
      direction: 'top',
      offset: [0, -22],
      className: 'terraco-map-poi-tooltip-box',
      permanent: false,
      interactive: false,
    });
    entries.push({ id: poi.id, poi, marker, element });
  }

  return entries;
}

export function syncPoiMarkerStates(
  entries: readonly PoiMarkerEntry[],
  selectedPoiId: string | null,
): void {
  for (const entry of entries) {
    const isSelected = entry.id === selectedPoiId;
    entry.element.classList.toggle('terraco-map-poi-pin--active', isSelected);
    entry.element.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    entry.marker.setZIndexOffset(isSelected ? 1100 : 200);
    if (isSelected) {
      entry.marker.openTooltip?.();
    } else {
      entry.marker.closeTooltip?.();
    }
  }
}

export function panMapToPoi(map: Leaflet.Map, poi: LaunchMapPoi): void {
  if (typeof map.panTo !== 'function') {
    return;
  }
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  map.panTo([poi.geo.lat, poi.geo.lng], { animate: !reducedMotion });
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
  pois: readonly LaunchMapPoi[] = [],
): void {
  if (mode === 'single') {
    const point = isValidGeoCoordinates(customCenter)
      ? customCenter
      : (items[0]?.geo ?? DEFAULT_BH_CENTER);
    if (pois.length > 0) {
      const points: [number, number][] = [
        [point.lat, point.lng],
        ...pois.map((poi): [number, number] => [poi.geo.lat, poi.geo.lng]),
      ];
      map.fitBounds(L.latLngBounds(points), {
        padding: [44, 44],
        maxZoom: targetZoom,
        animate: false,
      });
      return;
    }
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
