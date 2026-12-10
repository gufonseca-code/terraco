import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { BAIRROS_BH } from '../../core/bairros.data';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import {
  buildExplorerQueryParamsPatch,
  computeFilterRelaxationOptions,
  countActiveSheetFilters,
  hasActiveExplorerFilters,
  hasActiveFilterChips,
  parseExplorerQueryParams,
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
        precoMax: null,
        metragemMin: null,
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });

    it('parses q, bairro, tipologia, objetivo, visao, numeric filters, and sort independently', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: '  Upside  ',
            bairro: '  Santa Efigênia  ',
            tipologia: ' 2 quartos ',
            objetivo: ' Investir ',
            visao: ' MAPA ',
            precoMax: ' 500000 ',
            metragemMin: ' 50 ',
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
        precoMax: 500000,
        metragemMin: 50,
        vagas: 'com-vaga',
        entrega: 2028,
        ordenar: 'menor-preco',
      });
    });

    it('falls back safely to defaults for invalid or unsupported filter and sort query values', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            visao: 'invalido',
            precoMax: '999999',
            metragemMin: '-10',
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
        precoMax: null,
        metragemMin: null,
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
        precoMax: null,
        metragemMin: null,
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
        precoMax: null,
        metragemMin: null,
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
        precoMax: null,
        metragemMin: null,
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
        precoMax: null,
        metragemMin: null,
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

    it('counts only the 6 filter sheet facets in countActiveSheetFilters', () => {
      const snapshot = {
        ...emptySnapshot,
        searchQuery: 'Prime',
        objetivoFilter: 'Investir',
        bairroFilter: 'Estoril',
        tipologiaFilter: '2 quartos',
        maxPriceFilter: 500000,
        minAreaFilter: 50,
        parkingFilter: 'com-vaga' as const,
        deliveryYearFilter: 2028,
      };
      expect(hasActiveFilterChips(snapshot)).toBe(true);
      expect(countActiveSheetFilters(snapshot)).toBe(6);
    });
  });
});
