import {
  CATALOG_TIPOLOGIA_FILTERS,
  GUIDED_TIPOLOGIA_OPTIONS,
  getTipologiaKeywords,
  matchesTipologiaFilter,
  resolveCanonicalTipologiaFilter,
  resolveKnownTipologia,
} from './filter-taxonomy';
import {
  buildExpiredTableWhatsAppMessage,
  buildWhatsAppUrl,
  deriveAvailableTipologias,
  filterLancamentos,
  formatCurrencyBRL,
  formatIsoDatePtBr,
  getObjetivoMinScore,
  getTodaySaoPauloIsoDate,
  isValidIsoCalendarDate,
  LANCAMENTOS,
  type LancamentoListSummary,
  matchesLancamentoForObjetivo,
  matchesPriceTier,
  normalizeLaunchSortOrder,
  normalizeObjetivoFilter,
  normalizePriceTierFilter,
  OBJETIVO_OPTIONS,
  parseAreaBoundsSqm,
  parseDeliveryDateSortKey,
  parseTableValidityFromObservacao,
  PRICE_TIER_OPTIONS,
  QUICK_NEIGHBORHOODS,
  rankLancamentosByObjetivo,
  resolveExpiredTableInfo,
  scoreLancamentoForObjetivo,
  sortLancamentos,
  toLancamentoListSummary,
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

    it('matches all 3 launches for 2 quartos com suíte including Upside Square (2 suítes)', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, '2 quartos com suíte');
      expect(result.map((item) => item.nome)).toEqual(['Prime View', 'Upside Square', 'Horizon']);
    });

    it('matches all 4 launches for Studio ou 1 quarto including Prime View and Horizon', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, 'Studio ou 1 quarto');
      expect(result.map((item) => item.nome)).toEqual([
        'Prime View',
        'Upside Square',
        'Horizon',
        'Brumadinho 165',
      ]);

      const summaryResult = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS.map(toLancamentoListSummary),
        'Studio ou 1 quarto',
      );
      expect(summaryResult.map((item) => item.nome)).toEqual([
        'Prime View',
        'Upside Square',
        'Horizon',
        'Brumadinho 165',
      ]);
    });

    it('matches Prime View, Upside Square, and Horizon for 1 quarto and excludes Brumadinho 165', () => {
      const result = filterLancamentos('', 'Todos', LANCAMENTOS, '1 quarto');
      expect(result.map((item) => item.nome)).toEqual(['Prime View', 'Upside Square', 'Horizon']);

      const summaryResult = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS.map(toLancamentoListSummary),
        '1 quarto',
      );
      expect(summaryResult.map((item) => item.nome)).toEqual([
        'Prime View',
        'Upside Square',
        'Horizon',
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

    it('resolves canonical typology labels accent-insensitively and exposes 6 distinct catalog filters', () => {
      expect(resolveCanonicalTipologiaFilter('2 quartos com suite')).toBe('2 quartos com suíte');
      expect(resolveCanonicalTipologiaFilter('2 suites')).toBe('2 quartos');
      expect(resolveCanonicalTipologiaFilter('2 suítes')).toBe('2 quartos');
      expect(resolveCanonicalTipologiaFilter('studio')).toBe('Studio');
      expect(resolveCanonicalTipologiaFilter('')).toBe('Todas');
      expect(getTipologiaKeywords('2 quartos com suíte')).toEqual(['2 quartos', '2 suites']);
      expect(getTipologiaKeywords('Studio ou 1 quarto')).toEqual(['studio', '1 quarto']);
      expect(matchesTipologiaFilter('Studios, 1 quarto e 2 suítes', '2 quartos')).toBe(true);
      expect(CATALOG_TIPOLOGIA_FILTERS).toEqual([
        'Todas',
        'Studio',
        '1 quarto',
        '2 quartos',
        'Garden',
        'Cobertura',
      ]);
      expect(CATALOG_TIPOLOGIA_FILTERS).not.toContain('2 quartos com suíte');
    });

    it('resolves known typology labels and aliases via resolveKnownTipologia while returning null for Todas and unknown queries', () => {
      expect(resolveKnownTipologia('2 quartos')).toBe('2 quartos');
      expect(resolveKnownTipologia('2 suítes')).toBe('2 quartos');
      expect(resolveKnownTipologia('2 suites')).toBe('2 quartos');
      expect(resolveKnownTipologia('1 quarto')).toBe('1 quarto');
      expect(resolveKnownTipologia('studio')).toBe('Studio');
      expect(resolveKnownTipologia('garden')).toBe('Garden');
      expect(resolveKnownTipologia('cobertura')).toBe('Cobertura');
      expect(resolveKnownTipologia('Studio ou 1 quarto')).toBe('Studio ou 1 quarto');
      expect(resolveKnownTipologia('2 quartos com suite')).toBe('2 quartos com suíte');
      expect(resolveKnownTipologia('Garden ou cobertura')).toBe('Garden ou cobertura');
      expect(resolveKnownTipologia('Todas')).toBeNull();
      expect(resolveKnownTipologia('todas')).toBeNull();
      expect(resolveKnownTipologia('')).toBeNull();
      expect(resolveKnownTipologia(null)).toBeNull();
      expect(resolveKnownTipologia(undefined)).toBeNull();
      expect(resolveKnownTipologia('Prime View')).toBeNull();
      expect(resolveKnownTipologia('Estoril')).toBeNull();
      expect(resolveKnownTipologia('2 quartos Estoril')).toBeNull();
    });

    it('matches typology filters consistently with and without structured availableTipologias', () => {
      // With structured tipologiasDisponiveis
      expect(
        matchesTipologiaFilter('Resumo genérico', '1 quarto', ['1 quarto', '2 quartos', 'Garden']),
      ).toBe(true);
      expect(matchesTipologiaFilter('Resumo genérico', '1 quarto', ['Studio'])).toBe(false);
      expect(matchesTipologiaFilter('Resumo genérico', '2 suítes', ['2 quartos'])).toBe(true);
      expect(matchesTipologiaFilter('Resumo genérico', '2 quartos', ['Studio'])).toBe(false);

      // Without structured tipologiasDisponiveis (text fallback including one-bedroom range rule)
      expect(matchesTipologiaFilter('1 e 2 quartos com suíte', '1 quarto')).toBe(true);
      expect(matchesTipologiaFilter('1 a 3 quartos', '1 quarto')).toBe(true);
      expect(matchesTipologiaFilter('1 ou 2 quartos', 'Studio ou 1 quarto')).toBe(true);
      expect(matchesTipologiaFilter('Studios', '1 quarto')).toBe(false);
      expect(matchesTipologiaFilter('1 e 2 quartos com suíte', '2 suítes')).toBe(true);
      expect(matchesTipologiaFilter('Studios, 1 quarto e 2 suítes', '2 quartos')).toBe(true);
    });

    it('matches typology q terms in filterLancamentos identically to the Tipologia dropdown across full and summary items', () => {
      const summaries = LANCAMENTOS.map(toLancamentoListSummary);
      const queries: readonly [string, string][] = [
        ['2 quartos', '2 quartos'],
        ['2 suítes', '2 quartos'],
        ['2 suites', '2 quartos'],
        ['1 quarto', '1 quarto'],
        ['studio', 'Studio'],
        ['garden', 'Garden'],
        ['cobertura', 'Cobertura'],
        ['Studio ou 1 quarto', 'Studio ou 1 quarto'],
        ['2 quartos com suíte', '2 quartos com suíte'],
        ['Garden ou cobertura', 'Garden ou cobertura'],
      ];

      for (const [queryTerm, canonicalTipologia] of queries) {
        const expectedSlugs = filterLancamentos('', 'Todos', LANCAMENTOS, canonicalTipologia).map(
          (item) => item.slug,
        );
        const fromFullQ = filterLancamentos(queryTerm, 'Todos', LANCAMENTOS).map(
          (item) => item.slug,
        );
        const fromSummaryQ = filterLancamentos(queryTerm, 'Todos', summaries).map(
          (item) => item.slug,
        );
        expect(fromFullQ).toEqual(expectedSlugs);
        expect(fromSummaryQ).toEqual(expectedSlugs);
      }

      expect(filterLancamentos('2 quartos', 'Todos', summaries).map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
      ]);
      expect(filterLancamentos('1 quarto', 'Todos', summaries).map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
      ]);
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

    it('returns residential launches for Sair do aluguel, excludes Brumadinho 165, and preserves Dar um upgrade', () => {
      const aluguel = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'Sair do aluguel');
      expect(aluguel.map((item) => item.slug)).toEqual(['horizon', 'prime-view']);
      expect(aluguel.some((item) => item.slug === 'brumadinho-165')).toBe(false);
      expect(aluguel.every((item) => matchesLancamentoForObjetivo(item, 'Sair do aluguel'))).toBe(
        true,
      );

      const aluguelSummaries = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS.map(toLancamentoListSummary),
        'Todas',
        'Sair do aluguel',
      );
      expect(aluguelSummaries.map((item) => item.slug)).toEqual(['horizon', 'prime-view']);
      const aluguelMinScore = getObjetivoMinScore('Sair do aluguel');
      const aluguelScores = aluguelSummaries.map((item) =>
        scoreLancamentoForObjetivo(item, 'Sair do aluguel'),
      );
      expect(aluguelScores.every((score) => score >= aluguelMinScore)).toBe(true);
      expect(aluguelScores).toEqual([...aluguelScores].sort((a, b) => b - a));

      const upgrade = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', 'Dar um upgrade');
      expect(upgrade.length).toBeGreaterThan(0);
      expect(upgrade.length).toBeLessThan(LANCAMENTOS.length);
      expect(upgrade.every((item) => matchesLancamentoForObjetivo(item, 'Dar um upgrade'))).toBe(
        true,
      );
      expect(upgrade.some((item) => item.slug === 'brumadinho-165')).toBe(false);
    });

    it('carries structured goal metadata and derived typologies in toLancamentoListSummary without copying plantas', () => {
      const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;

      const primeViewSummary = toLancamentoListSummary(primeView);
      expect(primeViewSummary.tipologiasDisponiveis).toEqual([
        '1 quarto',
        '2 quartos',
        'Garden',
        'Cobertura',
      ]);
      expect(primeViewSummary.objetivosElegiveis).toEqual(['Sair do aluguel', 'Dar um upgrade']);
      expect(primeViewSummary.financiamentoResidencial).toBe(true);
      expect('plantas' in primeViewSummary).toBe(false);

      const brumadinhoSummary = toLancamentoListSummary(brumadinho);
      expect(brumadinhoSummary.tipologiasDisponiveis).toEqual(['Studio']);
      expect(brumadinhoSummary.objetivosElegiveis).toEqual(['Investir']);
      expect(brumadinhoSummary.financiamentoResidencial).toBe(false);

      expect(
        deriveAvailableTipologias({
          quartos: '1 e 2 quartos com suíte',
          tipologias: 'Tipo e Garden',
          plantas: [],
        }),
      ).toEqual(['1 quarto', '2 quartos', 'Garden']);
    });

    it('remains backward-compatible with partial LancamentoListSummary objects lacking derived metadata', () => {
      const legacyResidential: LancamentoListSummary = {
        slug: 'legacy-residencial',
        nome: 'Legacy Residencial',
        bairro: 'Estoril',
        cidade: 'Belo Horizonte',
        badge: 'Lançamento',
        tags: ['Lazer completo'],
        quartos: '2 quartos com suíte',
        metragem: '55 m²',
        tipologias: 'Tipo',
        vagas: '1 vaga',
        precoAPartirDe: 460_000,
        entradaMinima: 30_000,
        resumo: 'Residencial compacto.',
        imagem: '/images/example.webp',
        imagemWidth: 640,
        imagemHeight: 400,
        imagemAlt: 'Legacy Residencial',
        diferenciais: [],
      };
      const legacyInvestorStudio: LancamentoListSummary = {
        ...legacyResidential,
        slug: 'legacy-studio',
        nome: 'Legacy Studio',
        quartos: 'Studios compactos',
        tipologias: 'Studio',
        precoAPartirDe: 310_000,
        entradaMinima: undefined,
      };

      expect(matchesLancamentoForObjetivo(legacyResidential, 'Sair do aluguel')).toBe(true);
      expect(matchesLancamentoForObjetivo(legacyInvestorStudio, 'Sair do aluguel')).toBe(false);
      expect(
        filterLancamentos('', 'Todos', [legacyResidential, legacyInvestorStudio], 'Studio').map(
          (item) => item.slug,
        ),
      ).toEqual(['legacy-studio']);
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

    it('filters by price tier and normalizes tier keys and labels', () => {
      expect(PRICE_TIER_OPTIONS.map((o) => o.label)).toEqual([
        'Qualquer valor',
        'Até R$ 350 mil',
        'Até R$ 500 mil',
        'R$ 350 mil a R$ 500 mil',
        'Acima de R$ 500 mil',
      ]);
      expect(normalizePriceTierFilter('Até R$ 500 mil')).toBe('ate-500k');
      expect(normalizePriceTierFilter('ate-350k')).toBe('ate-350k');
      expect(normalizePriceTierFilter('invalido')).toBe('all');

      expect(
        filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'Todos', 'ate-350k').map(
          (i) => i.slug,
        ),
      ).toEqual(['brumadinho-165']);

      expect(
        filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'Todos', 'ate-500k').map(
          (i) => i.slug,
        ),
      ).toEqual(['prime-view', 'horizon', 'brumadinho-165']);

      expect(
        filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'Todos', '350k-500k').map(
          (i) => i.slug,
        ),
      ).toEqual(['prime-view', 'horizon']);

      expect(
        filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'Todos', 'acima-500k').map(
          (i) => i.slug,
        ),
      ).toEqual(['upside-square']);

      expect(matchesPriceTier({ precoAPartirDe: undefined }, 'ate-500k')).toBe(false);
      expect(matchesPriceTier({ precoAPartirDe: undefined }, 'all')).toBe(true);
    });

    it('sorts by price, delivery date, and max area placing missing values last', () => {
      expect(normalizeLaunchSortOrder('Menor preço')).toBe('menor-preco');
      expect(normalizeLaunchSortOrder('entrega')).toBe('entrega');
      expect(normalizeLaunchSortOrder('desconhecido')).toBe('relevancia');

      expect(parseDeliveryDateSortKey('abril/2028')).toBe(2028 * 12 + 4);
      expect(parseDeliveryDateSortKey('novembro/2028')).toBe(2028 * 12 + 11);
      expect(parseDeliveryDateSortKey('Março/2030')).toBe(2030 * 12 + 3);
      expect(parseDeliveryDateSortKey(undefined)).toBeNull();

      expect(parseAreaBoundsSqm('49,38 a 103,54 m²')).toEqual({ min: 49.38, max: 103.54 });
      expect(parseAreaBoundsSqm('28,11 a ~29 m²')).toEqual({ min: 28.11, max: 29 });
      expect(parseAreaBoundsSqm('')).toBeNull();

      expect(
        filterLancamentos(
          '',
          'Todos',
          LANCAMENTOS,
          'Todas',
          null,
          'Todos',
          'all',
          'menor-preco',
        ).map((i) => i.nome),
      ).toEqual(['Brumadinho 165', 'Horizon', 'Prime View', 'Upside Square']);

      expect(
        filterLancamentos(
          '',
          'Todos',
          LANCAMENTOS,
          'Todas',
          null,
          'Todos',
          'all',
          'maior-preco',
        ).map((i) => i.nome),
      ).toEqual(['Upside Square', 'Prime View', 'Horizon', 'Brumadinho 165']);

      expect(
        filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, 'Todos', 'all', 'entrega').map(
          (i) => i.nome,
        ),
      ).toEqual(['Prime View', 'Horizon', 'Upside Square', 'Brumadinho 165']);

      expect(
        filterLancamentos(
          '',
          'Todos',
          LANCAMENTOS,
          'Todas',
          null,
          'Todos',
          'all',
          'maior-metragem',
        ).map((i) => i.nome),
      ).toEqual(['Upside Square', 'Prime View', 'Horizon', 'Brumadinho 165']);

      const originalSlugs = LANCAMENTOS.map((i) => i.slug);
      sortLancamentos(LANCAMENTOS, 'menor-preco');
      expect(LANCAMENTOS.map((i) => i.slug)).toEqual(originalSlugs);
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

  describe('table validity helpers', () => {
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
