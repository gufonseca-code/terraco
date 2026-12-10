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

export const MAP_PAN_STEP_PX = 120;

export function buildSelectionAnnouncement(launch: LancamentoSummary): string {
  const priceSuffix =
    typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0
      ? `, a partir de ${formatCurrencyBRL(launch.precoAPartirDe)}`
      : '';
  return `Prévia de ${launch.nome} aberta. ${launch.bairro}${priceSuffix}.`;
}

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

export type LaunchMapMode = 'catalog' | 'single' | 'neighborhood';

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

export function buildPinAriaLabel(
  launch: LancamentoSummary,
  mode: LaunchMapMode = 'catalog',
): string {
  const parts =
    mode === 'single'
      ? [launch.nome, launch.bairro]
      : [formatCompactPricePin(launch.precoAPartirDe), launch.nome, launch.bairro];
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
  mode: LaunchMapMode,
  handlers: {
    readonly onSelect: (slug: string) => void;
    readonly onHover: (slug: string | null) => void;
  },
): HTMLElement {
  const isSingleMode = mode === 'single';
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
    button.setAttribute('aria-label', buildPinAriaLabel(launch, mode));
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
