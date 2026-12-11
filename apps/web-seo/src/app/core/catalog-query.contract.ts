/**
 * Shared, framework-agnostic query contract for `/lancamentos`.
 *
 * Pure TypeScript only (zero Angular, DOM, or Express imports) so both Node SSR
 * middleware and browser bundles share a single source of truth for allowed
 * query keys, noindex keys, and bounded preset allowlists.
 */

export const CATALOG_EXPLORER_QUERY_KEYS = [
  'q',
  'bairro',
  'tipologia',
  'objetivo',
  'visao',
  'precoMax',
  'metragemMin',
  'vagas',
  'entrega',
  'ordenar',
] as const;

export type CatalogExplorerQueryKey = (typeof CATALOG_EXPLORER_QUERY_KEYS)[number];

export const LEGACY_CATALOG_COMPARISON_QUERY_KEY = 'comparar' as const;

export const CATALOG_NOINDEX_QUERY_KEYS = [
  ...CATALOG_EXPLORER_QUERY_KEYS,
  LEGACY_CATALOG_COMPARISON_QUERY_KEY,
] as const;

export type CatalogNoindexQueryKey = (typeof CATALOG_NOINDEX_QUERY_KEYS)[number];

export const CATALOG_VIEW_MODE_VALUES = ['lista', 'mapa'] as const;
export type ExplorerViewMode = (typeof CATALOG_VIEW_MODE_VALUES)[number];
export const DEFAULT_CATALOG_VIEW_MODE: ExplorerViewMode = 'lista';
export const VALID_VIEW_MODE_VALUES: ReadonlySet<string> = new Set<string>(
  CATALOG_VIEW_MODE_VALUES,
);

export const CATALOG_PRICE_MAX_VALUES = [350_000, 500_000, 700_000, 1_000_000] as const;
export const VALID_PRICE_MAX: ReadonlySet<number> = new Set<number>(CATALOG_PRICE_MAX_VALUES);

export const CATALOG_AREA_MIN_VALUES = [30, 45, 50, 70, 100] as const;
export const VALID_AREA_MIN: ReadonlySet<number> = new Set<number>(CATALOG_AREA_MIN_VALUES);

export const CATALOG_PARKING_VALUES = [
  'todas',
  'com-vaga',
  'com-vaga-ou-opcional',
  '2-ou-mais',
] as const;
export type CatalogParkingValue = (typeof CATALOG_PARKING_VALUES)[number];
export const DEFAULT_CATALOG_PARKING: CatalogParkingValue = 'todas';
export const VALID_PARKING_VALUES: ReadonlySet<string> = new Set<string>(CATALOG_PARKING_VALUES);

export const CATALOG_DELIVERY_YEAR_VALUES = [2028, 2029, 2030] as const;
export const VALID_DELIVERY_YEARS: ReadonlySet<number> = new Set<number>(
  CATALOG_DELIVERY_YEAR_VALUES,
);

export const CATALOG_SORT_VALUES = [
  'relevancia',
  'menor-preco',
  'maior-preco',
  'maior-metragem',
  'entrega-proxima',
] as const;
export type CatalogSortValue = (typeof CATALOG_SORT_VALUES)[number];
export const DEFAULT_CATALOG_SORT: CatalogSortValue = 'relevancia';
export const VALID_SORT_VALUES: ReadonlySet<string> = new Set<string>(CATALOG_SORT_VALUES);

export function parseAllowedCatalogInteger(
  raw: string | null | undefined,
  allowed: ReadonlySet<number>,
): number | null {
  const trimmed = (raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return allowed.has(parsed) ? parsed : null;
}

export function normalizeCatalogViewMode(raw: string | null | undefined): ExplorerViewMode {
  return (raw ?? '').trim().toLowerCase() === 'mapa' ? 'mapa' : DEFAULT_CATALOG_VIEW_MODE;
}

/**
 * Validates and canonicalizes bounded catalog query parameters for SSR URL
 * normalization. Invalid or default values (`visao=lista`, `vagas=todas`,
 * `ordenar=relevancia`, or unlisted numeric presets) return `null` so they are
 * stripped before Angular SSR renders.
 */
export function normalizeBoundedCatalogQueryValue(
  key: CatalogExplorerQueryKey,
  cleanedValue: string,
): string | null {
  if (!cleanedValue) {
    return null;
  }

  switch (key) {
    case 'visao':
      return normalizeCatalogViewMode(cleanedValue) === 'mapa' ? 'mapa' : null;
    case 'precoMax': {
      const parsed = parseAllowedCatalogInteger(cleanedValue, VALID_PRICE_MAX);
      return parsed !== null ? String(parsed) : null;
    }
    case 'metragemMin': {
      const parsed = parseAllowedCatalogInteger(cleanedValue, VALID_AREA_MIN);
      return parsed !== null ? String(parsed) : null;
    }
    case 'vagas': {
      const normalized = cleanedValue.toLowerCase();
      return normalized !== DEFAULT_CATALOG_PARKING && VALID_PARKING_VALUES.has(normalized)
        ? normalized
        : null;
    }
    case 'entrega': {
      const parsed = parseAllowedCatalogInteger(cleanedValue, VALID_DELIVERY_YEARS);
      return parsed !== null ? String(parsed) : null;
    }
    case 'ordenar': {
      const normalized = cleanedValue.toLowerCase();
      return normalized !== DEFAULT_CATALOG_SORT && VALID_SORT_VALUES.has(normalized)
        ? normalized
        : null;
    }
    case 'q':
    case 'bairro':
    case 'tipologia':
    case 'objetivo':
      return cleanedValue;
  }
}
