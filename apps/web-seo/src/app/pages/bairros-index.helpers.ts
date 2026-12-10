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

export function resolveBairroInventory(
  bairro: BairroSummary,
  allLaunches: readonly LancamentoSummary[],
): BairroInventory {
  const allowed = new Set(bairro.matchBairros.map(normalizeSearchText));
  const directMatches = allLaunches.filter((item) => allowed.has(normalizeSearchText(item.bairro)));

  const nearbyNames = bairro.nearbyBairros ?? [];
  const nearbySet = new Set(nearbyNames.map(normalizeSearchText));
  const nearbyMatches =
    nearbySet.size > 0
      ? allLaunches.filter((item) => nearbySet.has(normalizeSearchText(item.bairro)))
      : [];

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
        ? `Ver opções no ${primaryNearbyBairro} no catálogo`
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
  return bairros.map((bairro) => {
    const inventory = resolveBairroInventory(bairro, allLaunches);
    return {
      bairro,
      launchCount: inventory.launchCount,
      isNearbyOnly: inventory.isNearbyOnly,
      searchQuery: inventory.catalogQuery ?? bairro.nome,
      media: resolveBairroMedia(
        bairro,
        inventory.directMatches,
        inventory.directMatches.length > 0 ? [] : inventory.nearbyMatches,
      ),
    };
  });
}

export function computeBairroFilterCounts(
  rows: readonly BairroIndexRow[],
): Record<BairroFilterId, number> {
  return {
    todos: rows.length,
    oeste: rows.filter((row) => row.bairro.regiao.includes('Oeste')).length,
    'centro-leste': rows.filter((row) => row.bairro.regiao.includes('Centro-Sul')).length,
    noroeste: rows.filter((row) => row.bairro.regiao.includes('Noroeste')).length,
    'com-lancamentos': rows.filter((row) => row.launchCount > 0 && !row.isNearbyOnly).length,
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
