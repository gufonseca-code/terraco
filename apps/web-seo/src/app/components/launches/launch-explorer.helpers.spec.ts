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
      });
    });

    it('parses q, bairro, tipologia, and objetivo independently and trims all values', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: '  Upside  ',
            bairro: '  Santa Efigênia  ',
            tipologia: ' 2 quartos ',
            objetivo: ' Investir ',
          }),
        ),
      ).toEqual({
        q: 'Upside',
        bairro: 'Santa Efigênia',
        tipologia: '2 quartos',
        objetivo: 'Investir',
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

    it('converts empty strings to null so Angular Router removes params', () => {
      expect(
        buildExplorerQueryParamsPatch({
          q: '',
          bairro: '',
          tipologia: '',
          objetivo: '',
        }),
      ).toEqual({
        q: null,
        bairro: null,
        tipologia: null,
        objetivo: null,
      });
    });

    it('only includes keys explicitly present in updates', () => {
      expect(buildExplorerQueryParamsPatch({ tipologia: 'Studio' })).toEqual({
        tipologia: 'Studio',
      });
    });
  });
});
