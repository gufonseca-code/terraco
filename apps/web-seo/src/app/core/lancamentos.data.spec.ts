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

    it('produces identical scores and rankings on projected LancamentoSummary items', () => {
      const summaries = LANCAMENTOS.map(toLancamentoSummary);
      const objetivos = ['Sair do aluguel', 'Dar um upgrade', 'Investir'];

      for (const objetivo of objetivos) {
        for (let i = 0; i < LANCAMENTOS.length; i++) {
          expect(scoreLancamentoForObjetivo(summaries[i], objetivo)).toBe(
            scoreLancamentoForObjetivo(LANCAMENTOS[i], objetivo),
          );
        }

        const fullSlugs = rankLancamentosByObjetivo(LANCAMENTOS, objetivo).map((item) => item.slug);
        const summarySlugs = rankLancamentosByObjetivo(summaries, objetivo).map(
          (item) => item.slug,
        );
        expect(summarySlugs).toEqual(fullSlugs);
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
