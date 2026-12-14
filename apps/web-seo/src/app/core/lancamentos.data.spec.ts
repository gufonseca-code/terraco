import {
  CATALOG_TIPOLOGIA_FILTERS,
  GUIDED_TIPOLOGIA_OPTIONS,
  getTipologiaKeywords,
  matchesTipologiaFilter,
  resolveCanonicalTipologiaFilter,
} from './filter-taxonomy';
import {
  buildExpiredTableWhatsAppMessage,
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  formatIsoDatePtBr,
  getObjetivoMinScore,
  getTodaySaoPauloIsoDate,
  isValidIsoCalendarDate,
  LANCAMENTOS,
  matchesLancamentoForObjetivo,
  normalizeObjetivoFilter,
  OBJETIVO_OPTIONS,
  parseTableValidityFromObservacao,
  QUICK_NEIGHBORHOODS,
  rankLancamentosByObjetivo,
  resolveExpiredTableInfo,
  scoreLancamentoForObjetivo,
  WHATSAPP_NUMBER,
} from './lancamentos.data';
import { normalizeLancamento } from './lancamentos.service';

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

    it('matches all 3 launches for 2 quartos com suíte including Upside Square (2 suítes)', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, '2 quartos com suíte');
      expect(result.map((item) => item.nome)).toEqual(['Prime View', 'Upside Square', 'Horizon']);
    });

    it('matches all 3 launches for Studio ou 1 quarto including Horizon', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, 'Studio ou 1 quarto');
      expect(result.map((item) => item.nome)).toEqual([
        'Upside Square',
        'Horizon',
        'Brumadinho 165',
      ]);
    });

    it('matches all 3 launches for Garden ou cobertura', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, 'Garden ou cobertura');
      expect(result.map((item) => item.nome)).toEqual(['Prime View', 'Upside Square', 'Horizon']);
    });

    it('applies shared aliases for single catalog typology 2 quartos', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, '2 quartos');
      expect(result.map((item) => item.nome)).toEqual(['Prime View', 'Upside Square', 'Horizon']);
    });

    it('filters Prado to Brumadinho 165', () => {
      const result = filterLancamentos('Prado', 'Todos', LANCAMENTOS);
      expect(result.map((item) => item.nome)).toEqual(['Brumadinho 165']);
    });

    it('resolves canonical typology labels accent-insensitively and preserves OR keywords', () => {
      expect(resolveCanonicalTipologiaFilter('2 quartos com suite')).toBe('2 quartos com suíte');
      expect(resolveCanonicalTipologiaFilter('studio')).toBe('Studio');
      expect(resolveCanonicalTipologiaFilter('')).toBe('Todas');
      expect(getTipologiaKeywords('2 quartos com suíte')).toEqual(['2 quartos', '2 suites']);
      expect(getTipologiaKeywords('Studio ou 1 quarto')).toEqual(['studio', '1 quarto']);
      expect(matchesTipologiaFilter('Studios, 1 quarto e 2 suítes', '2 quartos')).toBe(true);
      expect(CATALOG_TIPOLOGIA_FILTERS).toContain('2 quartos com suíte');
      expect(CATALOG_TIPOLOGIA_FILTERS).toContain('Studio ou 1 quarto');
      expect(CATALOG_TIPOLOGIA_FILTERS).toContain('Garden ou cobertura');
    });

    it('produces deterministic results across every guided typology and neighborhood combination', () => {
      for (const tipologia of ['Todas', ...GUIDED_TIPOLOGIA_OPTIONS]) {
        for (const neighborhood of ['', ...QUICK_NEIGHBORHOODS]) {
          const direct = filterLancamentos(neighborhood, 'Todos', LANCAMENTOS, tipologia);
          const resolved = filterLancamentos(
            neighborhood,
            'Todos',
            LANCAMENTOS,
            resolveCanonicalTipologiaFilter(tipologia),
          );
          expect(resolved.map((item) => item.slug)).toEqual(direct.map((item) => item.slug));
        }
      }
    });

    it('excludes non-matching launches and sorts by descending score for Investir', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'Investir');
      expect(result.map((item) => item.slug)).toEqual(['upside-square', 'brumadinho-165']);

      const minScore = getObjetivoMinScore('Investir');
      const scores = result.map((item) => scoreLancamentoForObjetivo(item, 'Investir'));
      expect(scores.every((score) => score >= minScore)).toBe(true);
      expect(scores).toEqual([...scores].sort((a, b) => b - a));
    });

    it('excludes non-matching launches for Sair do aluguel and Dar um upgrade', () => {
      const aluguel = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'Sair do aluguel');
      expect(aluguel.length).toBeGreaterThan(0);
      expect(aluguel.length).toBeLessThan(LANCAMENTOS.length);
      expect(aluguel.every((item) => matchesLancamentoForObjetivo(item, 'Sair do aluguel'))).toBe(
        true,
      );

      const upgrade = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'Dar um upgrade');
      expect(upgrade.length).toBeGreaterThan(0);
      expect(upgrade.length).toBeLessThan(LANCAMENTOS.length);
      expect(upgrade.every((item) => matchesLancamentoForObjetivo(item, 'Dar um upgrade'))).toBe(
        true,
      );
      expect(upgrade.some((item) => item.slug === 'brumadinho-165')).toBe(false);
    });

    it('treats unknown or empty objetivo values as inactive and keeps the full catalog', () => {
      const empty = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', '');
      const unknown = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'desconhecido');
      expect(empty).toHaveLength(LANCAMENTOS.length);
      expect(unknown).toHaveLength(LANCAMENTOS.length);
    });

    it('filters by dedicated bairroFilter independently and combines with keyword and tipologia', () => {
      const byBairro = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'santa-efigenia');
      expect(byBairro.length).toBeGreaterThan(0);
      expect(byBairro.every((item) => item.bairro === 'Santa Efigênia')).toBe(true);

      const combined = filterLancamentos(
        'Prime',
        'Todos',
        LANCAMENTOS,
        '2 quartos',
        null,
        'Estoril',
      );
      expect(combined.map((item) => item.slug)).toEqual(['prime-view']);

      const mismatchedBairro = filterLancamentos(
        'Prime',
        'Todos',
        LANCAMENTOS,
        '2 quartos',
        null,
        'Prado',
      );
      expect(mismatchedBairro).toHaveLength(0);
    });
  });

  describe('scoreLancamentoForObjetivo and rankLancamentosByObjetivo', () => {
    it('defines canonical OBJETIVO_OPTIONS and normalizes valid/invalid values', () => {
      expect(OBJETIVO_OPTIONS).toEqual(['Sair do aluguel', 'Dar um upgrade', 'Investir']);
      expect(normalizeObjetivoFilter('investir')).toBe('Investir');
      expect(normalizeObjetivoFilter('Sair do aluguel')).toBe('Sair do aluguel');
      expect(normalizeObjetivoFilter('DAR UM UPGRADE')).toBe('Dar um upgrade');
      expect(normalizeObjetivoFilter('desconhecido')).toBeNull();
      expect(normalizeObjetivoFilter('')).toBeNull();
      expect(normalizeObjetivoFilter(null)).toBeNull();
      expect(getObjetivoMinScore('desconhecido')).toBe(0);
    });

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

  describe('table validity helpers and normalizeLancamento', () => {
    it('validates and formats ISO calendar dates in pt-BR', () => {
      expect(isValidIsoCalendarDate('2026-11-30')).toBe(true);
      expect(isValidIsoCalendarDate('2026-02-30')).toBe(false);
      expect(isValidIsoCalendarDate('30/11/2026')).toBe(false);
      expect(formatIsoDatePtBr('2026-11-30')).toBe('30/11/2026');
    });

    it('computes calendar date in America/Sao_Paulo timezone deterministically', () => {
      // 2026-12-01T01:30:00Z is still 2026-11-30T22:30:00 in America/Sao_Paulo (UTC-3)
      expect(getTodaySaoPauloIsoDate(new Date('2026-12-01T01:30:00Z'))).toBe('2026-11-30');
      expect(getTodaySaoPauloIsoDate(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12-01');
    });

    it('parses tabelaReferencia and tabelaValidaAte from observacao fallback text', () => {
      expect(
        parseTableValidityFromObservacao(
          'Simulação baseada na Tabela nº 03/2026 (válida até 30/11/2026).',
        ),
      ).toEqual({
        tabelaReferencia: 'Tabela nº 03/2026',
        tabelaValidaAte: '2026-11-30',
      });

      expect(parseTableValidityFromObservacao('Sem data de validade.')).toEqual({});
    });

    it('preserves tabelaReferencia and tabelaValidaAte in normalizeLancamento', () => {
      const normalized = normalizeLancamento('upside-square', {
        nome: 'Upside Square',
        fluxoDireto: {
          modelo: 'Compra direta com a incorporadora',
          valorPadrao: 596403,
          valorMinimo: 596403,
          valorMaximo: 1979666,
          passo: 2000,
          sinalPercentual: 8,
          sinalParcelas: 1,
          prazosMeses: [37],
          planoHibridoMensalPercentual: 10,
          planoHibridoAnualPercentual: 2.8,
          planoHibridoAnuaisMeses: [6, 12, 18, 24, 30],
          planoHibridoChavesPercentual: 68,
          inccSimuladoAnual: 0.05,
          tabelaReferencia: '  Tabela nº 03/2026  ',
          tabelaValidaAte: ' 2026-11-30 ',
          observacao: 'Teste',
        },
      });

      expect(normalized.fluxoDireto?.tabelaReferencia).toBe('Tabela nº 03/2026');
      expect(normalized.fluxoDireto?.tabelaValidaAte).toBe('2026-11-30');
    });

    it('resolves expired table info for expired, current-day, future, missing, and observacao-fallback dates', () => {
      const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

      // Expired: 2026-12-01 in Sao Paulo vs tabelaValidaAte 2026-11-30
      expect(resolveExpiredTableInfo(upsideSquare, new Date('2026-12-01T12:00:00Z'))).toEqual({
        label: 'Tabela nº 03/2026',
        validUntilIso: '2026-11-30',
        formattedDate: '30/11/2026',
      });

      // Current-day boundary in Sao Paulo (2026-12-01T01:30:00Z is still 2026-11-30 in America/Sao_Paulo)
      expect(resolveExpiredTableInfo(upsideSquare, new Date('2026-12-01T01:30:00Z'))).toBeNull();

      // Future date
      expect(resolveExpiredTableInfo(primeView, new Date('2026-12-14T12:00:00Z'))).toBeNull();

      // Missing fluxoDireto or missing dates
      expect(resolveExpiredTableInfo(null, new Date('2026-12-14T12:00:00Z'))).toBeNull();
      expect(
        resolveExpiredTableInfo({ fluxoDireto: undefined }, new Date('2026-12-14T12:00:00Z')),
      ).toBeNull();
      expect(
        resolveExpiredTableInfo(
          {
            fluxoDireto: {
              ...upsideSquare.fluxoDireto!,
              tabelaReferencia: undefined,
              tabelaValidaAte: undefined,
              observacao: 'Sem data de validade informada.',
            },
          },
          new Date('2026-12-14T12:00:00Z'),
        ),
      ).toBeNull();

      // Fallback parsing from observacao when tabelaValidaAte is omitted or invalid
      expect(
        resolveExpiredTableInfo(
          {
            fluxoDireto: {
              ...upsideSquare.fluxoDireto!,
              tabelaReferencia: undefined,
              tabelaValidaAte: 'invalid-date',
              observacao: 'Condições da Tabela nº 02/2026 (válida até 15/10/2026).',
            },
          },
          new Date('2026-12-14T12:00:00Z'),
        ),
      ).toEqual({
        label: 'Tabela nº 02/2026',
        validUntilIso: '2026-10-15',
        formattedDate: '15/10/2026',
      });
    });

    it('builds contextual WhatsApp messages for expired and non-expired tables', () => {
      const target = { nome: 'Upside Square', bairro: 'Santa Efigênia' };
      expect(
        buildExpiredTableWhatsAppMessage(target, {
          label: 'Tabela nº 03/2026',
          validUntilIso: '2026-11-30',
          formattedDate: '30/11/2026',
        }),
      ).toBe(
        'Oi! Vi que a Tabela nº 03/2026 do Upside Square (Santa Efigênia) venceu em 30/11/2026. Gostaria de receber a tabela vigente atualizada.',
      );
      expect(buildExpiredTableWhatsAppMessage(target, null)).toBe(
        'Oi! Gostaria de receber a tabela vigente atualizada do Upside Square (Santa Efigênia).',
      );
    });
  });
});
