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
    expect(buritisInventory.catalogLinkLabel).toBe('Ver opções no Estoril no catálogo');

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
});
