import type { BairroSummary } from './bairros.types';
import { normalizeSearchText } from './format.utils';
import type { LancamentoSummary } from './lancamentos.helpers';

/**
 * Indexes published launches by normalized neighborhood name (`launch.bairro`),
 * preserving input order.
 */
export function indexLaunchesByNormalizedBairro(
  lancamentos: readonly LancamentoSummary[],
): Map<string, LancamentoSummary[]> {
  const launchesByNormalizedBairro = new Map<string, LancamentoSummary[]>();
  for (const launch of lancamentos) {
    if (launch.published === false || launch.slug.trim().length === 0) {
      continue;
    }
    const key = normalizeSearchText(launch.bairro);
    const existing = launchesByNormalizedBairro.get(key);
    if (existing) {
      existing.push(launch);
    } else {
      launchesByNormalizedBairro.set(key, [launch]);
    }
  }
  return launchesByNormalizedBairro;
}

/**
 * Resolves published launches directly matching a neighborhood guide via
 * `bairro.matchBairros` (or `bairro.nome` fallback), deduplicated by slug.
 */
export function resolveActiveLaunchesForBairro(
  bairro: Pick<BairroSummary, 'nome' | 'matchBairros'>,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly LancamentoSummary[]>,
): LancamentoSummary[] {
  const matchKeys =
    bairro.matchBairros.length > 0
      ? bairro.matchBairros.map((name) => normalizeSearchText(name)).filter(Boolean)
      : [normalizeSearchText(bairro.nome)];

  const directLaunches: LancamentoSummary[] = [];
  const seenDirectSlugs = new Set<string>();
  for (const key of matchKeys) {
    for (const launch of launchesByNormalizedBairro.get(key) ?? []) {
      if (!seenDirectSlugs.has(launch.slug)) {
        seenDirectSlugs.add(launch.slug);
        directLaunches.push(launch);
      }
    }
  }
  return directLaunches;
}

/**
 * Returns the active launch slugs linked to a neighborhood guide, matching
 * `/llms.txt` neighborhood-to-launch resolution.
 */
export function resolveActiveLaunchSlugsForBairro(
  bairro: Pick<BairroSummary, 'nome' | 'matchBairros'>,
  launchesByNormalizedBairro: ReadonlyMap<string, readonly LancamentoSummary[]>,
): string[] {
  return resolveActiveLaunchesForBairro(bairro, launchesByNormalizedBairro).map(
    (launch) => launch.slug,
  );
}
