import { describe, expect, it } from 'vitest';
import { type BairroSummary } from '../core/bairros.types';
import { type LancamentoSummary } from '../core/lancamentos.helpers';
import {
  buildBairroIndexRows,
  computeBairroFilterCounts,
  filterBairroIndexRows,
  hasVisibleBairroCaption,
  resolveBairroInventory,
  resolveBairroMedia,
  resolveBairroMediaAlt,
} from './bairros-index.helpers';

function makeBairro(
  overrides: Partial<BairroSummary> & { slug: string; nome: string },
): BairroSummary {
  return {
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    resumo: `Resumo ${overrides.nome}`,
    mobilidade: `Mobilidade ${overrides.nome}`,
    matchBairros: [overrides.nome],
    published: true,
    ...overrides,
  };
}

function makeLaunch(
  overrides: Partial<LancamentoSummary> & { slug: string; nome: string; bairro: string },
): LancamentoSummary {
  return {
    cidade: 'Belo Horizonte',
    badge: 'Lançamento',
    tags: [],
    quartos: '2 quartos',
    metragem: '65 m²',
    tipologias: '2 quartos',
    vagas: '1 vaga',
    resumo: '',
    imagem: `/img/${overrides.slug}.webp`,
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: overrides.nome,
    published: true,
    ...overrides,
  };
}

describe('bairros-index.helpers', () => {
  const estoril = makeBairro({ slug: 'estoril', nome: 'Estoril', regiao: 'Região Oeste' });
  const buritis = makeBairro({
    slug: 'buritis',
    nome: 'Buritis',
    regiao: 'Região Oeste',
    nearbyBairros: ['Estoril'],
  });
  const santaEfigenia = makeBairro({
    slug: 'santa-efigenia',
    nome: 'Santa Efigênia',
    regiao: 'Centro-Sul / Leste',
  });
  const serrano = makeBairro({
    slug: 'serrano',
    nome: 'Serrano',
    regiao: 'Região Noroeste',
  });

  const launches: readonly [LancamentoSummary, LancamentoSummary] = [
    makeLaunch({ slug: 'prime-view', nome: 'Prime View', bairro: 'Estoril' }),
    makeLaunch({ slug: 'upside-square', nome: 'Upside Square', bairro: 'Santa Efigênia' }),
  ];

  it('matches direct launches and falls back to nearby launches when none match directly', () => {
    const [estorilRow, buritisRow, serranoRow] = buildBairroIndexRows(
      [estoril, buritis, serrano],
      launches,
    );

    expect(estorilRow?.launchCount).toBe(1);
    expect(estorilRow?.isNearbyOnly).toBe(false);
    expect(estorilRow?.searchQuery).toBe('Estoril');
    expect(estorilRow?.media?.caption).toBe('Prime View · Estoril');

    expect(buritisRow?.launchCount).toBe(1);
    expect(buritisRow?.isNearbyOnly).toBe(true);
    expect(buritisRow?.searchQuery).toBe('Estoril');
    expect(buritisRow?.media?.url).toBe('/img/prime-view.webp');

    expect(serranoRow?.launchCount).toBe(0);
    expect(serranoRow?.isNearbyOnly).toBe(false);
    expect(serranoRow?.media).toBeNull();
  });

  it('prefers explicit bairro.media over launch fallback media', () => {
    const customMedia = {
      url: '/img/custom.webp',
      alt: 'Custom',
      width: 800,
      height: 500,
      caption: 'Custom caption',
    };
    const media = resolveBairroMedia({ ...estoril, media: customMedia }, [launches[0]], []);
    expect(media).toEqual(customMedia);
  });

  it('computes filter counts and filters rows by region and active launches', () => {
    const rows = buildBairroIndexRows([estoril, buritis, santaEfigenia, serrano], launches);

    expect(computeBairroFilterCounts(rows)).toEqual({
      todos: 4,
      oeste: 2,
      'centro-leste': 1,
      noroeste: 1,
      'com-lancamentos': 2,
    });

    expect(filterBairroIndexRows(rows, 'oeste').map((r) => r.bairro.slug)).toEqual([
      'estoril',
      'buritis',
    ]);
    expect(filterBairroIndexRows(rows, 'centro-leste').map((r) => r.bairro.slug)).toEqual([
      'santa-efigenia',
    ]);
    expect(filterBairroIndexRows(rows, 'noroeste').map((r) => r.bairro.slug)).toEqual(['serrano']);
    expect(filterBairroIndexRows(rows, 'com-lancamentos').map((r) => r.bairro.slug)).toEqual([
      'estoril',
      'santa-efigenia',
    ]);
    expect(filterBairroIndexRows(rows, 'todos')).toHaveLength(4);
  });

  it('detects visible non-whitespace captions', () => {
    expect(
      hasVisibleBairroCaption({ url: '/a.webp', alt: '', width: 100, height: 100, caption: 'Hi' }),
    ).toBe(true);
    expect(
      hasVisibleBairroCaption({ url: '/a.webp', alt: '', width: 100, height: 100, caption: '   ' }),
    ).toBe(false);
    expect(
      hasVisibleBairroCaption({ url: '/a.webp', alt: '', width: 100, height: 100, caption: '' }),
    ).toBe(false);
  });

  it('resolves trimmed media alt text and falls back to the neighborhood name when empty', () => {
    expect(
      resolveBairroMediaAlt(
        {
          url: '/a.webp',
          alt: '  Fachada contemporânea no Estoril  ',
          width: 100,
          height: 100,
          caption: '',
        },
        'Estoril',
      ),
    ).toBe('Fachada contemporânea no Estoril');
    expect(
      resolveBairroMediaAlt(
        { url: '/a.webp', alt: '   ', width: 100, height: 100, caption: '' },
        'Prado',
      ),
    ).toBe('Prado');
    expect(
      resolveBairroMediaAlt(
        { url: '/a.webp', alt: '', width: 100, height: 100, caption: '' },
        '  Santa Efigênia  ',
      ),
    ).toBe('Santa Efigênia');
  });

  it('resolves direct, nearby-only, and zero-match catalog queries and labels', () => {
    const estorilInventory = resolveBairroInventory(estoril, launches);
    expect(estorilInventory.directMatches).toHaveLength(1);
    expect(estorilInventory.nearbyMatches).toHaveLength(0);
    expect(estorilInventory.launchCount).toBe(1);
    expect(estorilInventory.isNearbyOnly).toBe(false);
    expect(estorilInventory.primaryNearbyBairro).toBeNull();
    expect(estorilInventory.catalogQuery).toBe('Estoril');
    expect(estorilInventory.catalogLinkLabel).toBe('Abrir no catálogo completo');

    const buritisInventory = resolveBairroInventory(buritis, launches);
    expect(buritisInventory.directMatches).toHaveLength(0);
    expect(buritisInventory.nearbyMatches).toHaveLength(1);
    expect(buritisInventory.launchCount).toBe(1);
    expect(buritisInventory.isNearbyOnly).toBe(true);
    expect(buritisInventory.primaryNearbyBairro).toBe('Estoril');
    expect(buritisInventory.catalogQuery).toBe('Estoril');
    expect(buritisInventory.catalogLinkLabel).toBe('Ver opções em Estoril no catálogo');

    const serranoInventory = resolveBairroInventory(serrano, launches);
    expect(serranoInventory.directMatches).toHaveLength(0);
    expect(serranoInventory.nearbyMatches).toHaveLength(0);
    expect(serranoInventory.launchCount).toBe(0);
    expect(serranoInventory.isNearbyOnly).toBe(false);
    expect(serranoInventory.primaryNearbyBairro).toBeNull();
    expect(serranoInventory.catalogQuery).toBeNull();
    expect(serranoInventory.catalogLinkLabel).toBe('Abrir no catálogo completo');
  });

  it('matches neighborhood names accent-insensitively and case-insensitively', () => {
    const unaccentedLaunch = makeLaunch({
      slug: 'santa-efigenia-novo',
      nome: 'Santa Efigenia Novo',
      bairro: '  santa efigenia  ',
    });
    const inventory = resolveBairroInventory(santaEfigenia, [unaccentedLaunch]);
    expect(inventory.directMatches).toHaveLength(1);
    expect(inventory.catalogQuery).toBe('Santa Efigênia');
  });

  it('does not double-count launches when aliases normalize to the same key', () => {
    const duplicateDirect = makeBairro({
      slug: 'santa-efigenia-dup',
      nome: 'Santa Efigênia',
      regiao: 'Centro-Sul / Leste',
      matchBairros: ['Santa Efigênia', 'santa efigenia', '  SANTA EFIGÊNIA  '],
    });
    const duplicateNearby = makeBairro({
      slug: 'floresta-dup',
      nome: 'Floresta',
      regiao: 'Centro-Sul / Leste',
      matchBairros: ['Floresta'],
      nearbyBairros: ['Santa Efigênia', 'santa efigenia'],
    });
    const pairLaunches: readonly LancamentoSummary[] = [
      makeLaunch({ slug: 'se-1', nome: 'SE Um', bairro: 'Santa Efigênia' }),
      makeLaunch({ slug: 'se-2', nome: 'SE Dois', bairro: 'santa efigenia' }),
    ];

    const [directRow, nearbyRow] = buildBairroIndexRows(
      [duplicateDirect, duplicateNearby],
      pairLaunches,
    );

    expect(directRow?.launchCount).toBe(2);
    expect(directRow?.isNearbyOnly).toBe(false);
    expect(directRow?.media?.url).toBe('/img/se-1.webp');

    expect(nearbyRow?.launchCount).toBe(2);
    expect(nearbyRow?.isNearbyOnly).toBe(true);
    expect(nearbyRow?.searchQuery).toBe('Santa Efigênia');
    expect(nearbyRow?.media?.url).toBe('/img/se-1.webp');
  });

  it('selects the earliest launch in allLaunches for media across multiple aliases', () => {
    const multiDirect = makeBairro({
      slug: 'multi-direct',
      nome: 'Região Central',
      matchBairros: ['Savassi', 'Funcionários'],
    });
    const multiNearby = makeBairro({
      slug: 'multi-nearby',
      nome: 'Lourdes',
      matchBairros: ['Lourdes'],
      nearbyBairros: ['Savassi', 'Funcionários'],
    });
    const orderedLaunches: readonly LancamentoSummary[] = [
      makeLaunch({ slug: 'func-first', nome: 'Primeiro Funcionários', bairro: 'Funcionários' }),
      makeLaunch({ slug: 'savassi-second', nome: 'Segundo Savassi', bairro: 'Savassi' }),
    ];

    const [directRow, nearbyRow] = buildBairroIndexRows(
      [multiDirect, multiNearby],
      orderedLaunches,
    );

    expect(directRow?.launchCount).toBe(2);
    expect(directRow?.media?.url).toBe('/img/func-first.webp');
    expect(directRow?.media?.caption).toBe('Primeiro Funcionários · Funcionários');

    expect(nearbyRow?.launchCount).toBe(2);
    expect(nearbyRow?.isNearbyOnly).toBe(true);
    expect(nearbyRow?.searchQuery).toBe('Savassi');
    expect(nearbyRow?.media?.url).toBe('/img/func-first.webp');
    expect(nearbyRow?.media?.caption).toBe('Primeiro Funcionários · Funcionários');
  });

  it('trims nearbyBairros[0] and falls back to matched launch bairro when nearbyBairros[0] is whitespace', () => {
    const trimmedNearby = makeBairro({
      slug: 'trimmed-nearby',
      nome: 'Gutierrez',
      matchBairros: ['Gutierrez'],
      nearbyBairros: ['  Estoril  '],
    });
    const whitespaceFirstNearby = makeBairro({
      slug: 'whitespace-nearby',
      nome: 'Grajaú',
      matchBairros: ['Grajaú'],
      nearbyBairros: ['   ', 'Estoril'],
    });

    const [trimmedRow, whitespaceRow] = buildBairroIndexRows(
      [trimmedNearby, whitespaceFirstNearby],
      launches,
    );

    expect(trimmedRow?.isNearbyOnly).toBe(true);
    expect(trimmedRow?.searchQuery).toBe('Estoril');

    expect(whitespaceRow?.isNearbyOnly).toBe(true);
    expect(whitespaceRow?.searchQuery).toBe('Estoril');
    expect(whitespaceRow?.media?.url).toBe('/img/prime-view.webp');

    const whitespaceInventory = resolveBairroInventory(whitespaceFirstNearby, launches);
    expect(whitespaceInventory.catalogQuery).toBe('Estoril');
    expect(whitespaceInventory.primaryNearbyBairro).toBe('Estoril');
  });

  it('handles empty bairros, empty launches, and preserves both arrays in resolveBairroInventory', () => {
    expect(buildBairroIndexRows([], launches)).toEqual([]);

    const emptyLaunchRows = buildBairroIndexRows([estoril, buritis], []);
    expect(emptyLaunchRows.map((row) => row.launchCount)).toEqual([0, 0]);
    expect(emptyLaunchRows.map((row) => row.isNearbyOnly)).toEqual([false, false]);
    expect(emptyLaunchRows.map((row) => row.searchQuery)).toEqual(['Estoril', 'Buritis']);
    expect(emptyLaunchRows.map((row) => row.media)).toEqual([null, null]);

    const estorilWithNearby = makeBairro({
      slug: 'estoril-with-nearby',
      nome: 'Estoril',
      nearbyBairros: ['Santa Efigênia'],
    });
    const inventory = resolveBairroInventory(estorilWithNearby, launches);
    expect(inventory.directMatches).toHaveLength(1);
    expect(inventory.nearbyMatches).toHaveLength(1);
    expect(inventory.launchCount).toBe(1);
    expect(inventory.isNearbyOnly).toBe(false);
  });

  it('computes filter counts identically across overlapping region names and launch statuses', () => {
    const overlappingRegion = makeBairro({
      slug: 'multi-region',
      nome: 'Fronteira',
      regiao: 'Região Oeste / Centro-Sul / Noroeste',
      matchBairros: ['Estoril'],
    });
    const rows = buildBairroIndexRows(
      [estoril, buritis, santaEfigenia, serrano, overlappingRegion],
      launches,
    );

    expect(computeBairroFilterCounts(rows)).toEqual({
      todos: 5,
      oeste: 3,
      'centro-leste': 2,
      noroeste: 2,
      'com-lancamentos': 3,
    });
  });
});
