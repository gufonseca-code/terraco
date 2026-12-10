import { vi } from 'vitest';
import { BRL_CURRENCY_FORMATTER } from './format.utils';
import {
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  rankLancamentosByObjetivo,
  scoreLancamentoForObjetivo,
  toLancamentoSummary,
  WHATSAPP_NUMBER,
} from './lancamentos.data';

describe('lancamentos.data helpers', () => {
  describe('buildWhatsAppUrl', () => {
    it('builds a wa.me URL with encoded message and no UTM params', () => {
      const url = buildWhatsAppUrl('Olá, quero informações');
      expect(url).toBe(
        `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Olá, quero informações')}`,
      );
    });

    it('appends provided UTM query parameters', () => {
      const url = buildWhatsAppUrl('Oi', {
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: 'bh',
      });
      expect(url).toContain('utm_source=google');
      expect(url).toContain('utm_medium=cpc');
      expect(url).toContain('utm_campaign=bh');
    });
  });

  describe('formatCurrencyBRL', () => {
    it('formats numbers as BRL currency without decimal places', () => {
      const result = formatCurrencyBRL(1250000);
      expect(result).toContain('R$');
      expect(result).toContain('1.250.000');
    });

    it('matches BRL_CURRENCY_FORMATTER.format without allocating new Intl.NumberFormat instances', () => {
      const numberFormatSpy = vi.spyOn(Intl, 'NumberFormat');
      try {
        for (const amount of [0, 38774, 484676, 1250000, 999999.75]) {
          expect(formatCurrencyBRL(amount)).toBe(BRL_CURRENCY_FORMATTER.format(amount));
        }
        expect(numberFormatSpy).not.toHaveBeenCalled();
      } finally {
        numberFormatSpy.mockRestore();
      }
    });
  });

  describe('filterLancamentos', () => {
    it('returns all items when query is empty and filters are default', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS);
      expect(result).toHaveLength(LANCAMENTOS.length);
    });

    it('filters by neighborhood query ignoring accents and case', () => {
      const result = filterLancamentos('santa efigenia', 'Todos', LANCAMENTOS);
      expect(result.length).toBeGreaterThan(0);
      expect(result.every((item) => item.bairro === 'Santa Efigênia')).toBe(true);
    });

    it('preserves accent-insensitive tag, quartos, typology, and text matching across repeated queries', () => {
      const byTagFirst = filterLancamentos('', 'vista panoramica', LANCAMENTOS);
      const byTagSecond = filterLancamentos('', 'VISTA PANORÂMICA', LANCAMENTOS);
      expect(byTagFirst.length).toBeGreaterThan(0);
      expect(byTagSecond.map((item) => item.slug)).toEqual(byTagFirst.map((item) => item.slug));

      const byQuartos = filterLancamentos('', '2 QUARTOS', LANCAMENTOS);
      expect(byQuartos.length).toBeGreaterThan(0);
      expect(byQuartos.every((item) => item.quartos.toLowerCase().includes('2 quartos'))).toBe(
        true,
      );

      const byTipologia = filterLancamentos('', 'Todos', LANCAMENTOS, 'cobertura');
      expect(byTipologia.length).toBeGreaterThan(0);
      expect(byTipologia.some((item) => item.slug === 'prime-view')).toBe(true);

      const combinedFirst = filterLancamentos('estoril', 'Vista panorâmica', LANCAMENTOS, 'Garden');
      const combinedSecond = filterLancamentos(
        'ESTORIL',
        'vista panoramica',
        LANCAMENTOS,
        'garden',
      );
      expect(combinedFirst.map((item) => item.slug)).toEqual(['prime-view']);
      expect(combinedSecond.map((item) => item.slug)).toEqual(['prime-view']);
    });

    it('keeps activeFilter === "Todos" case-sensitive as an exact bypass', () => {
      expect(filterLancamentos('', 'Todos', LANCAMENTOS)).toHaveLength(LANCAMENTOS.length);
      expect(filterLancamentos('', 'todos', LANCAMENTOS)).toHaveLength(0);
    });

    it('caches normalized fields per object reference and reflects fresh object references', () => {
      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const freshItems = [
        {
          ...baseLaunch,
          bairro: 'Savassi',
          resumo: 'Condomínio residencial na Savassi.',
          tags: ['Cobertura Exclusiva'],
        },
      ];

      expect(filterLancamentos('savassi', 'cobertura exclusiva', freshItems)).toHaveLength(1);
      expect(filterLancamentos('estoril', 'Todos', freshItems)).toHaveLength(0);

      const normalizeSpy = vi.spyOn(String.prototype, 'normalize');
      try {
        // Subsequent queries against already-indexed references only normalize the 4 input arguments
        // (query, activeFilter, tipologiaFilter, and objetivoFilter) — zero item field normalizations.
        expect(filterLancamentos('savassi', 'cobertura exclusiva', freshItems)).toHaveLength(1);
        expect(normalizeSpy).toHaveBeenCalledTimes(4);

        normalizeSpy.mockClear();
        expect(
          filterLancamentos('savassi', 'cobertura exclusiva', freshItems, 'Todas', 'Investir'),
        ).toHaveLength(1);
        expect(normalizeSpy).toHaveBeenCalledTimes(4);
      } finally {
        normalizeSpy.mockRestore();
      }
    });

    it('matches canonical typology aliases so 2 quartos includes 2 suítes (Upside Square) and 1 quarto includes 1 suíte', () => {
      const twoBedrooms = filterLancamentos('', 'Todos', LANCAMENTOS, '2 quartos');
      const slugs = twoBedrooms.map((item) => item.slug);
      expect(slugs).toContain('upside-square');
      expect(slugs).toContain('prime-view');
      expect(slugs).toContain('horizon');

      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const oneSuiteFixture = [
        {
          ...baseLaunch,
          slug: 'studio-suite-test',
          quartos: '1 suíte',
          tipologias: 'Tipo 1 Suíte',
          resumo: 'Apartamento de 1 suíte.',
          tags: ['Lançamento'],
        },
      ];
      expect(filterLancamentos('', 'Todos', oneSuiteFixture, '1 quarto')).toHaveLength(1);
    });

    it('combines decoupled query, bairroFilter, and tipologiaFilter independently', () => {
      const result = filterLancamentos(
        'Upside',
        'Todos',
        LANCAMENTOS,
        '2 quartos',
        null,
        'Santa Efigênia',
      );
      expect(result.map((item) => item.slug)).toEqual(['upside-square']);

      const mismatchedBairro = filterLancamentos(
        'Upside',
        'Todos',
        LANCAMENTOS,
        '2 quartos',
        null,
        'Estoril',
      );
      expect(mismatchedBairro).toHaveLength(0);
    });
  });

  describe('scoreLancamentoForObjetivo and rankLancamentosByObjetivo', () => {
    it('returns 0 score when objetivo is empty or unknown', () => {
      const sample = LANCAMENTOS[0];
      if (!sample) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      expect(scoreLancamentoForObjetivo(sample, '')).toBe(0);
      expect(scoreLancamentoForObjetivo(sample, 'desconhecido')).toBe(0);
    });

    it('ranks items without mutating the original array', () => {
      const originalOrder = LANCAMENTOS.map((item) => item.slug);
      const ranked = rankLancamentosByObjetivo(LANCAMENTOS, 'investir');
      expect(ranked).toHaveLength(LANCAMENTOS.length);
      expect(LANCAMENTOS.map((item) => item.slug)).toEqual(originalOrder);
    });

    it('produces identical scores and rankings on projected LancamentoSummary items', () => {
      const summaries = LANCAMENTOS.map(toLancamentoSummary);
      const objetivos = ['Sair do aluguel', 'Dar um upgrade', 'Investir'];

      for (const objetivo of objetivos) {
        for (let i = 0; i < LANCAMENTOS.length; i++) {
          const summary = summaries[i];
          const launch = LANCAMENTOS[i];
          if (!summary || !launch) {
            throw new Error(`Expected launch and summary at index ${i}`);
          }
          expect(scoreLancamentoForObjetivo(summary, objetivo)).toBe(
            scoreLancamentoForObjetivo(launch, objetivo),
          );
        }

        const fullSlugs = rankLancamentosByObjetivo(LANCAMENTOS, objetivo).map((item) => item.slug);
        const summarySlugs = rankLancamentosByObjetivo(summaries, objetivo).map(
          (item) => item.slug,
        );
        expect(summarySlugs).toEqual(fullSlugs);
      }
    });

    it('runs zero per-item normalizations on warm objective scoring and ranking across a scaled catalog', () => {
      const scaledLaunches = Array.from({ length: 120 }, (_, i) => {
        const src = LANCAMENTOS[i % LANCAMENTOS.length];
        if (!src) {
          throw new Error('Expected LANCAMENTOS fixture');
        }
        return { ...src, slug: `${src.slug}-${i}` };
      });
      const scaledSummaries = scaledLaunches.map(toLancamentoSummary);

      const expectedFirstRank = rankLancamentosByObjetivo(scaledLaunches, 'Investir').map(
        (item) => item.slug,
      );
      const expectedSummaryRank = rankLancamentosByObjetivo(scaledSummaries, 'Investir').map(
        (item) => item.slug,
      );
      expect(expectedSummaryRank).toEqual(expectedFirstRank);

      const normalizeSpy = vi.spyOn(String.prototype, 'normalize');
      try {
        const warmLaunchRank = rankLancamentosByObjetivo(scaledLaunches, 'Investir');
        expect(warmLaunchRank.map((item) => item.slug)).toEqual(expectedFirstRank);
        expect(normalizeSpy).toHaveBeenCalledTimes(1);

        normalizeSpy.mockClear();
        const warmSummaryRank = rankLancamentosByObjetivo(scaledSummaries, 'Sair do aluguel');
        expect(warmSummaryRank).toHaveLength(scaledSummaries.length);
        expect(normalizeSpy).toHaveBeenCalledTimes(1);

        normalizeSpy.mockClear();
        const firstLaunch = scaledLaunches[0];
        if (!firstLaunch) {
          throw new Error('Expected first scaled launch');
        }
        expect(scoreLancamentoForObjetivo(firstLaunch, 'Dar um upgrade')).toBeGreaterThanOrEqual(0);
        expect(normalizeSpy).toHaveBeenCalledTimes(1);
      } finally {
        normalizeSpy.mockRestore();
      }
    });
  });

  describe('toLancamentoSummary', () => {
    it('strips detail-only keys while preserving card, filter, and SEO summary fields', () => {
      const detailOnlyKeys = [
        'pilares',
        'galeria',
        'plantas',
        'fluxoDireto',
        'potencialLocacao',
        'comparativoMercado',
        'entorno',
        'diferenciais',
        'condicoesEspeciais',
        'avisosLegais',
        'contextoBairro',
        'whatsappMensagem',
        'tagline',
        'endereco',
      ];

      for (const launch of LANCAMENTOS) {
        const summary = toLancamentoSummary(launch) as unknown as Record<string, unknown>;
        for (const key of detailOnlyKeys) {
          expect(key in summary).toBe(false);
        }
        expect(summary['slug']).toBe(launch.slug);
        expect(summary['nome']).toBe(launch.nome);
        expect(summary['bairro']).toBe(launch.bairro);
        expect(summary['cidade']).toBe(launch.cidade);
        expect(summary['imagem']).toBe(launch.imagem);
      }
    });
  });
});
