import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { buildExplorerQueryParamsPatch, parseExplorerQueryParams } from './launch-explorer.helpers';

describe('launch-explorer.helpers', () => {
  describe('parseExplorerQueryParams', () => {
    it('returns defaults when query params are empty', () => {
      expect(parseExplorerQueryParams(convertToParamMap({}))).toEqual({
        q: '',
        bairro: '',
        tipologia: 'Todas',
        objetivo: null,
        precoMax: null,
        metragemMin: null,
        vagas: 'todas',
        entrega: null,
        ordenar: 'relevancia',
      });
    });

    it('parses q, bairro, tipologia, objetivo, numeric filters, and sort independently', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: '  Upside  ',
            bairro: '  Santa Efigênia  ',
            tipologia: ' 2 quartos ',
            objetivo: ' Investir ',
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
        precoMax: null,
        metragemMin: null,
        vagas: null,
        entrega: null,
        ordenar: null,
      });
    });

    it('serializes active preset filters and sort options', () => {
      expect(
        buildExplorerQueryParamsPatch({
          precoMax: 500000,
          metragemMin: 50,
          vagas: 'com-vaga',
          entrega: 2028,
          ordenar: 'menor-preco',
        }),
      ).toEqual({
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
});
