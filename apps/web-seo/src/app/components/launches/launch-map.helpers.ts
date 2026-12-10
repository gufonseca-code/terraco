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
