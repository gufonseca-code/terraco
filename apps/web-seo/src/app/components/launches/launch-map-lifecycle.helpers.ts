import type * as Leaflet from 'leaflet';
import { type GeoCoordinates } from '../../core';
import {
  type LaunchMapMode,
  attachCooperativeMapInteractions,
  attachTileLayerListeners,
  createOpenStreetMapTileLayer,
} from './launch-map.leaflet';

export interface LeafletMapMountCallbacks {
  coarsePointer: boolean;
  initialCenter: GeoCoordinates;
  zoom: number;
  isDestroyed: () => boolean;
  isInteractive: () => boolean;
  getMode: () => LaunchMapMode;
  shouldIgnoreMoveEnd: () => boolean;
  onTileLoad: () => void;
  onTileErrorThreshold: () => void;
  onZoomEnd: () => void;
  onUserMoveEnd: () => void;
  onMapClick: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onShowHint: (message: string) => void;
  onDismissHint: () => void;
}

export interface MountedLeafletMap {
  map: Leaflet.Map;
  tileLayer: Leaflet.TileLayer;
  tileTracker: { reset: () => void };
  cleanupInteractions: () => void;
  resizeObserver: ResizeObserver | null;
}

export function mountLeafletMap(
  L: typeof Leaflet,
  container: HTMLElement,
  callbacks: LeafletMapMountCallbacks,
): MountedLeafletMap {
  const map = L.map(container, {
    center: [callbacks.initialCenter.lat, callbacks.initialCenter.lng],
    zoom: callbacks.zoom,
    zoomControl: false,
    attributionControl: false,
    scrollWheelZoom: false,
    dragging: !callbacks.coarsePointer,
  });

  const tileLayer = createOpenStreetMapTileLayer(L);
  const tileTracker = attachTileLayerListeners(tileLayer, {
    isDestroyed: callbacks.isDestroyed,
    onTileLoad: callbacks.onTileLoad,
    onTileErrorThreshold: callbacks.onTileErrorThreshold,
  });
  tileLayer.addTo(map);

  map.on('zoomend', callbacks.onZoomEnd);
  map.on('moveend', () => {
    if (!callbacks.isDestroyed() && !callbacks.shouldIgnoreMoveEnd()) {
      callbacks.onUserMoveEnd();
    }
  });
  map.on('click', callbacks.onMapClick);

  const cleanupInteractions = attachCooperativeMapInteractions(container, {
    coarsePointer: callbacks.coarsePointer,
    isInteractive: callbacks.isInteractive,
    getMode: callbacks.getMode,
    setDraggingEnabled: (enabled) => (enabled ? map.dragging?.enable() : map.dragging?.disable()),
    onZoomIn: callbacks.onZoomIn,
    onZoomOut: callbacks.onZoomOut,
    onShowHint: callbacks.onShowHint,
    onDismissHint: callbacks.onDismissHint,
  });

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    resizeObserver.observe(container);
  }

  return { map, tileLayer, tileTracker, cleanupInteractions, resizeObserver };
}

export function destroyMountedLeafletMap(
  mounted: {
    cleanupInteractions: (() => void) | null;
    resizeObserver: ResizeObserver | null;
    tileLayer: Leaflet.TileLayer | null;
    map: Leaflet.Map | null;
  },
  clearMarkers: () => void,
): void {
  mounted.cleanupInteractions?.();
  mounted.resizeObserver?.disconnect();
  mounted.tileLayer?.off();
  clearMarkers();
  mounted.map?.remove();
}
