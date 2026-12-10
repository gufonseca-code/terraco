import {
  type GeoBounds,
  type GeoCoordinates,
  type LancamentoSummary,
  type LaunchEntornoCategoria,
  formatCurrencyBRL,
  isValidGeoBounds,
  isValidGeoCoordinates,
} from '../../core';

export interface LaunchMapPoi {
  readonly id: string;
  readonly label: string;
  readonly tempo: string;
  readonly categoria: LaunchEntornoCategoria;
  readonly geo: GeoCoordinates;
  readonly modo?: 'a-pe' | 'carro';
}

export const POI_CATEGORY_LABELS: Readonly<Record<LaunchEntornoCategoria, string>> = {
  saude: 'Saúde',
  educacao: 'Educação',
  comercio: 'Comércio',
  lazer: 'Lazer',
  mobilidade: 'Mobilidade',
};

const POI_CATEGORY_BADGES: Readonly<Record<LaunchEntornoCategoria, string>> = {
  saude: '+',
  educacao: 'E',
  comercio: 'C',
  lazer: 'L',
  mobilidade: 'M',
};

export const DEFAULT_BH_CENTER: GeoCoordinates = {
  lat: -19.932,
  lng: -43.958,
};

export const OPENSTREETMAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const INITIAL_TILE_ERROR_THRESHOLD = 2;

export function buildGoogleMapsUrl(geo?: GeoCoordinates | null, fallbackQuery?: string): string {
  if (isValidGeoCoordinates(geo)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${geo.lat},${geo.lng}`)}`;
  }
  const query = fallbackQuery?.trim() || `${DEFAULT_BH_CENTER.lat},${DEFAULT_BH_CENTER.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function isCoarsePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

export type MappableLancamento<T extends LancamentoSummary = LancamentoSummary> = T & {
  geo: GeoCoordinates;
};

export function formatCompactPricePin(preco?: number): string {
  if (typeof preco !== 'number' || !Number.isFinite(preco) || preco <= 0) {
    return 'Sob consulta';
  }

  if (preco >= 1_000_000) {
    const millions = preco / 1_000_000;
    const formatted = millions.toFixed(millions % 1 === 0 ? 0 : 2).replace(/\.?0+$/, '');
    return `R$ ${formatted.replace('.', ',')} mi`;
  }

  if (preco >= 1_000) {
    const thousands = Math.floor(preco / 1_000);
    return `R$ ${thousands} mil`;
  }

  return formatCurrencyBRL(preco);
}

export function buildPinAriaLabel(launch: LancamentoSummary): string {
  const parts = [launch.nome, launch.bairro];
  if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
    parts.push(`a partir de ${formatCurrencyBRL(launch.precoAPartirDe)}`);
  }
  return parts.join(', ');
}

export function filterMappableLaunches<T extends LancamentoSummary>(
  launches: readonly T[],
): MappableLancamento<T>[] {
  return launches.filter((launch): launch is MappableLancamento<T> =>
    isValidGeoCoordinates(launch.geo),
  );
}

export function computeSelectionPanOffsetY(mapHeightPx: number): number {
  return Math.round(Math.min(Math.max(mapHeightPx * 0.2, 68), 104));
}

export function createMapPinElement(
  launch: MappableLancamento,
  isSingleMode: boolean,
  handlers: {
    readonly onSelect: (slug: string) => void;
    readonly onHover: (slug: string | null) => void;
  },
): HTMLElement {
  const element = document.createElement(isSingleMode ? 'span' : 'button');
  element.className = isSingleMode ? 'terraco-map-pin terraco-map-pin--static' : 'terraco-map-pin';
  element.dataset['slug'] = launch.slug;
  element.setAttribute('data-testid', `map-pin-${launch.slug}`);

  const pill = document.createElement('span');
  pill.className = 'terraco-map-pin-pill';
  pill.textContent = isSingleMode ? launch.nome : formatCompactPricePin(launch.precoAPartirDe);
  element.appendChild(pill);

  if (!isSingleMode) {
    const button = element as HTMLButtonElement;
    button.type = 'button';
    button.setAttribute('aria-label', buildPinAriaLabel(launch));
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      handlers.onSelect(launch.slug);
    });
    button.addEventListener('mouseenter', () => handlers.onHover(launch.slug));
    button.addEventListener('mouseleave', () => handlers.onHover(null));
    button.addEventListener('focus', () => handlers.onHover(launch.slug));
    button.addEventListener('blur', () => handlers.onHover(null));
  }

  return element;
}

export function filterMappablePois(pois: readonly LaunchMapPoi[]): LaunchMapPoi[] {
  return pois.filter((poi) => isValidGeoCoordinates(poi.geo));
}

export function buildPoiAriaLabel(poi: LaunchMapPoi): string {
  const categoryLabel = POI_CATEGORY_LABELS[poi.categoria];
  const modeSuffix = poi.modo === 'a-pe' ? ' a pé' : poi.modo === 'carro' ? ' de carro' : '';
  return `${poi.label}, ${categoryLabel}, ${poi.tempo}${modeSuffix}`;
}

export function createPoiPinElement(
  poi: LaunchMapPoi,
  onSelect: (id: string) => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `terraco-map-poi-pin terraco-map-poi-pin--${poi.categoria}`;
  button.dataset['poiId'] = poi.id;
  button.setAttribute('data-testid', `map-poi-pin-${poi.id}`);
  button.setAttribute('aria-label', buildPoiAriaLabel(poi));
  button.setAttribute('aria-pressed', 'false');

  const dot = document.createElement('span');
  dot.className = 'terraco-map-poi-dot';
  dot.setAttribute('aria-hidden', 'true');
  dot.textContent = POI_CATEGORY_BADGES[poi.categoria];
  button.appendChild(dot);

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect(poi.id);
  });

  return button;
}

export function createPoiTooltipElement(poi: LaunchMapPoi): HTMLElement {
  const container = document.createElement('div');
  container.className = 'terraco-map-poi-tooltip-content';
  container.setAttribute('data-testid', 'map-poi-tooltip');

  const title = document.createElement('strong');
  title.className = 'terraco-map-poi-tooltip-title';
  title.textContent = poi.label;

  const meta = document.createElement('span');
  meta.className = 'terraco-map-poi-tooltip-meta';
  const modeSuffix = poi.modo === 'a-pe' ? ' a pé' : poi.modo === 'carro' ? ' de carro' : '';
  meta.textContent = `${POI_CATEGORY_LABELS[poi.categoria]} · ${poi.tempo}${modeSuffix}`;

  container.appendChild(title);
  container.appendChild(meta);
  return container;
}

export function scrollMapCardIntoView(doc: Document, slug: string): void {
  const card = doc.querySelector<HTMLElement>(`[data-map-card-slug="${CSS.escape(slug)}"]`);
  if (!card) {
    return;
  }
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

  const rail = card.closest<HTMLElement>('[data-testid="map-launch-list"]');
  if (rail && rail.scrollWidth > rail.clientWidth && typeof rail.scrollTo === 'function') {
    const railRect = rail.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const targetLeft =
      rail.scrollLeft + (cardRect.left - railRect.left) - (railRect.width - cardRect.width) / 2;
    const maxLeft = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const clampedLeft = Math.max(0, Math.min(targetLeft, maxLeft));
    rail.scrollTo({ left: clampedLeft, behavior });
    return;
  }

  if (typeof card.scrollIntoView === 'function') {
    card.scrollIntoView({
      behavior,
      block: 'nearest',
      inline: 'center',
    });
  }
}

export interface ProgrammaticMoveGuard {
  run(fn: () => void, asyncMove?: boolean): void;
  shouldIgnoreMoveEnd(): boolean;
  destroy(): void;
}

export function createProgrammaticMoveGuard(asyncWindowMs = 800): ProgrammaticMoveGuard {
  let active = false;
  let ignoreNext = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  return {
    run(fn: () => void, asyncMove = false): void {
      active = true;
      if (asyncMove) {
        ignoreNext = true;
        clearTimer();
        timerId = setTimeout(() => {
          ignoreNext = false;
          timerId = null;
        }, asyncWindowMs);
      }
      try {
        fn();
      } finally {
        active = false;
      }
    },
    shouldIgnoreMoveEnd(): boolean {
      if (active) {
        return true;
      }
      if (ignoreNext) {
        ignoreNext = false;
        clearTimer();
        return true;
      }
      return false;
    },
    destroy(): void {
      clearTimer();
      active = false;
      ignoreNext = false;
    },
  };
}

export function extractLeafletGeoBounds(map: {
  getBounds?: () => {
    getNorth: () => number;
    getSouth: () => number;
    getEast: () => number;
    getWest: () => number;
  };
}): GeoBounds | null {
  if (typeof map.getBounds !== 'function') {
    return null;
  }
  const b = map.getBounds();
  const bounds: GeoBounds = {
    north: b.getNorth(),
    south: b.getSouth(),
    east: b.getEast(),
    west: b.getWest(),
  };
  return isValidGeoBounds(bounds) ? bounds : null;
}

export interface InteractionHintController {
  show(message: string): void;
  dismiss(): void;
  clearTimer(): void;
}

export function createInteractionHintController(
  setHint: (message: string | null) => void,
  autoDismissMs = 2200,
): InteractionHintController {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = (): void => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };
  return {
    show(message: string): void {
      setHint(message);
      clearTimer();
      timerId = setTimeout(() => {
        setHint(null);
        timerId = null;
      }, autoDismissMs);
    },
    dismiss(): void {
      clearTimer();
      setHint(null);
    },
    clearTimer,
  };
}

export function observeMapContainerResize(
  container: HTMLElement,
  onResize: () => void,
): ResizeObserver | null {
  if (typeof ResizeObserver === 'undefined') {
    return null;
  }
  const observer = new ResizeObserver(() => onResize());
  observer.observe(container);
  return observer;
}

export function bindLeafletMapEvents(
  map: { on(event: string, fn: () => void): void },
  handlers: {
    onZoomEnd: () => void;
    onMoveEnd: () => void;
    onClick: () => void;
  },
): void {
  map.on('zoomend', handlers.onZoomEnd);
  map.on('moveend', handlers.onMoveEnd);
  map.on('click', handlers.onClick);
}

export function clearLeafletMarkers(entries: readonly { marker: { remove(): void } }[]): void {
  for (const entry of entries) {
    entry.marker.remove();
  }
}
