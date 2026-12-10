import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import {
  buildExplorerQueryParamsPatch,
  collectKnownNeighborhoodNames,
  computeFilterRelaxationOptions,
  countActiveSheetFilters,
  doesLaunchConflictWithBairro,
  doesQueryConflictWithBairro,
  formatExplorerEmptyStateHeading,
  formatExplorerSearchedTerm,
  hasActiveExplorerFilters,
  hasActiveFilterChips,
  parseExplorerQueryParams,
  parseParkingOptionValue,
  promoteNeighborhoodQueryParam,
  resolveKnownNeighborhoodName,
  resolveMatchedBairroGuide,
  resolveNearbyRecoveryLaunches,
} from './launch-explorer.helpers';

describe('launch-explorer.helpers', () => {
  describe('parseExplorerQueryParams', () => {
    it('returns defaults when query params are empty', () => {
      expect(parseExplorerQueryParams(convertToParamMap({}))).toEqual({
        q: '',
        bairro: '',
        tipologia: 'Todas',
        objetivo: null,
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });

    it('parses q, bairro, tipologia, objetivo, visao, numeric filters, new facets, and sort independently', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: '  Upside  ',
            bairro: '  Santa Efigênia  ',
            tipologia: ' 2 quartos ',
            objetivo: ' Investir ',
            visao: ' MAPA ',
            estagio: ' pre-lancamento ',
            precoMin: ' 400000 ',
            precoMax: ' 500000 ',
            metragemMin: ' 50 ',
            suites: ' 2 ',
            banhos: ' 2 ',
            comodidades: ' academia , piscina , invalido ',
            vagas: ' com-vaga ',
            entrega: ' 2028 ',
            ordenar: ' menor-preco ',
          }),
        ),
      ).toEqual({
        q: 'Upside',
        bairro: 'Santa Efigênia',
        tipologia: '2 quartos',
        objetivo: 'Investir',
        visao: 'mapa',
        estagio: 'pre-lancamento',
        precoMin: 400000,
        precoMax: 500000,
        metragemMin: 50,
        suites: 2,
        banhos: 2,
        comodidades: ['piscina', 'academia'],
        vagas: 'com-vaga',
        entrega: 2028,
        ordenar: 'menor-preco',
      });

      // Inverted precoMin > precoMax clears conflicting precoMax automatically
      const inverted = parseExplorerQueryParams(
        convertToParamMap({
          precoMin: '700000',
          precoMax: '500000',
        }),
      );
      expect(inverted.precoMin).toBe(700000);
      expect(inverted.precoMax).toBeNull();

      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            vagas: 'com-vaga-ou-opcional',
          }),
        ).vagas,
      ).toBe('com-vaga-ou-opcional');
      expect(parseParkingOptionValue('com-vaga-ou-opcional')).toBe('com-vaga-ou-opcional');
      expect(parseParkingOptionValue('com-vaga')).toBe('com-vaga');
      expect(parseParkingOptionValue('2-ou-mais')).toBe('2-ou-mais');
      expect(parseParkingOptionValue('invalido')).toBe('todas');
    });

    it('falls back safely to defaults for invalid or unsupported filter and sort query values', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            visao: 'invalido',
            estagio: 'invalido',
            precoMin: '12345',
            precoMax: '999999',
            metragemMin: '-10',
            suites: '99',
            banhos: '0',
            comodidades: 'heliponto',
            vagas: 'invalido',
            entrega: 'amanha',
            ordenar: 'aleatorio',
          }),
        ),
      ).toEqual({
        q: '',
        bairro: '',
        tipologia: 'Todas',
        objetivo: null,
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });

    it('supports shared links passing only bairro or only q', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            bairro: 'Santa Efigênia',
          }),
        ),
      ).toEqual({
        q: '',
        bairro: 'Santa Efigênia',
        tipologia: 'Todas',
        objetivo: null,
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });

      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: 'Estoril',
          }),
        ),
      ).toEqual({
        q: 'Estoril',
        bairro: '',
        tipologia: 'Todas',
        objetivo: null,
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });

    it('preserves guided preset strings and normalizes Qualquer região to empty string', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: 'Estoril / Buritis',
            tipologia: 'Studio ou 1 quarto',
            objetivo: 'Investir',
          }),
        ),
      ).toEqual({
        q: 'Estoril / Buritis',
        bairro: '',
        tipologia: 'Studio ou 1 quarto',
        objetivo: 'Investir',
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });

      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: 'Qualquer região',
            bairro: 'Qualquer região',
            tipologia: 'Garden ou cobertura',
          }),
        ),
      ).toEqual({
        q: '',
        bairro: '',
        tipologia: 'Garden ou cobertura',
        objetivo: null,
        visao: 'lista',
        estagio: null,
        precoMin: null,
        precoMax: null,
        metragemMin: null,
        suites: null,
        banhos: null,
        comodidades: [],
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });
  });

  describe('buildExplorerQueryParamsPatch', () => {
    it('updates q without clearing bairro and updates bairro without clearing q', () => {
      expect(buildExplorerQueryParamsPatch({ q: 'Upside' })).toEqual({
        q: 'Upside',
      });

      expect(buildExplorerQueryParamsPatch({ bairro: 'Santa Efigênia' })).toEqual({
        bairro: 'Santa Efigênia',
      });
    });

    it('converts empty strings and default values to null so Angular Router removes params', () => {
      expect(
        buildExplorerQueryParamsPatch({
          q: '',
          bairro: '',
          tipologia: '',
          objetivo: '',
          visao: 'lista',
          precoMax: null,
          metragemMin: null,
          vagas: 'todas',
          entrega: null,
          ordenar: 'relevancia',
        }),
      ).toEqual({
        q: null,
        bairro: null,
        tipologia: null,
        objetivo: null,
        visao: null,
        precoMax: null,
        metragemMin: null,
        vagas: null,
        entrega: null,
        ordenar: null,
      });
    });

    it('serializes active visao, preset filters, and sort options', () => {
      expect(
        buildExplorerQueryParamsPatch({
          visao: 'mapa',
          precoMax: 500000,
          metragemMin: 50,
          vagas: 'com-vaga',
          entrega: 2028,
          ordenar: 'menor-preco',
        }),
      ).toEqual({
        visao: 'mapa',
        precoMax: '500000',
        metragemMin: '50',
        vagas: 'com-vaga',
        entrega: '2028',
        ordenar: 'menor-preco',
      });
      expect(
        buildExplorerQueryParamsPatch({
          vagas: 'com-vaga-ou-opcional',
        }),
      ).toEqual({
        vagas: 'com-vaga-ou-opcional',
      });
    });

    it('only includes keys explicitly present in updates', () => {
      expect(buildExplorerQueryParamsPatch({ tipologia: 'Studio' })).toEqual({
        tipologia: 'Studio',
      });
    });
  });

  describe('computeFilterRelaxationOptions', () => {
    it('computes live single-filter relaxation counts for Serrano + Studio', () => {
      const options = computeFilterRelaxationOptions({
        items: LANCAMENTOS,
        searchQuery: 'Serrano',
        bairroFilter: '',
        activeFilter: 'Todos',
        tipologiaFilter: 'Studio',
        objetivoFilter: null,
      });

      expect(options).toEqual([
        {
          key: 'tipologia',
          label: 'Remover tipologia: Studio',
          count: 1,
          countLabel: '1 lançamento',
        },
        {
          key: 'q',
          label: 'Remover busca: Serrano',
          count: 2,
          countLabel: '2 lançamentos',
        },
      ]);
    });

    it('computes bairro relaxation count when bairroFilter and tipologiaFilter conflict', () => {
      const options = computeFilterRelaxationOptions({
        items: LANCAMENTOS,
        searchQuery: '',
        bairroFilter: 'Serrano',
        activeFilter: 'Todos',
        tipologiaFilter: 'Studio',
        objetivoFilter: null,
      });

      expect(options).toEqual([
        {
          key: 'tipologia',
          label: 'Remover tipologia: Studio',
          count: 1,
          countLabel: '1 lançamento',
        },
        {
          key: 'bairro',
          label: 'Remover bairro: Serrano',
          count: 2,
          countLabel: '2 lançamentos',
        },
      ]);
    });

    it('omits relaxation options that would still yield zero matches', () => {
      const options = computeFilterRelaxationOptions({
        items: LANCAMENTOS,
        searchQuery: 'BairroInexistenteXYZ',
        bairroFilter: '',
        activeFilter: 'Todos',
        tipologiaFilter: 'Cobertura',
        objetivoFilter: null,
      });

      // Removing tipologia still leaves BairroInexistenteXYZ (0 matches), so only q is offered.
      expect(options).toEqual([
        {
          key: 'q',
          label: 'Remover busca: BairroInexistenteXYZ',
          count: 1,
          countLabel: '1 lançamento',
        },
      ]);
    });

    it('computes accurate relaxation counts for unit-band price+area and typed parking filters', () => {
      const options = computeFilterRelaxationOptions({
        items: LANCAMENTOS,
        searchQuery: '',
        bairroFilter: '',
        activeFilter: 'Todos',
        tipologiaFilter: 'Todas',
        objetivoFilter: null,
        maxPriceFilter: 500_000,
        minAreaFilter: 100,
        parkingFilter: 'com-vaga',
      });

      expect(options).toEqual([
        {
          key: 'maxPrice',
          label: 'Remover preço: Até R$ 500 mil',
          count: 1,
          countLabel: '1 lançamento',
        },
        {
          key: 'minArea',
          label: 'Remover metragem: 100 m²+',
          count: 2,
          countLabel: '2 lançamentos',
        },
      ]);
    });
  });

  describe('formatExplorerEmptyStateHeading', () => {
    const emptySnapshot = {
      searchQuery: '',
      bairroFilter: '',
      activeFilter: 'Todos',
      tipologiaFilter: 'Todas',
      objetivoFilter: null,
      maxPriceFilter: null,
      minAreaFilter: null,
      parkingFilter: 'todas' as const,
      deliveryYearFilter: null,
      sortBy: 'relevancia' as const,
    };

    it('never interpolates price, area, parking, or delivery labels inside em "..."', () => {
      const nonLocationOnly = {
        ...emptySnapshot,
        maxPriceFilter: 500_000,
        minAreaFilter: 100,
        parkingFilter: 'com-vaga' as const,
        deliveryYearFilter: 2028,
      };
      expect(formatExplorerEmptyStateHeading(nonLocationOnly)).toBe(
        'Nenhum lançamento combina com os filtros selecionados',
      );
      expect(formatExplorerSearchedTerm(nonLocationOnly)).toContain('Até R$ 500 mil');
      expect(formatExplorerSearchedTerm(nonLocationOnly)).toContain('Vaga inclusa');
    });

    it('frames neighborhood with non-location filters grammatically', () => {
      expect(
        formatExplorerEmptyStateHeading({
          ...emptySnapshot,
          bairroFilter: 'Estoril',
          maxPriceFilter: 500_000,
          minAreaFilter: 100,
        }),
      ).toBe('Nenhum lançamento em "Estoril" com esses filtros');
    });

    it('keeps location-only and empty-filter headings clear', () => {
      expect(
        formatExplorerEmptyStateHeading({
          ...emptySnapshot,
          bairroFilter: 'Buritis',
        }),
      ).toBe('Ainda não temos lançamentos em "Buritis" por aqui');

      expect(formatExplorerEmptyStateHeading(emptySnapshot)).toBe('Nenhum lançamento encontrado');
    });
  });

  describe('resolveMatchedBairroGuide & resolveNearbyRecoveryLaunches', () => {
    it('matches neighborhood guides by nome, slug, and guided region presets', () => {
      expect(resolveMatchedBairroGuide(BAIRROS_BH, '', 'Buritis')?.slug).toBe('buritis');
      expect(resolveMatchedBairroGuide(BAIRROS_BH, 'Estoril / Buritis', '')?.slug).toBe('estoril');
      expect(resolveMatchedBairroGuide(BAIRROS_BH, '', 'Serrano / Castelo')?.slug).toBe('serrano');
      expect(resolveMatchedBairroGuide(BAIRROS_BH, '', 'BairroInexistenteXYZ')).toBeNull();
    });

    it('returns nearby launches from nearbyBairros for Buritis even when relaxation options exist', () => {
      const buritis = BAIRROS_BH.find((b) => b.slug === 'buritis') ?? null;
      const nearby = resolveNearbyRecoveryLaunches({
        matchedBairro: buritis,
        bairros: BAIRROS_BH,
        allLaunches: LANCAMENTOS,
        objetivoFilter: null,
        relaxationOptionCount: 1,
      });

      expect(nearby.map((item) => item.slug)).toEqual(['prime-view']);
    });

    it('omits nearby launches when nearbyBairros is unset (Serrano) and relaxation chips exist', () => {
      const serrano = BAIRROS_BH.find((b) => b.slug === 'serrano') ?? null;
      const nearby = resolveNearbyRecoveryLaunches({
        matchedBairro: serrano,
        bairros: BAIRROS_BH,
        allLaunches: LANCAMENTOS,
        objetivoFilter: null,
        relaxationOptionCount: 2,
      });

      expect(nearby).toEqual([]);
    });

    it('falls back to up to 3 published launches when nearbyBairros is unset and relaxation chips leave zero options', () => {
      const serrano = BAIRROS_BH.find((b) => b.slug === 'serrano') ?? null;
      const nearby = resolveNearbyRecoveryLaunches({
        matchedBairro: serrano,
        bairros: BAIRROS_BH,
        allLaunches: LANCAMENTOS,
        objetivoFilter: null,
        relaxationOptionCount: 0,
      });

      expect(nearby.length).toBeGreaterThan(0);
      expect(nearby.length).toBeLessThanOrEqual(3);
      expect(nearby.every((item) => item.bairro !== 'Serrano')).toBe(true);
    });

    it('returns empty array when no neighborhood guide matches free-text search', () => {
      const nearby = resolveNearbyRecoveryLaunches({
        matchedBairro: null,
        bairros: BAIRROS_BH,
        allLaunches: LANCAMENTOS,
        objetivoFilter: null,
        relaxationOptionCount: 0,
      });

      expect(nearby).toEqual([]);
    });
  });

  describe('hasActiveFilterChips & countActiveSheetFilters', () => {
    const emptySnapshot = {
      searchQuery: '',
      bairroFilter: '',
      activeFilter: 'Todos',
      tipologiaFilter: 'Todas',
      objetivoFilter: null,
      maxPriceFilter: null,
      minAreaFilter: null,
      parkingFilter: 'todas' as const,
      deliveryYearFilter: null,
      sortBy: 'relevancia' as const,
    };

    it('excludes sortBy changes from hasActiveFilterChips while keeping hasActiveExplorerFilters aware of sort', () => {
      const sortOnly = { ...emptySnapshot, sortBy: 'menor-preco' as const };
      expect(hasActiveFilterChips(sortOnly)).toBe(false);
      expect(countActiveSheetFilters(sortOnly)).toBe(0);
      expect(hasActiveExplorerFilters(sortOnly)).toBe(true);
    });

    it('includes objetivo and new drawer facets in countActiveSheetFilters', () => {
      const snapshot = {
        ...emptySnapshot,
        searchQuery: 'Prime',
        objetivoFilter: 'Investir',
        bairroFilter: 'Estoril',
        stageFilter: 'lancamento' as const,
        tipologiaFilter: '2 quartos',
        minPriceFilter: 400000,
        maxPriceFilter: 700000,
        minAreaFilter: 50,
        minSuitesFilter: 1,
        minBathroomsFilter: 2,
        amenitiesFilter: ['piscina', 'academia'] as const,
        parkingFilter: 'com-vaga' as const,
        deliveryYearFilter: 2028,
      };
      expect(hasActiveFilterChips(snapshot)).toBe(true);
      expect(countActiveSheetFilters(snapshot)).toBe(12);
    });

    it('generates relaxation suggestions for stage, suites, and amenities when combination yields zero results', () => {
      const options = computeFilterRelaxationOptions({
        items: LANCAMENTOS,
        searchQuery: '',
        bairroFilter: '',
        activeFilter: 'Todos',
        tipologiaFilter: 'Todas',
        objetivoFilter: null,
        stageFilter: 'pre-lancamento',
        minSuitesFilter: 2,
        amenitiesFilter: ['piscina'],
      });
      expect(options.map((opt) => opt.key)).toContain('stage');
    });
  });

  describe('promoteNeighborhoodQueryParam & doesQueryConflictWithBairro', () => {
    const knownNeighborhoods = collectKnownNeighborhoodNames(
      ['Estoril', 'Prado', 'Santa Efigênia', 'Serrano'],
      LANCAMENTOS,
      BAIRROS_BH,
    );

    it('resolves known neighborhood names case- and accent-insensitively', () => {
      expect(resolveKnownNeighborhoodName('estoril', knownNeighborhoods)).toBe('Estoril');
      expect(resolveKnownNeighborhoodName('  santa efigenia ', knownNeighborhoods)).toBe(
        'Santa Efigênia',
      );
      expect(resolveKnownNeighborhoodName('Buritis', knownNeighborhoods)).toBe('Buritis');
      expect(resolveKnownNeighborhoodName('Estoril / Buritis', knownNeighborhoods)).toBeNull();
      expect(resolveKnownNeighborhoodName('varanda', knownNeighborhoods)).toBeNull();
    });

    it('promotes ?q=<neighborhood> to bairro when bairro is empty and preserves other params', () => {
      const parsed = parseExplorerQueryParams(
        convertToParamMap({ q: 'santa efigenia', tipologia: '2 quartos' }),
      );
      expect(promoteNeighborhoodQueryParam(parsed, knownNeighborhoods)).toEqual({
        promoted: true,
        params: {
          ...parsed,
          q: '',
          bairro: 'Santa Efigênia',
        },
      });
    });

    it('does not promote q when bairro is already set or when q is free-text', () => {
      const withBairro = parseExplorerQueryParams(
        convertToParamMap({ q: 'Estoril', bairro: 'Prado' }),
      );
      expect(promoteNeighborhoodQueryParam(withBairro, knownNeighborhoods)).toEqual({
        promoted: false,
        params: withBairro,
      });

      const freeText = parseExplorerQueryParams(convertToParamMap({ q: 'Prime View' }));
      expect(promoteNeighborhoodQueryParam(freeText, knownNeighborhoods)).toEqual({
        promoted: false,
        params: freeText,
      });
    });

    it('compares launch neighborhoods accent-insensitively in doesLaunchConflictWithBairro', () => {
      expect(doesLaunchConflictWithBairro('Santa Efigenia', 'Santa Efigênia')).toBe(false);
      expect(doesLaunchConflictWithBairro('Prado', 'Estoril')).toBe(true);
      expect(doesLaunchConflictWithBairro('', 'Estoril')).toBe(false);
    });

    it('detects query conflicts for different neighborhoods and launches outside the chosen bairro while preserving free-text features', () => {
      expect(doesQueryConflictWithBairro('Estoril', 'Prado', knownNeighborhoods, LANCAMENTOS)).toBe(
        true,
      );
      expect(
        doesQueryConflictWithBairro('Estoril', 'Estoril', knownNeighborhoods, LANCAMENTOS),
      ).toBe(false);
      expect(
        doesQueryConflictWithBairro('Prime View', 'Prado', knownNeighborhoods, LANCAMENTOS),
      ).toBe(true);
      expect(doesQueryConflictWithBairro('Prime', 'Estoril', knownNeighborhoods, LANCAMENTOS)).toBe(
        false,
      );
      expect(
        doesQueryConflictWithBairro('Upside', 'Santa Efigênia', knownNeighborhoods, LANCAMENTOS),
      ).toBe(false);
      expect(doesQueryConflictWithBairro('Upside', 'Prado', knownNeighborhoods, LANCAMENTOS)).toBe(
        true,
      );
      expect(
        doesQueryConflictWithBairro('varanda gourmet', 'Prado', knownNeighborhoods, LANCAMENTOS),
      ).toBe(false);
    });
  });
});
