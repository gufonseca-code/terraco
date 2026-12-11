import {
  type Lancamento,
  formatCurrencyBRL,
  formatPriceOrConsult,
  normalizeSearchText,
} from '../../core';

export type ComparisonRowKey =
  | 'estagio'
  | 'quartos'
  | 'metragem'
  | 'tipologias'
  | 'vagas'
  | 'entrega'
  | 'preco'
  | 'precoMetroQuadrado'
  | 'entradaMinima'
  | 'construtora'
  | 'condicoesEspeciais'
  | 'diferenciais';

function parseMinArea(metragem: string | null | undefined): number | null {
  if (!metragem) {
    return null;
  }
  const matches = metragem.match(/\d+(?:[.,]\d+)?/g);
  if (!matches || matches.length === 0) {
    return null;
  }
  const values = matches
    .map((token) => Number.parseFloat(token.replace(',', '.')))
    .filter((value) => Number.isFinite(value) && value > 0);
  return values.length > 0 ? Math.min(...values) : null;
}

export function getLaunchSpecialConditions(launch: Lancamento): readonly string[] {
  return Array.isArray(launch.condicoesEspeciais) ? launch.condicoesEspeciais : [];
}

export function getLaunchHighlights(launch: Lancamento): readonly string[] {
  return Array.isArray(launch.diferenciais) ? launch.diferenciais : [];
}

export function getLaunchMinimumDownPayment(launch: Lancamento): number | undefined {
  if (
    typeof launch.entradaMinima === 'number' &&
    Number.isFinite(launch.entradaMinima) &&
    launch.entradaMinima > 0
  ) {
    return launch.entradaMinima;
  }
  return undefined;
}

export function hasExplicitPricePerSqm(launch: Lancamento): boolean {
  return (
    typeof launch.precoMetroQuadrado === 'string' && launch.precoMetroQuadrado.trim().length > 0
  );
}

export function formatComparisonPricePerSqm(launch: Lancamento): string {
  if (typeof launch.precoMetroQuadrado === 'string') {
    const explicit = launch.precoMetroQuadrado.trim();
    if (explicit) {
      return explicit;
    }
  }

  const basePrice = launch.precoAPartirDe;
  if (typeof basePrice !== 'number' || !Number.isFinite(basePrice) || basePrice <= 0) {
    return 'Sob consulta';
  }

  const minArea = parseMinArea(launch.metragem);
  if (minArea === null || !Number.isFinite(minArea) || minArea <= 0) {
    return 'Sob consulta';
  }

  const computedPricePerSqm = basePrice / minArea;
  if (!Number.isFinite(computedPricePerSqm) || computedPricePerSqm <= 0) {
    return 'Sob consulta';
  }

  return `Aprox. ${formatCurrencyBRL(computedPricePerSqm)}/m²`;
}

export function formatComparisonValue(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : 'Sob consulta';
}

export function formatComparisonPrice(value: number | undefined): string {
  return formatPriceOrConsult(value);
}

export function hasDistinctComparisonValues(values: readonly string[]): boolean {
  if (values.length < 2) {
    return false;
  }
  const normalized = new Set(values.map((value) => normalizeSearchText(value)));
  return normalized.size > 1;
}

export function computeComparisonRowDifferences(
  items: readonly Lancamento[],
  hydrating: ReadonlySet<string>,
): Record<ComparisonRowKey, boolean> {
  if (items.length < 2) {
    return {
      estagio: false,
      quartos: false,
      metragem: false,
      tipologias: false,
      vagas: false,
      entrega: false,
      preco: false,
      precoMetroQuadrado: false,
      entradaMinima: false,
      construtora: false,
      condicoesEspeciais: false,
      diferenciais: false,
    };
  }

  const precoM2Differs =
    items.some((launch) => hydrating.has(launch.slug) && !hasExplicitPricePerSqm(launch)) ||
    hasDistinctComparisonValues(items.map((launch) => formatComparisonPricePerSqm(launch)));

  const entradaMinimaDiffers =
    items.some(
      (launch) => hydrating.has(launch.slug) && getLaunchMinimumDownPayment(launch) === undefined,
    ) ||
    hasDistinctComparisonValues(
      items.map((launch) => formatComparisonPrice(getLaunchMinimumDownPayment(launch))),
    );

  const condicoesDiffers =
    items.some(
      (launch) => hydrating.has(launch.slug) && getLaunchSpecialConditions(launch).length === 0,
    ) ||
    hasDistinctComparisonValues(
      items.map((launch) => getLaunchSpecialConditions(launch).slice(0, 2).join('|')),
    );

  const diferenciaisDiffers =
    items.some(
      (launch) => hydrating.has(launch.slug) && getLaunchHighlights(launch).length === 0,
    ) ||
    hasDistinctComparisonValues(
      items.map((launch) => getLaunchHighlights(launch).slice(0, 3).join('|')),
    );

  return {
    estagio: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.badge)),
    ),
    quartos: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.quartos)),
    ),
    metragem: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.metragem)),
    ),
    tipologias: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.tipologias)),
    ),
    vagas: hasDistinctComparisonValues(items.map((launch) => formatComparisonValue(launch.vagas))),
    entrega: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.entrega)),
    ),
    preco: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonPrice(launch.precoAPartirDe)),
    ),
    precoMetroQuadrado: precoM2Differs,
    entradaMinima: entradaMinimaDiffers,
    construtora: hasDistinctComparisonValues(
      items.map((launch) => formatComparisonValue(launch.construtora)),
    ),
    condicoesEspeciais: condicoesDiffers,
    diferenciais: diferenciaisDiffers,
  };
}
