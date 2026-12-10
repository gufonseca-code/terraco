import { describe, expect, it, vi } from 'vitest';
import { type LancamentoSummary } from '../../core/lancamentos.helpers';
import {
  buildGuidedCtaLabel,
  buildGuidedMatchPreviews,
  buildGuidedMatchReason,
  buildGuidedQueryParams,
  buildGuidedSummary,
  filterAndRankGuidedLaunches,
} from './guided-discovery.helpers';

const SAMPLE_LAUNCHES: readonly [LancamentoSummary, LancamentoSummary] = [
  {
    slug: 'prime-view',
    nome: 'Prime View',
    bairro: 'Estoril',
    cidade: 'Belo Horizonte',
    badge: 'Lançamento',
    tags: [],
    quartos: '2 quartos',
    metragem: '65 m²',
    tipologias: '2 quartos, Garden e Cobertura',
    vagas: '1 vaga',
    entrega: '2028',
    precoAPartirDe: 590000,
    resumo: 'No Estoril, 2 quartos com suíte',
    imagem: '/img/prime-view.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Prime View',
    published: true,
  },
  {
    slug: 'upside-square',
    nome: 'Upside Square',
    bairro: 'Santa Efigênia',
    cidade: 'Belo Horizonte',
    badge: 'Lançamento',
    tags: [],
    quartos: 'Studio e 1 quarto',
    metragem: '32 m²',
    tipologias: 'Studio',
    vagas: '1 vaga',
    resumo: 'Studios em Santa Efigênia',
    imagem: '/img/upside-square.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Upside Square',
    published: true,
  },
];

describe('guided-discovery.helpers', () => {
  it('filters launches by regiao and tipologia keywords', () => {
    const byRegiao = filterAndRankGuidedLaunches(SAMPLE_LAUNCHES, {
      objetivo: null,
      tipologia: null,
      regiao: 'Santa Efigênia',
    });
    expect(byRegiao.map((i) => i.slug)).toEqual(['upside-square']);

    const byTipologia = filterAndRankGuidedLaunches(SAMPLE_LAUNCHES, {
      objetivo: null,
      tipologia: 'Garden ou cobertura',
      regiao: 'Qualquer região',
    });
    expect(byTipologia.map((i) => i.slug)).toEqual(['prime-view']);
  });

  it('caches normalized region and typology text per launch reference with zero per-item normalizations on warm queries', () => {
    const scaledLaunches: LancamentoSummary[] = Array.from({ length: 120 }, (_, i) => {
      const base = i % 2 === 0 ? SAMPLE_LAUNCHES[0] : SAMPLE_LAUNCHES[1];
      return { ...base, slug: `${base.slug}-${i}` };
    });

    const selection = {
      objetivo: 'Investir' as const,
      tipologia: 'Studio ou 1 quarto' as const,
      regiao: 'Santa Efigênia' as const,
    };

    // Warm both guided and objective caches across all launch references.
    filterAndRankGuidedLaunches(scaledLaunches, {
      objetivo: 'Investir',
      tipologia: null,
      regiao: 'Qualquer região',
    });
    const expected = filterAndRankGuidedLaunches(scaledLaunches, selection);
    expect(expected).toHaveLength(60);

    const normalizeSpy = vi.spyOn(String.prototype, 'normalize');
    try {
      const warmMatches = filterAndRankGuidedLaunches(scaledLaunches, selection);
      expect(warmMatches.map((item) => item.slug)).toEqual(expected.map((item) => item.slug));
      // Only objetivo is normalized inside rankLancamentosByObjetivo — zero per-item normalizations.
      expect(normalizeSpy).toHaveBeenCalledTimes(1);

      normalizeSpy.mockClear();
      const switchedTipologia = filterAndRankGuidedLaunches(scaledLaunches, {
        objetivo: 'Dar um upgrade',
        tipologia: 'Garden ou cobertura',
        regiao: 'Estoril / Buritis',
      });
      expect(switchedTipologia).toHaveLength(60);
      expect(normalizeSpy).toHaveBeenCalledTimes(1);
    } finally {
      normalizeSpy.mockRestore();
    }

    // Fresh object reference reflects updated bairro/tipologias.
    const updatedLaunch: LancamentoSummary = {
      ...SAMPLE_LAUNCHES[0],
      bairro: 'Serrano',
      resumo: '2 quartos no Serrano',
    };
    expect(
      filterAndRankGuidedLaunches([updatedLaunch], {
        objetivo: null,
        tipologia: '2 quartos com suíte',
        regiao: 'Serrano / Castelo',
      }),
    ).toHaveLength(1);
  });

  it('builds tailored match reasons per objetivo and handles missing entrega', () => {
    expect(buildGuidedMatchReason(SAMPLE_LAUNCHES[0], 'Sair do aluguel')).toContain(
      'Combina para sair do aluguel: 2 quartos · 65 m² com fluxo facilitado na planta · entrega 2028.',
    );
    expect(buildGuidedMatchReason(SAMPLE_LAUNCHES[0], 'Dar um upgrade')).toContain(
      'Mais espaço e conforto no Estoril',
    );
    expect(buildGuidedMatchReason(SAMPLE_LAUNCHES[1], 'Investir')).toBe(
      'Perfil de alta liquidez no Santa Efigênia: Studio e 1 quarto · 32 m².',
    );
    expect(buildGuidedMatchReason(SAMPLE_LAUNCHES[1], null)).toBe(
      'Studio e 1 quarto · 32 m² no Santa Efigênia.',
    );
  });

  it('builds inline match previews with formatted price or null when price absent', () => {
    const previews = buildGuidedMatchPreviews(SAMPLE_LAUNCHES, 'Investir', 2);
    expect(previews).toHaveLength(2);
    const [firstPreview, secondPreview] = previews;
    expect(firstPreview?.priceLabel).toContain('A partir de');
    expect(secondPreview?.priceLabel).toBeNull();
  });

  it('formats summary and CTA labels for 0, 1, and multiple matches', () => {
    expect(buildGuidedSummary([SAMPLE_LAUNCHES[0]])).toBe(
      '1 lançamento combina com sua seleção: Prime View.',
    );
    expect(buildGuidedSummary(SAMPLE_LAUNCHES)).toBe(
      '2 lançamentos combinam com sua seleção: Prime View, Upside Square.',
    );

    expect(buildGuidedCtaLabel(false, 2)).toBe('Explorar lançamentos');
    expect(buildGuidedCtaLabel(true, 0)).toBe('Explorar lançamentos');
    expect(buildGuidedCtaLabel(true, 1)).toBe('Ver 1 lançamento recomendado');
    expect(buildGuidedCtaLabel(true, 3)).toBe('Ver 3 lançamentos recomendados');
  });

  it('serializes query params only when selection exists and matches are found', () => {
    expect(
      buildGuidedQueryParams(false, 2, {
        objetivo: 'Investir',
        tipologia: 'Studio ou 1 quarto',
        regiao: 'Santa Efigênia',
      }),
    ).toEqual({});

    expect(
      buildGuidedQueryParams(true, 0, {
        objetivo: 'Investir',
        tipologia: 'Studio ou 1 quarto',
        regiao: 'Santa Efigênia',
      }),
    ).toEqual({});

    expect(
      buildGuidedQueryParams(true, 1, {
        objetivo: 'Investir',
        tipologia: 'Studio ou 1 quarto',
        regiao: 'Santa Efigênia',
      }),
    ).toEqual({
      q: 'Santa Efigênia',
      tipologia: 'Studio',
      objetivo: 'Investir',
    });

    expect(
      buildGuidedQueryParams(true, 2, {
        objetivo: null,
        tipologia: null,
        regiao: 'Qualquer região',
      }),
    ).toEqual({});
  });
});
