import { formatCurrencyBRL, type LaunchFloorPlan } from '../../core';

export interface PricePreset {
  readonly label: string;
  readonly value: number;
}

type PricedFloorPlan = LaunchFloorPlan & { readonly precoAPartirDe: number };

const ADAPTIVE_STEP_CANDIDATES = [
  1_000, 2_000, 2_500, 5_000, 6_000, 7_500, 10_000, 12_500, 15_000, 20_000, 25_000, 35_000, 50_000,
  100_000,
] as const;

export const MAX_ADAPTIVE_SLIDER_STEPS = 60;

/**
 * Computes a clean BRL step increment so the range slider never exceeds `maxSteps`
 * (targeting 40–60 coarse steps for thumb-friendly mobile dragging).
 */
export function computeAdaptiveSliderStep(
  min: number,
  max: number,
  maxSteps = MAX_ADAPTIVE_SLIDER_STEPS,
): number {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return 1_000;
  }
  const span = max - min;
  const safeMaxSteps = Math.max(1, maxSteps);
  for (const candidate of ADAPTIVE_STEP_CANDIDATES) {
    if (Math.ceil(span / candidate) <= safeMaxSteps) {
      return candidate;
    }
  }
  return Math.ceil(span / safeMaxSteps / 1_000) * 1_000;
}

/**
 * Parses a BRL currency input string (e.g. "R$ 895.839", "500.000,00", or "895839") into an integer amount.
 */
export function parseCurrencyDigits(raw: string): number | null {
  const trimmed = raw.trim();
  const commaDecimalMatch = /^(.*),(\d{0,2})$/.exec(trimmed);
  if (commaDecimalMatch) {
    const integerDigits = (commaDecimalMatch[1] ?? '').replace(/\D+/g, '');
    const fractionDigits = commaDecimalMatch[2] ?? '';
    if (!integerDigits && !fractionDigits) {
      return null;
    }
    const integerPart = integerDigits ? Number.parseInt(integerDigits, 10) : 0;
    if (!Number.isFinite(integerPart)) {
      return null;
    }
    if (!fractionDigits) {
      return integerPart;
    }
    const fractionValue = Number.parseFloat(`0.${fractionDigits}`);
    return Math.round(integerPart + fractionValue);
  }

  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats a BRL value compactly for preset chips (e.g. "R$ 596 mil", "R$ 1,10 mi").
 */
export function formatCompactPresetPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return formatCurrencyBRL(0);
  }
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    const formatted = millions.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `R$ ${formatted} mi`;
  }
  if (value >= 1_000) {
    const roundedThousands = Math.round(value / 1_000);
    return `R$ ${roundedThousands.toLocaleString('pt-BR')} mil`;
  }
  return formatCurrencyBRL(value);
}

function extractShortTypologyLabel(titulo: string): string {
  if (/high\s+garden/i.test(titulo)) return 'High Garden';
  if (/cobertura/i.test(titulo)) return 'Cobertura';
  if (/2\s*su[ií]tes?/i.test(titulo)) return '2 suítes';
  if (/1\s*su[ií]te/i.test(titulo)) return '1 suíte';
  if (/3\s*quartos?/i.test(titulo)) return '3 quartos';
  if (/2\s*quartos?/i.test(titulo)) return '2 quartos';
  if (/1\s*quarto/i.test(titulo)) return '1 quarto';
  if (/studio/i.test(titulo)) return 'Studio';
  const stripped = titulo.replace(/\s*\d+(?:[.,]\d+)?\s*m².*$/i, '').trim();
  return stripped || titulo.trim();
}

/**
 * Builds quick unit or tier preset chips from floor plan prices (`precoAPartirDe`),
 * falling back to 4 evenly-spaced range quartiles when floor plan prices are absent.
 */
export function buildPricePresets(
  plantas: readonly LaunchFloorPlan[] | undefined,
  min: number,
  max: number,
): PricePreset[] {
  const pricedPlans = (plantas ?? [])
    .filter(
      (planta): planta is PricedFloorPlan =>
        typeof planta.precoAPartirDe === 'number' &&
        Number.isFinite(planta.precoAPartirDe) &&
        planta.precoAPartirDe >= min &&
        planta.precoAPartirDe <= max,
    )
    .sort((a, b) => a.precoAPartirDe - b.precoAPartirDe);

  const uniqueByPrice: PricedFloorPlan[] = [];
  const seenPrices = new Set<number>();
  for (const plan of pricedPlans) {
    if (!seenPrices.has(plan.precoAPartirDe)) {
      seenPrices.add(plan.precoAPartirDe);
      uniqueByPrice.push(plan);
    }
  }

  if (uniqueByPrice.length > 0) {
    if (uniqueByPrice.length <= 4) {
      return uniqueByPrice.map((plan) => ({
        label: `${extractShortTypologyLabel(plan.titulo)} · ${formatCompactPresetPrice(plan.precoAPartirDe)}`,
        value: plan.precoAPartirDe,
      }));
    }

    const families = new Map<string, PricedFloorPlan[]>();
    for (const plan of uniqueByPrice) {
      const family = extractShortTypologyLabel(plan.titulo);
      const list = families.get(family) ?? [];
      list.push(plan);
      families.set(family, list);
    }

    const familyEntries = Array.from(families.entries());
    const selected: PricePreset[] = [];
    for (let idx = 0; idx < familyEntries.length; idx += 1) {
      const entry = familyEntries[idx];
      if (!entry) continue;
      const [family, plans] = entry;
      const chosen = idx === familyEntries.length - 1 ? plans[plans.length - 1] : plans[0];
      if (!chosen) continue;
      selected.push({
        label: `${family} · ${formatCompactPresetPrice(chosen.precoAPartirDe)}`,
        value: chosen.precoAPartirDe,
      });
    }

    if (selected.length <= 4) {
      return selected;
    }
    const last = selected[selected.length - 1];
    return [...selected.slice(0, 3), ...(last ? [last] : [])];
  }

  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return [{ label: formatCompactPresetPrice(min), value: min }];
  }

  const span = max - min;
  const rawQuartiles = [
    min,
    Math.round((min + span / 3) / 1_000) * 1_000,
    Math.round((min + (span * 2) / 3) / 1_000) * 1_000,
    max,
  ];
  const uniqueQuartiles = Array.from(new Set(rawQuartiles)).sort((a, b) => a - b);
  return uniqueQuartiles.map((val) => ({
    label: formatCompactPresetPrice(val),
    value: val,
  }));
}
