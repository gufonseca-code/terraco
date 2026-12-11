import { describe, expect, it, vi } from 'vitest';
import {
  isValidGeoCoordinates,
  normalizeBairro,
  normalizeLancamento,
  toBairroSummary,
  toLancamentoSummary,
} from '../../core';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import {
  DEFAULT_BH_CENTER,
  buildGoogleMapsUrl,
  buildPinAriaLabel,
  computeSelectionPanOffsetY,
  createMapPinElement,
  filterMappableLaunches,
  formatCompactPricePin,
  scrollMapCardIntoView,
  scrollMapContainerIntoView,
} from './launch-map.helpers';

describe('launch-map.helpers and geo models', () => {
  describe('isValidGeoCoordinates', () => {
    it('accepts valid finite latitude/longitude pairs', () => {
      expect(isValidGeoCoordinates({ lat: -19.9612, lng: -43.9631 })).toBe(true);
      expect(isValidGeoCoordinates({ lat: 0, lng: 0 })).toBe(true);
    });

    it('rejects missing, non-finite, or out-of-range coordinates', () => {
      expect(isValidGeoCoordinates(undefined)).toBe(false);
      expect(isValidGeoCoordinates(null)).toBe(false);
      expect(isValidGeoCoordinates({ lat: Number.NaN, lng: -43.96 })).toBe(false);
      expect(isValidGeoCoordinates({ lat: -19.96, lng: Number.POSITIVE_INFINITY })).toBe(false);
      expect(isValidGeoCoordinates({ lat: 95, lng: -43.96 })).toBe(false);
      expect(isValidGeoCoordinates({ lat: -19.96, lng: -181 })).toBe(false);
    });
  });

  describe('static catalog geo coordinates and projections', () => {
    it('populates verified Belo Horizonte coordinates for all four static launches', () => {
      expect(LANCAMENTOS).toHaveLength(4);
      for (const launch of LANCAMENTOS) {
        expect(isValidGeoCoordinates(launch.geo)).toBe(true);
        expect(launch.geo!.lat).toBeGreaterThan(-20.1);
        expect(launch.geo!.lat).toBeLessThan(-19.7);
        expect(launch.geo!.lng).toBeGreaterThan(-44.15);
        expect(launch.geo!.lng).toBeLessThan(-43.8);
      }
    });

    it('preserves geo in toLancamentoSummary and normalizeLancamento', () => {
      const prime = LANCAMENTOS[0]!;
      const summary = toLancamentoSummary(prime);
      expect(summary.geo).toEqual(prime.geo);

      const normalized = normalizeLancamento('prime-view', {
        ...prime,
        geo: { lat: -19.9612, lng: -43.9631 },
      });
      expect(normalized.geo).toEqual({ lat: -19.9612, lng: -43.9631 });

      const normalizedInvalid = normalizeLancamento('no-geo', {
        ...prime,
        geo: { lat: 'invalid', lng: -43.96 },
      });
      expect(normalizedInvalid.geo).toBeUndefined();
    });

    it('preserves geo in toBairroSummary and normalizeBairro', () => {
      for (const bairro of BAIRROS_BH) {
        expect(isValidGeoCoordinates(bairro.geo)).toBe(true);
        expect(toBairroSummary(bairro).geo).toEqual(bairro.geo);
      }

      const estoril = BAIRROS_BH[0]!;
      const normalized = normalizeBairro('estoril', {
        ...estoril,
        geo: { lat: -19.9615, lng: -43.9645 },
      });
      expect(normalized.geo).toEqual({ lat: -19.9615, lng: -43.9645 });
    });
  });

  describe('formatCompactPricePin', () => {
    it('formats thousands cleanly matching Terraço price pins', () => {
      expect(formatCompactPricePin(484676)).toBe('R$ 484 mil');
      expect(formatCompactPricePin(596403)).toBe('R$ 596 mil');
      expect(formatCompactPricePin(451315)).toBe('R$ 451 mil');
      expect(formatCompactPricePin(298000)).toBe('R$ 298 mil');
    });

    it('formats millions and fallback values', () => {
      expect(formatCompactPricePin(1_000_000)).toBe('R$ 1 mi');
      expect(formatCompactPricePin(1_250_000)).toBe('R$ 1,25 mi');
      expect(formatCompactPricePin(undefined)).toBe('Sob consulta');
      expect(formatCompactPricePin(0)).toBe('Sob consulta');
    });
  });

  describe('buildPinAriaLabel & filterMappableLaunches', () => {
    it('includes launch name, neighborhood, and starting price in aria-label', () => {
      const prime = toLancamentoSummary(LANCAMENTOS[0]!);
      const label = buildPinAriaLabel(prime);
      expect(label).toContain('Prime View');
      expect(label).toContain('Estoril');
      expect(label).toContain('484.676');
    });

    it('omits launches without valid coordinates from mappable list', () => {
      const withGeo = toLancamentoSummary(LANCAMENTOS[0]!);
      const withoutGeo = { ...toLancamentoSummary(LANCAMENTOS[1]!), geo: undefined };
      const result = filterMappableLaunches([withGeo, withoutGeo]);
      expect(result).toHaveLength(1);
      expect(result[0]?.slug).toBe(withGeo.slug);
    });
  });

  describe('computeSelectionPanOffsetY', () => {
    it('pans by at least half the measured preview card height plus pin clearance', () => {
      expect(computeSelectionPanOffsetY(380, 100)).toBe(86);
      expect(computeSelectionPanOffsetY(380, 140)).toBe(106);
      expect(computeSelectionPanOffsetY(600, 112)).toBe(92);
    });

    it('clamps measured offset against the top guard on compact maps and handles zero map height', () => {
      expect(computeSelectionPanOffsetY(380, 240)).toBe(134);
      expect(computeSelectionPanOffsetY(0, 120)).toBe(96);
    });

    it('falls back to map-height estimate when preview card height is omitted or zero', () => {
      expect(computeSelectionPanOffsetY(340)).toBe(68);
      expect(computeSelectionPanOffsetY(400, 0)).toBe(80);
      expect(computeSelectionPanOffsetY(600)).toBe(104);
    });
  });

  describe('createMapPinElement', () => {
    it('renders pill and aria-hidden downward pointer tail in both interactive and single modes', () => {
      const prime = filterMappableLaunches([toLancamentoSummary(LANCAMENTOS[0]!)])[0]!;
      const onSelect = vi.fn();
      const onHover = vi.fn();

      const interactivePin = createMapPinElement(prime, false, { onSelect, onHover });
      expect(interactivePin.tagName).toBe('BUTTON');
      expect(interactivePin.querySelector('.terraco-map-pin-pill')?.textContent).toBe('R$ 484 mil');
      const interactiveTail = interactivePin.querySelector('.terraco-map-pin-tail');
      expect(interactiveTail).toBeTruthy();
      expect(interactiveTail?.getAttribute('aria-hidden')).toBe('true');

      const staticPin = createMapPinElement(prime, true, { onSelect, onHover });
      expect(staticPin.tagName).toBe('SPAN');
      expect(staticPin.querySelector('.terraco-map-pin-pill')?.textContent).toBe(prime.nome);
      const staticTail = staticPin.querySelector('.terraco-map-pin-tail');
      expect(staticTail).toBeTruthy();
      expect(staticTail?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  describe('buildGoogleMapsUrl', () => {
    it('encodes valid lat,lng coordinates into the Google Maps search URL', () => {
      expect(buildGoogleMapsUrl({ lat: -19.9612, lng: -43.9631 })).toBe(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('-19.9612,-43.9631')}`,
      );
    });

    it('falls back to a provided address query when coordinates are missing or invalid', () => {
      expect(buildGoogleMapsUrl(undefined, 'Rua das Flores, Estoril, Belo Horizonte - MG')).toBe(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Rua das Flores, Estoril, Belo Horizonte - MG')}`,
      );
    });

    it('falls back to DEFAULT_BH_CENTER when both coordinates and query are absent', () => {
      expect(buildGoogleMapsUrl(null, '   ')).toBe(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${DEFAULT_BH_CENTER.lat},${DEFAULT_BH_CENTER.lng}`)}`,
      );
    });
  });

  describe('scrollMapCardIntoView', () => {
    it('centers the card horizontally inside the mobile rail without calling scrollIntoView', () => {
      const rail = document.createElement('div');
      rail.setAttribute('data-testid', 'map-launch-list');
      const card = document.createElement('article');
      card.setAttribute('data-map-card-slug', 'prime-view');
      rail.appendChild(card);
      document.body.appendChild(rail);

      try {
        Object.defineProperty(rail, 'scrollWidth', { value: 1200, configurable: true });
        Object.defineProperty(rail, 'clientWidth', { value: 390, configurable: true });
        Object.defineProperty(rail, 'scrollLeft', { value: 0, configurable: true });
        rail.getBoundingClientRect = () =>
          ({ left: 0, width: 390, top: 0, right: 390, bottom: 300, height: 300 }) as DOMRect;
        card.getBoundingClientRect = () =>
          ({ left: 400, width: 320, top: 0, right: 720, bottom: 300, height: 300 }) as DOMRect;

        const scrollToSpy = vi.fn();
        const scrollIntoViewSpy = vi.fn();
        rail.scrollTo = scrollToSpy;
        card.scrollIntoView = scrollIntoViewSpy;

        const originalMatchMedia = window.matchMedia;
        Object.defineProperty(window, 'matchMedia', {
          value: vi.fn().mockReturnValue({ matches: false }),
          configurable: true,
        });

        try {
          scrollMapCardIntoView(document, 'prime-view');
          expect(scrollToSpy).toHaveBeenCalledWith({ left: 365, behavior: 'smooth' });
          expect(scrollIntoViewSpy).not.toHaveBeenCalled();

          // Honors prefers-reduced-motion: reduce
          Object.defineProperty(window, 'matchMedia', {
            value: vi.fn().mockReturnValue({ matches: true }),
            configurable: true,
          });
          scrollMapCardIntoView(document, 'prime-view');
          expect(scrollToSpy).toHaveBeenLastCalledWith({ left: 365, behavior: 'auto' });
        } finally {
          Object.defineProperty(window, 'matchMedia', {
            value: originalMatchMedia,
            configurable: true,
          });
        }
      } finally {
        rail.remove();
      }
    });

    it('scrolls only inside the vertical list container on desktop without calling scrollIntoView', () => {
      const list = document.createElement('div');
      list.setAttribute('data-testid', 'map-launch-list');
      list.style.overflowY = 'auto';
      const card = document.createElement('article');
      card.setAttribute('data-map-card-slug', 'upside-square');
      list.appendChild(card);
      document.body.appendChild(list);

      try {
        Object.defineProperty(list, 'scrollWidth', { value: 500, configurable: true });
        Object.defineProperty(list, 'clientWidth', { value: 500, configurable: true });
        Object.defineProperty(list, 'scrollHeight', { value: 1200, configurable: true });
        Object.defineProperty(list, 'clientHeight', { value: 600, configurable: true });
        Object.defineProperty(list, 'scrollTop', { value: 0, writable: true, configurable: true });
        list.getBoundingClientRect = () =>
          ({ left: 0, width: 500, top: 100, right: 500, bottom: 700, height: 600 }) as DOMRect;
        card.getBoundingClientRect = () =>
          ({ left: 0, width: 500, top: 800, right: 500, bottom: 1000, height: 200 }) as DOMRect;

        const scrollToSpy = vi.fn();
        const scrollIntoViewSpy = vi.fn();
        list.scrollTo = scrollToSpy;
        card.scrollIntoView = scrollIntoViewSpy;

        const originalMatchMedia = window.matchMedia;
        Object.defineProperty(window, 'matchMedia', {
          value: vi.fn().mockReturnValue({ matches: false }),
          configurable: true,
        });

        try {
          scrollMapCardIntoView(document, 'upside-square');
          expect(scrollToSpy).toHaveBeenCalledWith({ top: 500, behavior: 'smooth' });
          expect(scrollIntoViewSpy).not.toHaveBeenCalled();

          // Honors prefers-reduced-motion: reduce
          Object.defineProperty(window, 'matchMedia', {
            value: vi.fn().mockReturnValue({ matches: true }),
            configurable: true,
          });
          scrollMapCardIntoView(document, 'upside-square');
          expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 500, behavior: 'auto' });
        } finally {
          Object.defineProperty(window, 'matchMedia', {
            value: originalMatchMedia,
            configurable: true,
          });
        }
      } finally {
        list.remove();
      }
    });

    it('does not scroll the document viewport when map-launch-list has no inner scrollable overflow', () => {
      const list = document.createElement('div');
      list.setAttribute('data-testid', 'map-launch-list');
      list.style.overflowX = 'visible';
      list.style.overflowY = 'visible';
      const card = document.createElement('article');
      card.setAttribute('data-map-card-slug', 'brumadinho-165');
      list.appendChild(card);
      document.body.appendChild(list);

      try {
        Object.defineProperty(list, 'scrollWidth', { value: 390, configurable: true });
        Object.defineProperty(list, 'clientWidth', { value: 390, configurable: true });
        Object.defineProperty(list, 'scrollHeight', { value: 1200, configurable: true });
        Object.defineProperty(list, 'clientHeight', { value: 1200, configurable: true });

        const scrollToSpy = vi.fn();
        const scrollIntoViewSpy = vi.fn();
        list.scrollTo = scrollToSpy;
        card.scrollIntoView = scrollIntoViewSpy;

        scrollMapCardIntoView(document, 'brumadinho-165');
        expect(scrollToSpy).not.toHaveBeenCalled();
        expect(scrollIntoViewSpy).not.toHaveBeenCalled();
      } finally {
        list.remove();
      }
    });
  });

  describe('scrollMapContainerIntoView', () => {
    it('scrolls the map container into view on mobile when partially or fully off-screen and honors reduced motion', () => {
      const mapContainer = document.createElement('div');
      mapContainer.setAttribute('data-testid', 'launch-map-container');
      document.body.appendChild(mapContainer);

      const originalInnerWidth = window.innerWidth;
      const originalInnerHeight = window.innerHeight;
      const originalMatchMedia = window.matchMedia;

      try {
        Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
        Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
        Object.defineProperty(window, 'matchMedia', {
          value: vi.fn().mockReturnValue({ matches: false }),
          configurable: true,
        });

        const scrollIntoViewSpy = vi.fn();
        mapContainer.scrollIntoView = scrollIntoViewSpy;
        mapContainer.getBoundingClientRect = () =>
          ({ top: -400, bottom: -60, left: 0, right: 390, width: 390, height: 340 }) as DOMRect;

        scrollMapContainerIntoView(document);
        expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });

        // Honors prefers-reduced-motion: reduce
        Object.defineProperty(window, 'matchMedia', {
          value: vi.fn().mockReturnValue({ matches: true }),
          configurable: true,
        });
        scrollMapContainerIntoView(document);
        expect(scrollIntoViewSpy).toHaveBeenLastCalledWith({ behavior: 'auto', block: 'center' });

        // Does not scroll when already fully visible in viewport
        scrollIntoViewSpy.mockClear();
        mapContainer.getBoundingClientRect = () =>
          ({ top: 120, bottom: 460, left: 0, right: 390, width: 390, height: 340 }) as DOMRect;
        scrollMapContainerIntoView(document);
        expect(scrollIntoViewSpy).not.toHaveBeenCalled();

        // Does not scroll on desktop split-view viewports (>= 1024px)
        Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
        mapContainer.getBoundingClientRect = () =>
          ({ top: -200, bottom: 400, left: 0, right: 640, width: 640, height: 600 }) as DOMRect;
        scrollMapContainerIntoView(document);
        expect(scrollIntoViewSpy).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(window, 'innerWidth', {
          value: originalInnerWidth,
          configurable: true,
        });
        Object.defineProperty(window, 'innerHeight', {
          value: originalInnerHeight,
          configurable: true,
        });
        Object.defineProperty(window, 'matchMedia', {
          value: originalMatchMedia,
          configurable: true,
        });
        mapContainer.remove();
      }
    });
  });
});
