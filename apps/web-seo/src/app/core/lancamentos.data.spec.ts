import { vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { calculateDirectFlow } from '../components/launches/launch-simulator.calculations';
import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from './format.utils';
import {
  buildWhatsAppUrl,
  filterLancamentos,
  formatCurrencyBRL,
  LANCAMENTOS,
  parseAreaRange,
  parseDeliveryInfo,
  parseParkingInfo,
  rankLancamentosByObjetivo,
  scoreLancamentoForObjetivo,
  sortLancamentos,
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

    it('matches normalized item.bairro via activeFilter case- and accent-insensitively', () => {
      expect(filterLancamentos('', 'Estoril', LANCAMENTOS).map((item) => item.slug)).toEqual([
        'prime-view',
      ]);
      expect(filterLancamentos('', 'Santa Efigênia', LANCAMENTOS).map((item) => item.slug)).toEqual(
        ['upside-square'],
      );
      expect(filterLancamentos('', 'Santa Efigenia', LANCAMENTOS).map((item) => item.slug)).toEqual(
        ['upside-square'],
      );
      expect(filterLancamentos('', 'santa efigenia', LANCAMENTOS).map((item) => item.slug)).toEqual(
        ['upside-square'],
      );
      expect(filterLancamentos('', 'Serrano', LANCAMENTOS).map((item) => item.slug)).toEqual([
        'horizon',
      ]);
      expect(filterLancamentos('', 'Prado', LANCAMENTOS).map((item) => item.slug)).toEqual([
        'brumadinho-165',
      ]);
      expect(filterLancamentos('', 'Buritis', LANCAMENTOS)).toEqual([]);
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

    it('filters by maxPrice, minArea, parking, and deliveryYear and sorts deterministically', () => {
      const budgetAndArea = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        maxPrice: 500_000,
        minArea: 45,
        sortBy: 'menor-preco',
      });
      expect(budgetAndArea.map((item) => item.slug)).toEqual(['horizon', 'prime-view']);

      // Combined maxPrice + minArea checks projected specBands rather than independent building bounds
      const upsideExcluded = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        maxPrice: 700_000,
        minArea: 45,
      });
      expect(upsideExcluded.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);

      const primeViewPenthouseExcluded = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS,
        'Todas',
        null,
        '',
        {
          maxPrice: 500_000,
          minArea: 100,
        },
      );
      expect(primeViewPenthouseExcluded).toEqual([]);

      // Projected summaries preserve identical combined band & parking filtering
      const summaries = LANCAMENTOS.map(toLancamentoSummary);
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          maxPrice: 700_000,
          minArea: 45,
        }).map((item) => item.slug),
      ).toEqual(['prime-view', 'horizon']);
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          maxPrice: 500_000,
          minArea: 100,
        }),
      ).toEqual([]);
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          maxPrice: 500_000,
          minArea: 45,
          sortBy: 'menor-preco',
        }).map((item) => item.slug),
      ).toEqual(['horizon', 'prime-view']);

      // Unpriced larger bands match via building price ceiling or linear interpolation
      for (const dataset of [LANCAMENTOS, summaries]) {
        const upTo1M50m2 = filterLancamentos('', 'Todos', dataset, 'Todas', null, '', {
          maxPrice: 1_000_000,
          minArea: 50,
        }).map((item) => item.slug);
        expect(upTo1M50m2).toEqual(['prime-view', 'upside-square', 'horizon']);

        const upTo1M70m2 = filterLancamentos('', 'Todos', dataset, 'Todas', null, '', {
          maxPrice: 1_000_000,
          minArea: 70,
        }).map((item) => item.slug);
        expect(upTo1M70m2).toEqual(['prime-view', 'horizon']);

        const upTo700k50m2 = filterLancamentos('', 'Todos', dataset, 'Todas', null, '', {
          maxPrice: 700_000,
          minArea: 50,
        }).map((item) => item.slug);
        expect(upTo700k50m2).toEqual(['prime-view', 'horizon']);

        const upTo700k70m2 = filterLancamentos('', 'Todos', dataset, 'Todas', null, '', {
          maxPrice: 700_000,
          minArea: 70,
        }).map((item) => item.slug);
        expect(upTo700k70m2).toEqual(['horizon']);
      }

      // Proportional scaling fallback when a launch has unpriced bands and no price ceiling
      const primeViewBase = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const primeViewWithoutCeiling = {
        ...toLancamentoSummary(primeViewBase),
        precoMaximo: undefined,
      };
      expect(
        filterLancamentos('', 'Todos', [primeViewWithoutCeiling], 'Todas', null, '', {
          maxPrice: 1_000_000,
          minArea: 70,
        }).map((item) => item.slug),
      ).toEqual(['prime-view']);
      expect(
        filterLancamentos('', 'Todos', [primeViewWithoutCeiling], 'Todas', null, '', {
          maxPrice: 500_000,
          minArea: 100,
        }),
      ).toEqual([]);

      const familyCriteria = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        minArea: 50,
        parking: 'com-vaga',
        deliveryYear: 2028,
      });
      expect(familyCriteria.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);

      const multiParking = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        parking: '2-ou-mais',
      });
      expect(multiParking.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);

      // Launches with "Sob consulta" parking remain visible when no explicit parking filter is set
      const noParkingFilter = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        parking: 'todas',
      });
      expect(noParkingFilter.some((item) => item.slug === 'upside-square')).toBe(true);

      // Included parking excludes Brumadinho 165 (optional) and Upside Square (on-request)
      const includedParking = filterLancamentos('', 'Todos', LANCAMENTOS, 'Todas', null, '', {
        parking: 'com-vaga',
      });
      expect(includedParking.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);

      // Included or optional parking surfaces Brumadinho 165 and Upside Square while excluding 'none'
      const includedOrOptionalParking = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS,
        'Todas',
        null,
        '',
        {
          parking: 'com-vaga-ou-opcional',
        },
      );
      expect(includedOrOptionalParking.map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
        'brumadinho-165',
      ]);

      const baseLaunch = LANCAMENTOS[0];
      if (!baseLaunch) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const noParkingFixture = [
        {
          ...baseLaunch,
          slug: 'sem-vaga-test',
          vagas: 'Sem vaga',
          parkingPolicy: undefined,
          maxIncludedParkingSpots: undefined,
        },
      ];
      expect(
        filterLancamentos('', 'Todos', noParkingFixture, 'Todas', null, '', {
          parking: 'com-vaga-ou-opcional',
        }),
      ).toEqual([]);
    });
  });

  describe('metadata parsers and sortLancamentos', () => {
    it('parses metragem bounds including decimal commas and tilde prefixes', () => {
      expect(parseAreaRange('28,11 a ~29 m²')).toEqual({ minArea: 28.11, maxArea: 29 });
      expect(parseAreaRange('49,38 a 103,54 m²')).toEqual({ minArea: 49.38, maxArea: 103.54 });
      expect(parseAreaRange('30,10 a 122,25 m²')).toEqual({ minArea: 30.1, maxArea: 122.25 });
      expect(parseAreaRange('Sob consulta')).toEqual({ minArea: null, maxArea: null });
    });

    it('parses vagas strings including Sob consulta, optional parking, and multi-spot text', () => {
      expect(parseParkingInfo('Sob consulta conforme tipologia')).toEqual({
        policy: 'on-request',
        maxIncludedParkingSpots: 0,
        hasParking: false,
        hasMultipleParking: false,
      });
      expect(parseParkingInfo('1 e 2 vagas')).toEqual({
        policy: 'included',
        maxIncludedParkingSpots: 2,
        hasParking: true,
        hasMultipleParking: true,
      });
      expect(parseParkingInfo('1 vaga (2 nas garden; PNE sem vaga)')).toEqual({
        policy: 'included',
        maxIncludedParkingSpots: 2,
        hasParking: true,
        hasMultipleParking: true,
      });
      expect(parseParkingInfo('12 carro e 18 moto (opcionais)')).toEqual({
        policy: 'optional',
        maxIncludedParkingSpots: 0,
        hasParking: false,
        hasMultipleParking: false,
      });
      expect(parseParkingInfo('12 carro e 18 moto')).toEqual({
        policy: 'optional',
        maxIncludedParkingSpots: 0,
        hasParking: false,
        hasMultipleParking: false,
      });
      expect(parseParkingInfo('1 vaga opcional')).toEqual({
        policy: 'optional',
        maxIncludedParkingSpots: 0,
        hasParking: false,
        hasMultipleParking: false,
      });
      expect(parseParkingInfo('Sem vaga')).toEqual({
        policy: 'none',
        maxIncludedParkingSpots: 0,
        hasParking: false,
        hasMultipleParking: false,
      });
    });

    it('parses Portuguese delivery dates and handles missing entrega gracefully', () => {
      expect(parseDeliveryInfo('Março/2030')).toEqual({
        deliveryYear: 2030,
        deliverySortKey: 203003,
      });
      expect(parseDeliveryInfo('abril/2028')).toEqual({
        deliveryYear: 2028,
        deliverySortKey: 202804,
      });
      expect(parseDeliveryInfo('novembro/2028')).toEqual({
        deliveryYear: 2028,
        deliverySortKey: 202811,
      });
      expect(parseDeliveryInfo(undefined)).toEqual({
        deliveryYear: null,
        deliverySortKey: null,
      });
    });

    it('sorts deterministically across all modes and places items with missing values last', () => {
      const base = LANCAMENTOS[0];
      if (!base) {
        throw new Error('Expected LANCAMENTOS[0] fixture');
      }
      const missingPrice = {
        ...base,
        slug: 'sem-preco',
        precoAPartirDe: undefined,
        metragem: 'Sob consulta',
        entrega: undefined,
      };
      const catalogWithMissing = [missingPrice, ...LANCAMENTOS];

      expect(sortLancamentos(catalogWithMissing, 'menor-preco').map((item) => item.slug)).toEqual([
        'brumadinho-165',
        'horizon',
        'prime-view',
        'upside-square',
        'sem-preco',
      ]);

      expect(sortLancamentos(catalogWithMissing, 'maior-preco').map((item) => item.slug)).toEqual([
        'upside-square',
        'prime-view',
        'horizon',
        'brumadinho-165',
        'sem-preco',
      ]);

      expect(
        sortLancamentos(catalogWithMissing, 'maior-metragem').map((item) => item.slug),
      ).toEqual(['upside-square', 'prime-view', 'horizon', 'brumadinho-165', 'sem-preco']);

      // Brumadinho 165 and sem-preco both lack entrega and stay last in stable order
      expect(
        sortLancamentos(catalogWithMissing, 'entrega-proxima').map((item) => item.slug),
      ).toEqual(['prime-view', 'horizon', 'upside-square', 'sem-preco', 'brumadinho-165']);

      // Relevance preserves rankLancamentosByObjetivo
      expect(sortLancamentos(LANCAMENTOS, 'relevancia', 'Investir').map((i) => i.slug)).toEqual(
        rankLancamentosByObjetivo(LANCAMENTOS, 'Investir').map((i) => i.slug),
      );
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
        expect(summary['parkingPolicy']).toBe(launch.parkingPolicy);
        expect(summary['precoMaximo']).toBe(launch.fluxoDireto?.valorMaximo);
        expect(Array.isArray(summary['specBands'])).toBe(true);
      }

      const upsideSummary = toLancamentoSummary(
        LANCAMENTOS.find((item) => item.slug === 'upside-square')!,
      );
      expect(upsideSummary.parkingPolicy).toBe('on-request');
      expect(upsideSummary.maxIncludedParkingSpots).toBe(0);
      expect(upsideSummary.specBands).toContainEqual({
        minArea: 30.1,
        maxArea: 35.33,
        minPrice: 596403,
      });
      expect(upsideSummary.specBands).toContainEqual({
        minArea: 58.66,
        maxArea: 58.66,
        minPrice: 895839,
      });
    });

    it('derives normalized stageSlug, amenitySlugs, maxSuites, and maxBathrooms on summaries and filters consistently', () => {
      const summaries = LANCAMENTOS.map(toLancamentoSummary);
      const bySlug = new Map(summaries.map((item) => [item.slug, item]));

      expect(bySlug.get('prime-view')).toMatchObject({
        stageSlug: 'lancamento',
        maxSuites: 1,
        maxBathrooms: 2,
      });
      expect(bySlug.get('prime-view')?.amenitySlugs).toEqual(
        expect.arrayContaining([
          'piscina',
          'academia',
          'coworking',
          'pet-place',
          'espaco-gourmet',
          'portaria-24h',
        ]),
      );

      expect(bySlug.get('upside-square')).toMatchObject({
        stageSlug: 'lancamento',
        maxSuites: 2,
        maxBathrooms: 3,
      });
      expect(bySlug.get('upside-square')?.amenitySlugs).toEqual(
        expect.arrayContaining([
          'piscina',
          'academia',
          'coworking',
          'pet-place',
          'espaco-gourmet',
          'portaria-24h',
        ]),
      );

      expect(bySlug.get('brumadinho-165')).toMatchObject({
        stageSlug: 'pre-lancamento',
        maxSuites: 0,
        maxBathrooms: 1,
      });
      expect(bySlug.get('brumadinho-165')?.amenitySlugs).toEqual(
        expect.arrayContaining(['academia', 'espaco-gourmet']),
      );
      expect(bySlug.get('brumadinho-165')?.amenitySlugs).not.toContain('piscina');

      // Stage filter
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          stage: 'pre-lancamento',
        }).map((i) => i.slug),
      ).toEqual(['brumadinho-165']);

      // Amenities filter uses AND semantics across selected slugs
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          amenities: ['piscina', 'pet-place'],
        }).map((i) => i.slug),
      ).toEqual(['prime-view', 'upside-square']);

      // Suites & bathrooms filters
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', { minSuites: 2 }).map(
          (i) => i.slug,
        ),
      ).toEqual(['upside-square']);
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', { minBathrooms: 2 }).map(
          (i) => i.slug,
        ),
      ).toEqual(['prime-view', 'upside-square', 'horizon']);

      // Min-max price range excludes launches whose max price is below minPrice
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          minPrice: 500_000,
          maxPrice: 700_000,
        }).map((i) => i.slug),
      ).toEqual(['prime-view', 'upside-square', 'horizon']);

      // Combined minPrice + maxPrice + minArea evaluates specBands
      expect(
        filterLancamentos('', 'Todos', summaries, 'Todas', null, '', {
          minPrice: 1_000_000,
          maxPrice: 1_200_000,
          minArea: 50,
        }).map((i) => i.slug),
      ).toContain('upside-square');
    });
  });

  describe('catalog and neighborhood guide spec integrity', () => {
    function collectDeclaredPlanUnitNumbers(
      plantas: readonly { readonly unidades?: string }[],
    ): Set<string> {
      const units = new Set<string>();
      for (const planta of plantas) {
        if (!planta.unidades) {
          continue;
        }
        const normalized = normalizeSearchText(planta.unidades);
        // Handle explicit ranges like "apts 401 a 404" or "apts 612 a 1412"
        for (const rangeMatch of normalized.matchAll(/\b(\d{3,4})\s+a\s+(\d{3,4})\b/g)) {
          const start = Number.parseInt(rangeMatch[1] ?? '', 10);
          const end = Number.parseInt(rangeMatch[2] ?? '', 10);
          if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
            units.add(String(start));
            units.add(String(end));
            // Same-floor contiguous range (e.g. 401 a 404)
            if (end - start <= 20) {
              for (let n = start; n <= end; n++) {
                units.add(String(n));
              }
            }
          }
        }
        // Individual 3- or 4-digit unit numbers (e.g. "Unidade 106", "Apt 1502")
        for (const tokenMatch of normalized.matchAll(/\b(\d{3,4})\b/g)) {
          if (tokenMatch[1]) {
            units.add(tokenMatch[1]);
          }
        }
      }
      return units;
    }

    function collectLaunchCopyTexts(launch: (typeof LANCAMENTOS)[number]): string[] {
      const texts: string[] = [launch.resumo, ...launch.diferenciais];
      for (const pilar of launch.pilares ?? []) {
        texts.push(...pilar.itens);
        for (const subgrupo of pilar.subgrupos ?? []) {
          texts.push(...subgrupo.itens);
        }
      }
      for (const faq of launch.faqs ?? []) {
        texts.push(faq.pergunta, faq.resposta);
      }
      return texts;
    }

    it('ensures published launches declare non-empty construtora and entrega metadata', () => {
      const publishedLaunches = LANCAMENTOS.filter((launch) => launch.published !== false);
      expect(publishedLaunches.length).toBeGreaterThan(0);

      for (const launch of publishedLaunches) {
        expect(
          launch.construtora?.trim().length ?? 0,
          `${launch.slug} construtora`,
        ).toBeGreaterThan(0);
        expect(launch.entrega?.trim().length ?? 0, `${launch.slug} entrega`).toBeGreaterThan(0);
      }
    });

    it('ensures fluxoDireto.valorMinimo respects precoAPartirDe and valid simulator bounds', () => {
      for (const launch of LANCAMENTOS) {
        if (!launch.fluxoDireto) {
          continue;
        }
        const { valorMinimo, valorPadrao, valorMaximo } = launch.fluxoDireto;
        if (typeof launch.precoAPartirDe === 'number') {
          expect(
            valorMinimo,
            `${launch.slug} fluxoDireto.valorMinimo must be >= precoAPartirDe`,
          ).toBeGreaterThanOrEqual(launch.precoAPartirDe);
        }
        expect(valorPadrao, `${launch.slug} valorPadrao >= valorMinimo`).toBeGreaterThanOrEqual(
          valorMinimo,
        );
        expect(valorMaximo, `${launch.slug} valorMaximo >= valorPadrao`).toBeGreaterThanOrEqual(
          valorPadrao,
        );
      }
    });

    it('ensures unit numbers cited in launch copy exist in declared floor plans', () => {
      const unitReferencePattern = /\b(?:apto?\.?|apartamento|unidade)\s+(\d{3,4})\b/gi;

      for (const launch of LANCAMENTOS) {
        if (!launch.plantas || launch.plantas.length === 0) {
          continue;
        }
        const declaredUnits = collectDeclaredPlanUnitNumbers(launch.plantas);
        if (declaredUnits.size === 0) {
          continue;
        }

        for (const text of collectLaunchCopyTexts(launch)) {
          for (const match of text.matchAll(unitReferencePattern)) {
            const citedUnit = match[1];
            if (citedUnit) {
              expect(
                declaredUnits.has(citedUnit),
                `${launch.slug} cites unit "${match[0]}" not found in declared floor plans`,
              ).toBe(true);
            }
          }
        }
      }
    });

    it('prevents blanket all-units balcony claims when floor plans include non-balcony units', () => {
      const blanketBalconyPattern =
        /\b(?:varandas?\s+em\s+todas\s+as\s+unidades|todas\s+com\s+varanda)\b/i;

      for (const launch of LANCAMENTOS) {
        if (!launch.plantas || launch.plantas.length === 0) {
          continue;
        }
        const allPlansMentionBalcony = launch.plantas.every((planta) =>
          normalizeSearchText(
            `${planta.titulo} ${planta.quartos} ${planta.destaque ?? ''}`,
          ).includes('varanda'),
        );
        if (allPlansMentionBalcony) {
          continue;
        }

        for (const text of collectLaunchCopyTexts(launch)) {
          expect(
            blanketBalconyPattern.test(normalizeSearchText(text)),
            `${launch.slug} must not claim balconies in all units when some floor plans omit balconies`,
          ).toBe(false);
        }
      }
    });

    it('keeps neighborhood guide claims consistent with matched or nearby launches', () => {
      const publishedLaunches = LANCAMENTOS.filter((launch) => launch.published !== false);

      for (const bairro of BAIRROS_BH) {
        const directMatches = publishedLaunches.filter((launch) =>
          bairro.matchBairros.some(
            (name) => normalizeSearchText(name) === normalizeSearchText(launch.bairro),
          ),
        );
        const nearbyMatches = publishedLaunches.filter((launch) =>
          (bairro.nearbyBairros ?? []).some(
            (name) => normalizeSearchText(name) === normalizeSearchText(launch.bairro),
          ),
        );
        const relevantLaunches = directMatches.length > 0 ? directMatches : nearbyMatches;
        if (relevantLaunches.length === 0) {
          continue;
        }

        const guideText = normalizeSearchText(
          [bairro.perfilImoveis, ...bairro.faqs.map((faq) => faq.resposta)].join(' '),
        );

        const launchesMentionBalcony = relevantLaunches.some((launch) => {
          const planText = (launch.plantas ?? [])
            .map((p) => `${p.titulo} ${p.quartos} ${p.destaque ?? ''}`)
            .join(' ');
          return normalizeSearchText(`${launch.tipologias} ${planText}`).includes('varanda');
        });
        if (!launchesMentionBalcony) {
          expect(
            /\bvarandas?\b/.test(guideText),
            `bairro:${bairro.slug} claims balconies not present in matched/nearby launches`,
          ).toBe(false);
        }

        const launchesClaimFurnishedLeisure = relevantLaunches.some((launch) =>
          /\b(?:mobiliad[oa]s?|decorad[oa]s?)\b/.test(
            normalizeSearchText(
              [
                launch.resumo,
                ...launch.diferenciais,
                ...(launch.pilares ?? []).flatMap((p) => p.itens),
              ].join(' '),
            ),
          ),
        );
        if (!launchesClaimFurnishedLeisure) {
          expect(
            /\blazer\s+completo\s+entregue\s+(?:mobiliad[oa]|decorad[oa])\b/.test(guideText),
            `bairro:${bairro.slug} claims furnished/decorated leisure not declared by matched/nearby launches`,
          ).toBe(false);
        }

        const launchesOfferThreeBedrooms = relevantLaunches.some((launch) => {
          const bedroomText = normalizeSearchText(
            [
              launch.quartos,
              launch.tipologias,
              ...(launch.plantas ?? []).map((p) => `${p.categoria} ${p.quartos}`),
            ].join(' '),
          );
          return /\b3\s+(?:quartos|suites)\b/.test(bedroomText);
        });
        if (!launchesOfferThreeBedrooms) {
          expect(
            /\b3\s+quartos\b/.test(guideText),
            `bairro:${bairro.slug} advertises 3-bedroom inventory not offered by matched/nearby launches`,
          ).toBe(false);
        }
      }
    });
  });

  describe('catalog pricing, installment, and typology consistency', () => {
    it('ensures every fluxoDireto hybrid plan sums to 100% and aligns with entradaMinima', () => {
      for (const launch of LANCAMENTOS) {
        const fluxo = launch.fluxoDireto;
        if (!fluxo) continue;

        expect(fluxo.prazosMeses.length, `${launch.slug} must define prazosMeses`).toBeGreaterThan(
          0,
        );
        expect(fluxo.valorMinimo).toBeLessThanOrEqual(fluxo.valorPadrao);
        expect(fluxo.valorPadrao).toBeLessThanOrEqual(fluxo.valorMaximo);

        const hybridTotal =
          fluxo.sinalPercentual +
          fluxo.planoHibridoMensalPercentual +
          fluxo.planoHibridoAnualPercentual * fluxo.planoHibridoAnuaisMeses.length +
          fluxo.planoHibridoChavesPercentual;
        expect(hybridTotal, `${launch.slug} hybrid percentages must sum to 100`).toBeCloseTo(
          100,
          6,
        );

        if (typeof launch.precoAPartirDe === 'number' && typeof launch.entradaMinima === 'number') {
          const direct = calculateDirectFlow({
            propertyValue: launch.precoAPartirDe,
            planType: 'hybrid',
            termMonths: fluxo.prazosMeses[0]!,
            inccRate: 0,
            config: fluxo,
          });
          expect(launch.entradaMinima, `${launch.slug} entradaMinima must match sinalTotal`).toBe(
            direct.sinalTotal,
          );
        }

        if (fluxo.planosDisponiveis) {
          expect(
            fluxo.planosDisponiveis.length,
            `${launch.slug} planosDisponiveis must be non-empty`,
          ).toBeGreaterThan(0);
          if (fluxo.planoPadrao) {
            expect(
              fluxo.planosDisponiveis,
              `${launch.slug} planoPadrao must be included in planosDisponiveis`,
            ).toContain(fluxo.planoPadrao);
          }
        }
      }
    });

    it('declares explicit published direct plans for all four launches', () => {
      const bySlug = (slug: string) => LANCAMENTOS.find((item) => item.slug === slug)?.fluxoDireto;

      for (const slug of ['prime-view', 'upside-square', 'horizon']) {
        const fluxo = bySlug(slug);
        expect(fluxo?.planosDisponiveis, `${slug} planosDisponiveis`).toEqual(['hybrid']);
        expect(fluxo?.planoPadrao, `${slug} planoPadrao`).toBe('hybrid');
      }

      const brumadinho = bySlug('brumadinho-165');
      expect(brumadinho?.planosDisponiveis).toEqual(['equal', 'hybrid']);
      expect(brumadinho?.planoPadrao).toBe('equal');
    });

    it('ensures precoMetroQuadrado is compatible with precoAPartirDe and metragem', () => {
      const brlAmountPattern = /R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)/gi;
      const roundingTolerance = 0.02;
      let checkedCount = 0;

      for (const launch of LANCAMENTOS) {
        if (
          !launch.precoMetroQuadrado ||
          typeof launch.precoAPartirDe !== 'number' ||
          launch.precoAPartirDe <= 0
        ) {
          continue;
        }

        const { maxArea } = parseAreaRange(launch.metragem);
        if (maxArea === null) {
          continue;
        }

        const rates = Array.from(launch.precoMetroQuadrado.matchAll(brlAmountPattern))
          .map((match) => Number.parseFloat(match[1]!.replace(/\./g, '').replace(',', '.')))
          .filter((value) => Number.isFinite(value) && value > 0);
        if (rates.length === 0) {
          continue;
        }

        checkedCount += 1;
        const minClaimedRate = Math.min(...rates);
        const maxImpliedFloor = minClaimedRate * maxArea;
        const minAllowedFloor = launch.precoAPartirDe * (1 - roundingTolerance);

        expect(
          maxImpliedFloor,
          `${launch.slug} precoMetroQuadrado ("${launch.precoMetroQuadrado}") implies at most R$ ${Math.round(maxImpliedFloor)} over ${maxArea} m², below precoAPartirDe (${launch.precoAPartirDe})`,
        ).toBeGreaterThanOrEqual(minAllowedFloor);
      }

      expect(checkedCount).toBeGreaterThan(0);
    });

    it('aligns floor plan entradaExemplo and parcelaExemplo with calculateDirectFlow for prazosMeses[0]', () => {
      const parcelaPattern = /^(\d+)x\s+R\$\s*([\d.]+)(?:\s+\+\s+(\d+)\s+interm\.)?$/;

      for (const launch of LANCAMENTOS) {
        const fluxo = launch.fluxoDireto;
        if (!fluxo || !launch.plantas?.length) continue;

        const defaultTerm = fluxo.prazosMeses[0]!;
        const expectedIntermediates = fluxo.planoHibridoAnuaisMeses.length;

        for (const planta of launch.plantas) {
          if (typeof planta.precoAPartirDe !== 'number') continue;

          const direct = calculateDirectFlow({
            propertyValue: planta.precoAPartirDe,
            planType: 'hybrid',
            termMonths: defaultTerm,
            inccRate: 0,
            config: fluxo,
          });

          if (typeof planta.entradaExemplo === 'number') {
            expect(
              planta.entradaExemplo,
              `${launch.slug}/${planta.id} entradaExemplo must match sinalTotal`,
            ).toBe(direct.sinalTotal);
          }

          if (planta.parcelaExemplo) {
            const match = parcelaPattern.exec(planta.parcelaExemplo.trim());
            expect(
              match,
              `${launch.slug}/${planta.id} parcelaExemplo "${planta.parcelaExemplo}" must follow "<N>x R$ <valor>[ + <M> interm.]"`,
            ).not.toBeNull();

            const termCount = Number.parseInt(match![1]!, 10);
            const monthlyAmount = Number.parseInt(match![2]!.replace(/\./g, ''), 10);
            const intermediateCount = match![3] ? Number.parseInt(match![3], 10) : 0;

            expect(
              termCount,
              `${launch.slug}/${planta.id} installment count must match prazosMeses[0]`,
            ).toBe(defaultTerm);
            expect(
              monthlyAmount,
              `${launch.slug}/${planta.id} monthly installment must match calculateDirectFlow`,
            ).toBe(Math.round(direct.monthlyBase));
            expect(
              intermediateCount,
              `${launch.slug}/${planta.id} intermediate count must match planoHibridoAnuaisMeses`,
            ).toBe(expectedIntermediates);
          }
        }
      }
    });

    it('rejects expired pricing table validity dates in published launches', () => {
      const validityDatePattern = /v[aá]lid[ao]\s+at[eé]\s+(\d{2})\/(\d{2})\/(\d{4})/gi;
      const now = Date.now();

      for (const launch of LANCAMENTOS) {
        if (launch.published === false || !launch.fluxoDireto?.observacao) continue;

        for (const match of launch.fluxoDireto.observacao.matchAll(validityDatePattern)) {
          const day = Number.parseInt(match[1]!, 10);
          const month = Number.parseInt(match[2]!, 10);
          const year = Number.parseInt(match[3]!, 10);
          const expiryEndOfDayUtc = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
          expect(
            expiryEndOfDayUtc,
            `${launch.slug} pricing table expired on ${match[1]}/${match[2]}/${match[3]}`,
          ).toBeGreaterThanOrEqual(now);
        }
      }
    });

    it('ensures top-level quartos summary covers all floor plan bedroom and suite categories', () => {
      for (const launch of LANCAMENTOS) {
        if (!launch.plantas?.length) continue;

        const summaryQuartos = normalizeSearchText(launch.quartos);

        for (const planta of launch.plantas) {
          const planQuartos = normalizeSearchText(planta.quartos);

          if (planQuartos.includes('studio')) {
            expect(summaryQuartos, `${launch.slug} quartos must cover studio`).toContain('studio');
          }
          if (/\b1\s+quarto\b/.test(planQuartos)) {
            expect(summaryQuartos, `${launch.slug} quartos must cover 1 quarto`).toMatch(
              /\b1\s+(?:quarto|e\s+\d+\s+quartos)\b/,
            );
          }
          if (/\b2\s+quartos\b/.test(planQuartos)) {
            expect(summaryQuartos, `${launch.slug} quartos must cover 2 quartos`).toMatch(
              /\b2\s+quartos\b/,
            );
          }
          if (/\b1\s+suite\b/.test(planQuartos)) {
            expect(summaryQuartos, `${launch.slug} quartos must cover 1 suite`).toMatch(
              /\b1\s+suite\b/,
            );
          }
          if (/\b2\s+suites\b/.test(planQuartos)) {
            expect(summaryQuartos, `${launch.slug} quartos must cover 2 suites`).toMatch(
              /\b2\s+suites\b/,
            );
          }
        }
      }
    });
  });
});
