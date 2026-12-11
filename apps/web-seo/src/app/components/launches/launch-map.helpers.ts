import {
  type GeoCoordinates,
  type LancamentoSummary,
  formatCurrencyBRL,
  isValidGeoCoordinates,
} from '../../core';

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

const SELECTION_PAN_MIN_OFFSET_PX = 68;
const SELECTION_PAN_FALLBACK_MAX_OFFSET_PX = 104;
const SELECTION_PAN_PIN_CLEARANCE_PX = 36;
const SELECTION_PAN_TOP_GUARD_PX = 56;

export function computeSelectionPanOffsetY(mapHeightPx: number, previewCardHeightPx = 0): number {
  if (Number.isFinite(previewCardHeightPx) && previewCardHeightPx > 0) {
    const desiredOffset = previewCardHeightPx / 2 + SELECTION_PAN_PIN_CLEARANCE_PX;
    if (Number.isFinite(mapHeightPx) && mapHeightPx > 0) {
      const maxSafeOffset = Math.max(
        SELECTION_PAN_MIN_OFFSET_PX,
        mapHeightPx / 2 - SELECTION_PAN_TOP_GUARD_PX,
      );
      return Math.round(
        Math.min(Math.max(desiredOffset, SELECTION_PAN_MIN_OFFSET_PX), maxSafeOffset),
      );
    }
    return Math.round(Math.max(desiredOffset, SELECTION_PAN_MIN_OFFSET_PX));
  }

  return Math.round(
    Math.min(
      Math.max(mapHeightPx * 0.2, SELECTION_PAN_MIN_OFFSET_PX),
      SELECTION_PAN_FALLBACK_MAX_OFFSET_PX,
    ),
  );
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

  const tail = document.createElement('span');
  tail.className = 'terraco-map-pin-tail';
  tail.setAttribute('aria-hidden', 'true');
  element.appendChild(tail);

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

const DESKTOP_SPLIT_MIN_WIDTH_PX = 1024;

function isScrollableOverflow(value: string): boolean {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

export function getPreferredScrollBehavior(): ScrollBehavior {
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reducedMotion ? 'auto' : 'smooth';
}

export function scrollMapCardIntoView(doc: Document, slug: string): void {
  const card = doc.querySelector<HTMLElement>(`[data-map-card-slug="${CSS.escape(slug)}"]`);
  if (!card) {
    return;
  }

  const list = card.closest<HTMLElement>('[data-testid="map-launch-list"]');
  if (!list) {
    return;
  }

  const behavior = getPreferredScrollBehavior();
  const style =
    typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(list)
      : null;
  const overflowX = style?.overflowX ?? '';
  const overflowY = style?.overflowY ?? '';

  const canScrollX =
    list.scrollWidth > list.clientWidth && overflowX !== 'hidden' && overflowX !== 'clip';
  if (canScrollX) {
    const listRect = list.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const targetLeft =
      list.scrollLeft + (cardRect.left - listRect.left) - (listRect.width - cardRect.width) / 2;
    const maxLeft = Math.max(0, list.scrollWidth - list.clientWidth);
    const clampedLeft = Math.max(0, Math.min(targetLeft, maxLeft));
    if (typeof list.scrollTo === 'function') {
      list.scrollTo({ left: clampedLeft, behavior });
    } else {
      list.scrollLeft = clampedLeft;
    }
    return;
  }

  const canScrollY = list.scrollHeight > list.clientHeight && isScrollableOverflow(overflowY);
  if (canScrollY) {
    const listRect = list.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const offset = Math.max(0, (listRect.height - cardRect.height) / 2);
    const targetTop = list.scrollTop + (cardRect.top - listRect.top) - offset;
    const maxTop = Math.max(0, list.scrollHeight - list.clientHeight);
    const clampedTop = Math.max(0, Math.min(targetTop, maxTop));
    if (typeof list.scrollTo === 'function') {
      list.scrollTo({ top: clampedTop, behavior });
    } else {
      list.scrollTop = clampedTop;
    }
  }
}

export function scrollMapContainerIntoView(doc: Document): void {
  if (typeof window === 'undefined' || window.innerWidth >= DESKTOP_SPLIT_MIN_WIDTH_PX) {
    return;
  }

  const mapContainer = doc.querySelector<HTMLElement>('[data-testid="launch-map-container"]');
  if (!mapContainer || typeof mapContainer.scrollIntoView !== 'function') {
    return;
  }

  const rect = mapContainer.getBoundingClientRect();
  const viewportHeight = window.innerHeight || doc.documentElement.clientHeight;
  const isFullyVisible = rect.top >= 0 && rect.bottom <= viewportHeight;
  if (isFullyVisible) {
    return;
  }

  mapContainer.scrollIntoView({
    behavior: getPreferredScrollBehavior(),
    block: 'center',
  });
}
