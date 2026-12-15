import { normalizeSearchText } from './format.utils';

export const ANY_REGION_OPTION = 'Qualquer região' as const;

export const GUIDED_TIPOLOGIA_OPTIONS = [
  'Studio ou 1 quarto',
  '2 quartos com suíte',
  'Garden ou cobertura',
] as const;

export type GuidedTipologiaOption = (typeof GUIDED_TIPOLOGIA_OPTIONS)[number];

export const SINGLE_TIPOLOGIA_OPTIONS = [
  'Studio',
  '1 quarto',
  '2 quartos',
  'Garden',
  'Cobertura',
] as const;

export type SingleTipologiaOption = (typeof SINGLE_TIPOLOGIA_OPTIONS)[number];

export const CATALOG_TIPOLOGIA_FILTERS = ['Todas', ...SINGLE_TIPOLOGIA_OPTIONS] as const;

export type CatalogTipologiaFilter = (typeof CATALOG_TIPOLOGIA_FILTERS)[number];
export type SupportedTipologiaFilter = CatalogTipologiaFilter | GuidedTipologiaOption;

export interface TipologiaTaxonomyEntry {
  readonly label: GuidedTipologiaOption | SingleTipologiaOption;
  readonly keywords: readonly string[];
  readonly aliases?: readonly string[];
}

export const TIPOLOGIA_TAXONOMY: readonly TipologiaTaxonomyEntry[] = [
  {
    label: 'Studio ou 1 quarto',
    keywords: ['studio', '1 quarto'],
  },
  {
    label: '2 quartos com suíte',
    keywords: ['2 quartos', '2 suites'],
  },
  {
    label: 'Garden ou cobertura',
    keywords: ['garden', 'cobertura'],
  },
  {
    label: 'Studio',
    keywords: ['studio'],
  },
  {
    label: '1 quarto',
    keywords: ['1 quarto'],
  },
  {
    label: '2 quartos',
    keywords: ['2 quartos', '2 suites'],
    aliases: ['2 suites'],
  },
  {
    label: 'Garden',
    keywords: ['garden'],
  },
  {
    label: 'Cobertura',
    keywords: ['cobertura'],
  },
];

const CANONICAL_LABEL_BY_KEY = new Map<string, SupportedTipologiaFilter>();
const KEYWORDS_BY_KEY = new Map<string, readonly string[]>();

CANONICAL_LABEL_BY_KEY.set('todas', 'Todas');

for (const entry of TIPOLOGIA_TAXONOMY) {
  const normalizedLabel = normalizeSearchText(entry.label);
  const normalizedKeywords = entry.keywords.map((keyword) => normalizeSearchText(keyword));

  CANONICAL_LABEL_BY_KEY.set(normalizedLabel, entry.label);
  KEYWORDS_BY_KEY.set(normalizedLabel, normalizedKeywords);

  for (const alias of entry.aliases ?? []) {
    const normalizedAlias = normalizeSearchText(alias);
    if (!KEYWORDS_BY_KEY.has(normalizedAlias)) {
      KEYWORDS_BY_KEY.set(normalizedAlias, normalizedKeywords);
    }
  }
}

/**
 * Resolves a raw tipologia query parameter to its canonical display label when known,
 * or returns `'Todas'` when empty. Unknown non-empty values are preserved trimmed.
 */
export function resolveCanonicalTipologiaFilter(rawValue: string | null | undefined): string {
  const trimmed = (rawValue ?? '').trim();
  if (!trimmed) {
    return 'Todas';
  }
  const normalized = normalizeSearchText(trimmed);
  return CANONICAL_LABEL_BY_KEY.get(normalized) ?? trimmed;
}

/**
 * Returns the normalized OR keywords used to match a tipologia filter value.
 * Returns an empty array when no typology filter is active (`''` or `'Todas'`).
 */
export function getTipologiaKeywords(tipologiaFilter: string): readonly string[] {
  const normalized = normalizeSearchText(tipologiaFilter);
  if (!normalized || normalized === 'todas') {
    return [];
  }
  return KEYWORDS_BY_KEY.get(normalized) ?? [normalized];
}

/**
 * Evaluates whether a launch's searchable typology text matches the given typology filter
 * using OR logic across the shared taxonomy keywords.
 */
export function matchesTipologiaFilter(haystack: string, tipologiaFilter: string): boolean {
  const keywords = getTipologiaKeywords(tipologiaFilter);
  if (keywords.length === 0) {
    return true;
  }
  const normalizedHaystack = normalizeSearchText(haystack);
  return keywords.some((keyword) => normalizedHaystack.includes(keyword));
}
