import {
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  rankLancamentosByObjetivo,
  scoreLancamentoForObjetivo,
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

    it('matches canonical typology aliases in free-text and tipologia filter queries', () => {
      const freeTextOneBedroom = filterLancamentos('1 quarto', 'Todos', LANCAMENTOS);
      const oneBedroomSlugs = freeTextOneBedroom.map((item) => item.slug);
      expect(oneBedroomSlugs).toEqual(
        expect.arrayContaining(['prime-view', 'horizon', 'upside-square']),
      );
      expect(oneBedroomSlugs).toHaveLength(3);

      const filterOneBedroom = filterLancamentos('', 'Todos', LANCAMENTOS, '1 quarto');
      expect(filterOneBedroom.map((item) => item.slug)).toEqual(
        expect.arrayContaining(['prime-view', 'horizon', 'upside-square']),
      );

      const freeTextTwoBedrooms = filterLancamentos('2 quartos', 'Todos', LANCAMENTOS);
      const twoBedroomSlugs = freeTextTwoBedrooms.map((item) => item.slug);
      expect(twoBedroomSlugs).toContain('upside-square');
      expect(twoBedroomSlugs).toContain('prime-view');
      expect(twoBedroomSlugs).toContain('horizon');

      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const oneSuiteFixture = [
        {
          ...baseLaunch,
          slug: 'studio-suite-free-text',
          quartos: '1 suíte',
          tipologias: 'Tipo 1 Suíte',
          resumo: 'Apartamento de 1 suíte.',
          tags: ['Lançamento'],
        },
      ];
      expect(filterLancamentos('1 quarto', 'Todos', oneSuiteFixture)).toHaveLength(1);
      expect(filterLancamentos('', 'Todos', oneSuiteFixture, '1 quarto')).toHaveLength(1);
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
