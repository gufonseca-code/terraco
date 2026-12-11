const PT_BR_THOUSANDS_PATTERN = /^\d{1,3}(?:\.\d{3})+$/;
const PLAIN_DIGITS_PATTERN = /^\d+$/;
const SINGLE_THOUSANDS_GROUP_PATTERN = /^\d{1,3}\.\d{3}$/;
const UNAMBIGUOUS_DOT_DECIMAL_PATTERN = /^\d+\.\d{0,2}$/;
const SIMPLE_DOT_DECIMAL_PATTERN = /^\d+(?:\.\d*)?$/;

function parseFiniteNonNegative(normalized: string): number | null {
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Parses a pt-BR or en-US non-negative decimal string (e.g. "10,5%", "9.99", "0.105", "1.234,56")
 * into a finite number. Returns `null` for negative, empty, or non-numeric inputs.
 */
export function parsePtBrDecimal(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/%/g, '').replace(/\s+/g, '');
  if (!cleaned || /[^0-9.,]/.test(cleaned)) {
    return null;
  }

  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length !== 2) return null;
    const [rawInt = '', rawFrac = ''] = parts;
    if (!rawInt || rawFrac.includes('.')) return null;

    const intValid = rawInt.includes('.')
      ? PT_BR_THOUSANDS_PATTERN.test(rawInt)
      : PLAIN_DIGITS_PATTERN.test(rawInt);
    if (!intValid || (rawFrac && !PLAIN_DIGITS_PATTERN.test(rawFrac))) {
      return null;
    }

    const intDigits = rawInt.replace(/\./g, '');
    const normalized = rawFrac ? `${intDigits}.${rawFrac}` : intDigits;
    return parseFiniteNonNegative(normalized);
  }

  if (!SIMPLE_DOT_DECIMAL_PATTERN.test(cleaned)) {
    return null;
  }

  return parseFiniteNonNegative(cleaned);
}

/**
 * Parses a BRL currency input string (e.g. "R$ 500.000,00", "R$ 484.676,50", "895.839",
 * "1.250.000", "35.000,", or "35000.50") into a rounded non-negative integer amount in reais.
 * Returns `null` for negative, empty, or non-numeric inputs.
 */
export function parseBrlCurrency(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned || /[^0-9.,]/.test(cleaned)) {
    return null;
  }

  if (cleaned.includes(',')) {
    const parsed = parsePtBrDecimal(cleaned);
    return parsed === null ? null : Math.round(parsed);
  }

  if (cleaned.includes('.')) {
    if (PT_BR_THOUSANDS_PATTERN.test(cleaned) || SINGLE_THOUSANDS_GROUP_PATTERN.test(cleaned)) {
      const digits = cleaned.replace(/\./g, '');
      const parsed = Number.parseInt(digits, 10);
      return Number.isFinite(parsed) ? parsed : null;
    }

    if (UNAMBIGUOUS_DOT_DECIMAL_PATTERN.test(cleaned)) {
      const parsed = parseFiniteNonNegative(cleaned);
      return parsed === null ? null : Math.round(parsed);
    }

    return null;
  }

  if (!PLAIN_DIGITS_PATTERN.test(cleaned)) {
    return null;
  }

  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses a financing term input string (e.g. "25", "30 anos", "25,5", "25.5 anos", "25,")
 * into a rounded non-negative integer number of years.
 * Returns `null` for negative, empty, or non-numeric inputs.
 */
export function parseTermYearsInput(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const stripped = raw
    .trim()
    .replace(/\s*anos?$/i, '')
    .trim();
  if (!stripped || stripped.includes('%')) {
    return null;
  }

  const parsed = parsePtBrDecimal(stripped);
  return parsed === null ? null : Math.round(parsed);
}
