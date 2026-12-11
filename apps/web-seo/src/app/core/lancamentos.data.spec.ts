import {
  buildListLaunchesBairroDescription,
  buildSearchLaunchesParamDescription,
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  type Lancamento,
  QUICK_NEIGHBORHOODS,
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

    it('matches canonical typology tokens from compound bedroom strings in free-text search', () => {
      const oneBedroomLaunches = filterLancamentos('1 quarto', 'Todos', LANCAMENTOS);
      expect(oneBedroomLaunches.map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
      ]);

      const twoSuitesFixture: Lancamento = {
        ...LANCAMENTOS[0],
        slug: 'duas-suites-test',
        nome: 'Residencial Duas Suítes',
        quartos: '2 suítes',
        tipologias: 'Apartamento tipo',
        resumo: 'Empreendimento compacto no Estoril.',
        tags: ['Estoril'],
      };
      const oneSuiteFixture: Lancamento = {
        ...LANCAMENTOS[0],
        slug: 'uma-suite-test',
        nome: 'Residencial Uma Suíte',
        quartos: '1 suíte',
        tipologias: 'Apartamento tipo',
        resumo: 'Empreendimento compacto no Estoril.',
        tags: ['Estoril'],
      };

      expect(
        filterLancamentos('2 quartos', 'Todos', [twoSuitesFixture, oneSuiteFixture]).map(
          (item) => item.slug,
        ),
      ).toEqual(['duas-suites-test']);

      expect(
        filterLancamentos('1 quarto', 'Todos', [twoSuitesFixture, oneSuiteFixture]).map(
          (item) => item.slug,
        ),
      ).toEqual(['uma-suite-test']);

      expect(filterLancamentos('Buritis', 'Todos', LANCAMENTOS)).toEqual([]);
    });
  });

  describe('WebMCP neighborhood description helpers', () => {
    it('builds declarative and imperative descriptions from QUICK_NEIGHBORHOODS without Buritis', () => {
      const searchDesc = buildSearchLaunchesParamDescription();
      const listDesc = buildListLaunchesBairroDescription();

      for (const neighborhood of QUICK_NEIGHBORHOODS) {
        expect(searchDesc).toContain(neighborhood);
        expect(listDesc).toContain(`"${neighborhood}"`);
      }
      expect(searchDesc).not.toContain('Buritis');
      expect(listDesc).not.toContain('Buritis');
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
