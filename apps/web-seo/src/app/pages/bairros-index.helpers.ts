import { type BairroMedia, type BairroSummary } from '../core/bairros.types';
import { normalizeSearchText } from '../core/format.utils';
import { type LancamentoSummary } from '../core/lancamentos.helpers';

export type BairroFilterId = 'todos' | 'oeste' | 'centro-leste' | 'noroeste' | 'com-lancamentos';

export interface BairroFilterOption {
  readonly id: BairroFilterId;
  readonly label: string;
}

export interface BairroInventory {
  readonly directMatches: readonly LancamentoSummary[];
  readonly nearbyMatches: readonly LancamentoSummary[];
  readonly launchCount: number;
  readonly isNearbyOnly: boolean;
  readonly primaryNearbyBairro: string | null;
  readonly catalogQuery: string | null;
  readonly catalogLinkLabel: string;
}

export interface BairroIndexRow {
  readonly bairro: BairroSummary;
  readonly launchCount: number;
  readonly isNearbyOnly: boolean;
  readonly searchQuery: string;
  readonly media: BairroMedia | null;
}

export const BAIRRO_FILTERS: readonly BairroFilterOption[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'oeste', label: 'Região Oeste' },
  { id: 'centro-leste', label: 'Centro-Sul / Leste' },
  { id: 'noroeste', label: 'Região Noroeste' },
  { id: 'com-lancamentos', label: 'Lançamentos no bairro' },
];

interface BairroLaunchBucket {
  count: number;
  readonly firstItem: LancamentoSummary;
  readonly firstIndex: number;
}

interface BairroAliasMatch {
  readonly count: number;
  readonly firstItem: LancamentoSummary | null;
}

function indexLaunchesByBairro(
  allLaunches: readonly LancamentoSummary[],
): Map<string, BairroLaunchBucket> {
  const buckets = new Map<string, BairroLaunchBucket>();

  for (let index = 0; index < allLaunches.length; index++) {
    const item = allLaunches[index];
    if (!item) {
      continue;
    }

    const key = normalizeSearchText(item.bairro);
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      buckets.set(key, { count: 1, firstItem: item, firstIndex: index });
    }
  }

  return buckets;
}

function lookupLaunchesByAliases(
  aliases: readonly string[],
  buckets: ReadonlyMap<string, BairroLaunchBucket>,
): BairroAliasMatch {
  if (aliases.length === 0 || buckets.size === 0) {
    return { count: 0, firstItem: null };
  }

  let count = 0;
  let firstItem: LancamentoSummary | null = null;
  let firstIndex = Number.POSITIVE_INFINITY;
  const seenKeys = new Set<string>();

  for (const alias of aliases) {
    const key = normalizeSearchText(alias);
    if (seenKeys.has(key)) {
      continue;
    }
    seenKeys.add(key);

    const bucket = buckets.get(key);
    if (!bucket) {
      continue;
    }

    count += bucket.count;
    if (bucket.firstIndex < firstIndex) {
      firstIndex = bucket.firstIndex;
      firstItem = bucket.firstItem;
    }
  }

  return { count, firstItem };
}

export function resolveBairroInventory(
  bairro: BairroSummary,
  allLaunches: readonly LancamentoSummary[],
): BairroInventory {
  const allowed = new Set(bairro.matchBairros.map(normalizeSearchText));
  const nearbyNames = bairro.nearbyBairros ?? [];
  const nearbySet = new Set(nearbyNames.map(normalizeSearchText));
  const hasNearby = nearbySet.size > 0;

  const directMatches: LancamentoSummary[] = [];
  const nearbyMatches: LancamentoSummary[] = [];

  if (allowed.size > 0 || hasNearby) {
    for (const item of allLaunches) {
      const normalizedBairro = normalizeSearchText(item.bairro);
      if (allowed.has(normalizedBairro)) {
        directMatches.push(item);
      }
      if (hasNearby && nearbySet.has(normalizedBairro)) {
        nearbyMatches.push(item);
      }
    }
  }

  if (directMatches.length > 0) {
    return {
      directMatches,
      nearbyMatches,
      launchCount: directMatches.length,
      isNearbyOnly: false,
      primaryNearbyBairro: null,
      catalogQuery: bairro.nome,
      catalogLinkLabel: 'Abrir no catálogo completo',
    };
  }

  if (nearbyMatches.length > 0) {
    const primaryNearbyBairro = nearbyNames[0]?.trim() || nearbyMatches[0]?.bairro.trim() || null;
    return {
      directMatches,
      nearbyMatches,
      launchCount: nearbyMatches.length,
      isNearbyOnly: true,
      primaryNearbyBairro,
      catalogQuery: primaryNearbyBairro,
      catalogLinkLabel: primaryNearbyBairro
        ? `Ver opções em ${primaryNearbyBairro} no catálogo`
        : 'Abrir no catálogo completo',
    };
  }

  return {
    directMatches,
    nearbyMatches,
    launchCount: 0,
    isNearbyOnly: false,
    primaryNearbyBairro: null,
    catalogQuery: null,
    catalogLinkLabel: 'Abrir no catálogo completo',
  };
}

export function resolveBairroMedia(
  bairro: BairroSummary,
  directMatches: readonly LancamentoSummary[],
  nearbyMatches: readonly LancamentoSummary[],
): BairroMedia | null {
  if (bairro.media?.url) {
    return bairro.media;
  }

  const reference = directMatches[0] ?? nearbyMatches[0];
  if (!reference) {
    return null;
  }

  return {
    url: reference.imagem,
    alt: reference.imagemAlt,
    width: reference.imagemWidth,
    height: reference.imagemHeight,
    caption: `${reference.nome} · ${reference.bairro}`,
  };
}

export function buildBairroIndexRows(
  bairros: readonly BairroSummary[],
  allLaunches: readonly LancamentoSummary[],
): readonly BairroIndexRow[] {
  if (bairros.length === 0) {
    return [];
  }

  const buckets = indexLaunchesByBairro(allLaunches);

  return bairros.map((bairro) => {
    const direct = lookupLaunchesByAliases(bairro.matchBairros, buckets);
    if (direct.count > 0) {
      return {
        bairro,
        launchCount: direct.count,
        isNearbyOnly: false,
        searchQuery: bairro.nome,
        media: resolveBairroMedia(bairro, direct.firstItem ? [direct.firstItem] : [], []),
      };
    }

    const nearbyNames = bairro.nearbyBairros ?? [];
    const fallback = lookupLaunchesByAliases(nearbyNames, buckets);
    if (fallback.count > 0) {
      const primaryNearbyBairro =
        nearbyNames[0]?.trim() || fallback.firstItem?.bairro.trim() || null;
      return {
        bairro,
        launchCount: fallback.count,
        isNearbyOnly: true,
        searchQuery: primaryNearbyBairro ?? bairro.nome,
        media: resolveBairroMedia(bairro, [], fallback.firstItem ? [fallback.firstItem] : []),
      };
    }

    return {
      bairro,
      launchCount: 0,
      isNearbyOnly: false,
      searchQuery: bairro.nome,
      media: resolveBairroMedia(bairro, [], []),
    };
  });
}

export function computeBairroFilterCounts(
  rows: readonly BairroIndexRow[],
): Record<BairroFilterId, number> {
  let oeste = 0;
  let centroLeste = 0;
  let noroeste = 0;
  let comLancamentos = 0;

  for (const row of rows) {
    const regiao = row.bairro.regiao;
    if (regiao.includes('Oeste')) {
      oeste += 1;
    }
    if (regiao.includes('Centro-Sul')) {
      centroLeste += 1;
    }
    if (regiao.includes('Noroeste')) {
      noroeste += 1;
    }
    if (row.launchCount > 0 && !row.isNearbyOnly) {
      comLancamentos += 1;
    }
  }

  return {
    todos: rows.length,
    oeste,
    'centro-leste': centroLeste,
    noroeste,
    'com-lancamentos': comLancamentos,
  };
}

export function filterBairroIndexRows(
  rows: readonly BairroIndexRow[],
  filter: BairroFilterId,
): readonly BairroIndexRow[] {
  switch (filter) {
    case 'oeste':
      return rows.filter((row) => row.bairro.regiao.includes('Oeste'));
    case 'centro-leste':
      return rows.filter((row) => row.bairro.regiao.includes('Centro-Sul'));
    case 'noroeste':
      return rows.filter((row) => row.bairro.regiao.includes('Noroeste'));
    case 'com-lancamentos':
      return rows.filter((row) => row.launchCount > 0 && !row.isNearbyOnly);
    default:
      return rows;
  }
}

export function hasVisibleBairroCaption(media: BairroMedia): boolean {
  return typeof media.caption === 'string' && media.caption.trim().length > 0;
}

export function resolveBairroMediaAlt(media: BairroMedia, fallbackName: string): string {
  const trimmedAlt = typeof media.alt === 'string' ? media.alt.trim() : '';
  return trimmedAlt.length > 0 ? trimmedAlt : fallbackName.trim();
}
