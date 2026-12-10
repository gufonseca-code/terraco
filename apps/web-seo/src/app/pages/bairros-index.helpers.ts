import { type BairroMedia, type BairroSummary } from '../core/bairros.types';
import { type LancamentoSummary } from '../core/lancamentos.helpers';

export type BairroFilterId = 'todos' | 'oeste' | 'centro-leste' | 'noroeste' | 'com-lancamentos';

export interface BairroFilterOption {
  readonly id: BairroFilterId;
  readonly label: string;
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
    const directMatches = allLaunches.filter((item) =>
      bairro.matchBairros.some((name) => name.toLowerCase() === item.bairro.trim().toLowerCase()),
    );
    if (directMatches.length > 0) {
      return {
        bairro,
        launchCount: directMatches.length,
        isNearbyOnly: false,
        searchQuery: bairro.nome,
        media: resolveBairroMedia(bairro, directMatches, []),
      };
    }

    const nearby = bairro.nearbyBairros ?? [];
    const nearbyMatches = allLaunches.filter((item) =>
      nearby.some((name) => name.toLowerCase() === item.bairro.trim().toLowerCase()),
    );
    return {
      bairro,
      launchCount: nearbyMatches.length,
      isNearbyOnly: nearbyMatches.length > 0,
      searchQuery: nearby[0] ?? bairro.nome,
      media: resolveBairroMedia(bairro, [], nearbyMatches),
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
