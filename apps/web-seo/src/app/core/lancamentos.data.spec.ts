import {
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  normalizeLaunchMonthlyCostEstimate,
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

  describe('normalizeLaunchMonthlyCostEstimate', () => {
    it('normalizes valid recurring cost estimates', () => {
      const normalized = normalizeLaunchMonthlyCostEstimate({
        condominioMensal: 520,
        iptuMensal: 160,
        iptuAnualReferencia: 1920,
        observacaoFonte: ' Valores referenciais. ',
        estimado: true,
      });
      expect(normalized).toEqual({
        condominioMensal: 520,
        iptuMensal: 160,
        iptuAnualReferencia: 1920,
        observacaoFonte: 'Valores referenciais.',
        estimado: true,
      });
    });

    it('rejects malformed or incomplete recurring cost objects', () => {
      expect(normalizeLaunchMonthlyCostEstimate(null)).toBeUndefined();
      expect(
        normalizeLaunchMonthlyCostEstimate({ estimado: true, observacaoFonte: '' }),
      ).toBeUndefined();
      expect(
        normalizeLaunchMonthlyCostEstimate({
          condominioMensal: -10,
          iptuMensal: 0,
          observacaoFonte: 'Inválido',
          estimado: true,
        }),
      ).toBeUndefined();
    });

    it('provides valid recurring cost estimates on all static launches', () => {
      for (const launch of LANCAMENTOS) {
        expect(launch.custosMensaisEstimados).toBeDefined();
        expect(launch.custosMensaisEstimados?.estimado).toBe(true);
        expect(launch.custosMensaisEstimados?.condominioMensal).toBeGreaterThan(0);
        expect(launch.custosMensaisEstimados?.iptuMensal).toBeGreaterThan(0);
      }
    });
  });
});
