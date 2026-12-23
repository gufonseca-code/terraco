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

interface TipologiaTaxonomyEntry {
  readonly label: GuidedTipologiaOption | SingleTipologiaOption;
  readonly keywords: readonly string[];
  readonly singleTipologias: readonly SingleTipologiaOption[];
  readonly aliases?: readonly string[];
}

const TIPOLOGIA_TAXONOMY: readonly TipologiaTaxonomyEntry[] = [
  {
    label: 'Studio ou 1 quarto',
    keywords: ['studio', '1 quarto'],
    singleTipologias: ['Studio', '1 quarto'],
  },
  {
    label: '2 quartos com suíte',
    keywords: ['2 quartos', '2 suites'],
    singleTipologias: ['2 quartos'],
  },
  {
    label: 'Garden ou cobertura',
    keywords: ['garden', 'cobertura'],
    singleTipologias: ['Garden', 'Cobertura'],
  },
  {
    label: 'Studio',
    keywords: ['studio'],
    singleTipologias: ['Studio'],
  },
  {
    label: '1 quarto',
    keywords: ['1 quarto'],
    singleTipologias: ['1 quarto'],
  },
  {
    label: '2 quartos',
    keywords: ['2 quartos', '2 suites'],
    singleTipologias: ['2 quartos'],
    aliases: ['2 suites'],
  },
  {
    label: 'Garden',
    keywords: ['garden'],
    singleTipologias: ['Garden'],
  },
  {
    label: 'Cobertura',
    keywords: ['cobertura'],
    singleTipologias: ['Cobertura'],
  },
];

const CANONICAL_LABEL_BY_KEY = new Map<string, SupportedTipologiaFilter>();
const KEYWORDS_BY_KEY = new Map<string, readonly string[]>();
const SINGLE_TIPOLOGIAS_BY_KEY = new Map<string, readonly SingleTipologiaOption[]>();

CANONICAL_LABEL_BY_KEY.set('todas', 'Todas');

for (const entry of TIPOLOGIA_TAXONOMY) {
  const normalizedLabel = normalizeSearchText(entry.label);
  const normalizedKeywords = entry.keywords.map((keyword) => normalizeSearchText(keyword));

  CANONICAL_LABEL_BY_KEY.set(normalizedLabel, entry.label);
  KEYWORDS_BY_KEY.set(normalizedLabel, normalizedKeywords);
  SINGLE_TIPOLOGIAS_BY_KEY.set(normalizedLabel, entry.singleTipologias);

  for (const alias of entry.aliases ?? []) {
    const normalizedAlias = normalizeSearchText(alias);
    if (!CANONICAL_LABEL_BY_KEY.has(normalizedAlias)) {
      CANONICAL_LABEL_BY_KEY.set(normalizedAlias, entry.label);
    }
    if (!KEYWORDS_BY_KEY.has(normalizedAlias)) {
      KEYWORDS_BY_KEY.set(normalizedAlias, normalizedKeywords);
    }
    if (!SINGLE_TIPOLOGIAS_BY_KEY.has(normalizedAlias)) {
      SINGLE_TIPOLOGIAS_BY_KEY.set(normalizedAlias, entry.singleTipologias);
    }
  }
}

const ONE_BEDROOM_RANGE_PATTERN = /\b1\s*(?:e|a|ou)\s*\d+\s*quartos?\b/;

/**
 * Extracts canonical single typology options present in a text snippet (such as floor-plan
 * metadata or fallback summary fields).
 */
export function deriveTipologiasFromText(text: string): SingleTipologiaOption[] {
  const normalizedText = normalizeSearchText(text);
  if (!normalizedText) {
    return [];
  }

  const matched: SingleTipologiaOption[] = [];
  for (const option of SINGLE_TIPOLOGIA_OPTIONS) {
    const keywords = KEYWORDS_BY_KEY.get(normalizeSearchText(option)) ?? [];
    const hasDirectMatch = keywords.some((keyword) => normalizedText.includes(keyword));
    const hasOneBedroomRange =
      option === '1 quarto' && ONE_BEDROOM_RANGE_PATTERN.test(normalizedText);
    if (hasDirectMatch || hasOneBedroomRange) {
      matched.push(option);
    }
  }
  return matched;
}

/**
 * Resolves a raw search or query value to its canonical typology filter label when it matches
 * a known canonical typology or alias (excluding `'Todas'`), or returns `null` otherwise.
 */
export function resolveKnownTipologia(
  rawValue: string | null | undefined,
): GuidedTipologiaOption | SingleTipologiaOption | null {
  const normalized = normalizeSearchText(rawValue ?? '');
  if (!normalized || normalized === 'todas') {
    return null;
  }
  const canonical = CANONICAL_LABEL_BY_KEY.get(normalized);
  return canonical && canonical !== 'Todas' ? canonical : null;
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
 * Evaluates whether a launch matches the given typology filter.
 * When `availableTipologias` is provided and non-empty, known taxonomy filters are evaluated
 * directly against that structured set; otherwise falls back to text matching on `haystack`.
 */
export function matchesTipologiaFilter(
  haystack: string,
  tipologiaFilter: string,
  availableTipologias?: readonly string[],
): boolean {
  const normalizedFilter = normalizeSearchText(tipologiaFilter);
  if (!normalizedFilter || normalizedFilter === 'todas') {
    return true;
  }

  const targetSingleTipologias = SINGLE_TIPOLOGIAS_BY_KEY.get(normalizedFilter);

  if (availableTipologias && availableTipologias.length > 0) {
    const normalizedAvailable = new Set(
      availableTipologias.map((tipologia) => normalizeSearchText(tipologia)).filter(Boolean),
    );
    if (targetSingleTipologias) {
      return targetSingleTipologias.some((target) =>
        normalizedAvailable.has(normalizeSearchText(target)),
      );
    }
    if (normalizedAvailable.has(normalizedFilter)) {
      return true;
    }
  }

  const keywords = getTipologiaKeywords(tipologiaFilter);
  if (keywords.length === 0) {
    return true;
  }
  const normalizedHaystack = normalizeSearchText(haystack);
  if (keywords.some((keyword) => normalizedHaystack.includes(keyword))) {
    return true;
  }
  return Boolean(
    targetSingleTipologias?.includes('1 quarto') &&
    ONE_BEDROOM_RANGE_PATTERN.test(normalizedHaystack),
  );
}
