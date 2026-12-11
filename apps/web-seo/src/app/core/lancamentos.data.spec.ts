import {
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  rankLancamentosByObjetivo,
  scoreLancamentoForObjetivo,
  tokenizeSearchQuery,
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
  });

  describe('tokenizeSearchQuery', () => {
    it('strips Portuguese grammatical and catalog intent stop words while keeping meaningful tokens', () => {
      expect(
        tokenizeSearchQuery('Buscar apartamentos de 2 quartos na planta no Estoril em BH'),
      ).toEqual(['2', 'quartos', 'estoril']);
      expect(tokenizeSearchQuery('Detalhes de metragem, plantas e vagas do Prime View')).toEqual([
        'prime',
        'view',
      ]);
      expect(
        tokenizeSearchQuery('Comparar lançamentos imobiliários em Santa Efigênia e Serrano'),
      ).toEqual(['santa', 'efigenia', 'serrano']);
      expect(tokenizeSearchQuery('Qualquer região')).toEqual([]);
    });
  });

  describe('filterLancamentos', () => {
    it('returns all items when query is empty and filters are default', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS);
      expect(result).toHaveLength(LANCAMENTOS.length);
    });

    it('filters by neighborhood query ignoring accents, case, and hyphenated slugs', () => {
      const byName = filterLancamentos('santa efigenia', 'Todos', LANCAMENTOS);
      expect(byName.map((item) => item.slug)).toEqual(['upside-square']);

      const bySlugQuery = filterLancamentos('santa-efigenia', 'Todos', LANCAMENTOS);
      expect(bySlugQuery.map((item) => item.slug)).toEqual(['upside-square']);

      const bySlugFilter = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS,
        'Todas',
        null,
        'santa-efigenia',
      );
      expect(bySlugFilter.map((item) => item.slug)).toEqual(['upside-square']);
    });

    it('matches multi-term natural-language queries and multi-neighborhood comparisons', () => {
      expect(
        filterLancamentos('2 quartos Estoril', 'Todos', LANCAMENTOS).map((i) => i.slug),
      ).toEqual(['prime-view']);
      expect(
        filterLancamentos(
          'Buscar apartamentos de 2 quartos na planta no Estoril em BH',
          'Todos',
          LANCAMENTOS,
        ).map((i) => i.slug),
      ).toEqual(['prime-view']);
      expect(
        filterLancamentos(
          'Detalhes de metragem, plantas e vagas do Prime View',
          'Todos',
          LANCAMENTOS,
        ).map((i) => i.slug),
      ).toEqual(['prime-view']);
      expect(
        filterLancamentos(
          'Comparar lançamentos imobiliários em Santa Efigênia e Serrano',
          'Todos',
          LANCAMENTOS,
        ).map((i) => i.slug),
      ).toEqual(['upside-square', 'horizon']);
    });

    it('supports region presets and optional price, area, parking, deliveryYear, and sortBy filters', () => {
      expect(
        filterLancamentos('Estoril / Buritis', 'Todos', LANCAMENTOS).map((i) => i.slug),
      ).toEqual(['prime-view']);
      expect(
        filterLancamentos('Serrano / Castelo', 'Todos', LANCAMENTOS).map((i) => i.slug),
      ).toEqual(['horizon']);
      expect(filterLancamentos('Qualquer região', 'Todos', LANCAMENTOS)).toHaveLength(
        LANCAMENTOS.length,
      );

      const under500k = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        maxPrice: 500_000,
        sortBy: 'menor-preco',
      });
      expect(under500k.length).toBeGreaterThan(0);
      expect(under500k.every((item) => (item.precoAPartirDe ?? Infinity) <= 500_000)).toBe(true);
    });
  });

  describe('scoreLancamentoForObjetivo and rankLancamentosByObjetivo', () => {
    it('returns 0 score when objetivo is empty or unknown', () => {
      const sample = LANCAMENTOS[0];
      expect(scoreLancamentoForObjetivo(sample, '')).toBe(0);
      expect(scoreLancamentoForObjetivo(sample, 'desconhecido')).toBe(0);
    });

    it('ranks items without mutating the original array', () => {
      const originalOrder = LANCAMENTOS.map((item) => item.slug);
      const ranked = rankLancamentosByObjetivo(LANCAMENTOS, 'investir');
      expect(ranked).toHaveLength(LANCAMENTOS.length);
      expect(LANCAMENTOS.map((item) => item.slug)).toEqual(originalOrder);
    });
  });
});
