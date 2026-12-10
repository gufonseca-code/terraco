import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { buildExplorerQueryParamsPatch, parseExplorerQueryParams } from './launch-explorer.helpers';

describe('launch-explorer.helpers', () => {
  describe('parseExplorerQueryParams', () => {
    it('returns defaults when query params are empty', () => {
      expect(parseExplorerQueryParams(convertToParamMap({}))).toEqual({
        q: '',
        tipologia: 'Todas',
        objetivo: null,
      });
    });

    it('prefers q over legacy bairro param and trims all values', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            q: '  Estoril  ',
            bairro: 'Prado',
            tipologia: ' 2 quartos ',
            objetivo: ' Investir ',
          }),
        ),
      ).toEqual({
        q: 'Estoril',
        tipologia: '2 quartos',
        objetivo: 'Investir',
      });
    });

    it('falls back to legacy bairro param when q is absent', () => {
      expect(
        parseExplorerQueryParams(
          convertToParamMap({
            bairro: 'Santa Efigênia',
          }),
        ),
      ).toEqual({
        q: 'Santa Efigênia',
        tipologia: 'Todas',
        objetivo: null,
      });
    });
  });

  describe('buildExplorerQueryParamsPatch', () => {
    it('clears legacy bairro param whenever q is updated', () => {
      expect(buildExplorerQueryParamsPatch({ q: 'Estoril' })).toEqual({
        q: 'Estoril',
        bairro: null,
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
