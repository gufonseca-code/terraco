import { type BairroListSummary } from './bairros.data';
import { normalizeSearchText } from './format.utils';

export type BairroMatchTarget = Pick<BairroListSummary, 'matchBairros' | 'nearbyBairros'>;
export type BairroGuideMatchable = Pick<BairroListSummary, 'nome' | 'slug' | 'matchBairros'>;

export interface BairroLaunchMatches<TLaunch extends { readonly bairro: string }> {
  readonly directMatches: TLaunch[];
  readonly nearbyMatches: TLaunch[];
  readonly firstActiveNearby: string | null;
}

/** Normalizes neighborhood text for guide lookups (trimmed, lowercase, unaccented, hyphens to spaces). */
export function normalizeBairroKey(value: string): string {
  return normalizeSearchText(value).replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Computes direct and nearby launch matches for a neighborhood using accent-insensitive Set lookups. */
export function matchBairroLaunches<TLaunch extends { readonly bairro: string }>(
  bairro: BairroMatchTarget,
  launches: readonly TLaunch[],
): BairroLaunchMatches<TLaunch> {
  const filterByNames = (names: readonly string[]) => {
    const allowed = new Set(names.map(normalizeSearchText).filter(Boolean));
    return allowed.size ? launches.filter((l) => allowed.has(normalizeSearchText(l.bairro))) : [];
  };
  const directMatches = filterByNames(bairro.matchBairros);
  const nearby = bairro.nearbyBairros ?? [];
  const nearbyMatches = filterByNames(nearby);
  const activeNearby = new Set(nearbyMatches.map((l) => normalizeSearchText(l.bairro)));
  const firstActiveNearby =
    nearby.find((name) => activeNearby.has(normalizeSearchText(name))) ?? null;
  return { directMatches, nearbyMatches, firstActiveNearby };
}

/** Finds a neighborhood guide matching query against nome, slug, or matchBairros (accent- and hyphen-insensitive). */
export function findBairroGuide<TBairro extends BairroGuideMatchable>(
  bairros: readonly TBairro[],
  query: string,
): TBairro | null {
  const target = normalizeBairroKey(query);
  if (!target) return null;
  return (
    bairros.find(
      (b) =>
        normalizeBairroKey(b.nome) === target ||
        normalizeBairroKey(b.slug) === target ||
        b.matchBairros.some((name) => normalizeBairroKey(name) === target),
    ) ?? null
  );
}
