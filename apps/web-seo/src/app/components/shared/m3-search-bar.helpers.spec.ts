import { describe, expect, it } from 'vitest';
import {
  aggregateNeighborhoods,
  filterAndSortNeighborhoods,
  splitHighlight,
} from './m3-search-bar.helpers';

describe('m3-search-bar.helpers', () => {
  describe('aggregateNeighborhoods', () => {
    it('deduplicates neighborhoods accent-insensitively and ignores blanks', () => {
      const result = aggregateNeighborhoods([
        { bairro: 'Santa Efigênia' },
        { bairro: '  santa efigenia  ' },
        { bairro: 'Estoril' },
        { bairro: '   ' },
      ]);

      expect(result).toEqual([
        { name: 'Santa Efigênia', count: 2 },
        { name: 'Estoril', count: 1 },
      ]);
    });
  });

  describe('splitHighlight', () => {
    it('highlights accented matches while preserving original casing and diacritics', () => {
      expect(splitHighlight('Santa Efigênia', 'efigenia')).toEqual({
        prefix: 'Santa ',
        match: 'Efigênia',
        suffix: '',
      });
    });

    it('returns full text in prefix when query is empty or does not match', () => {
      expect(splitHighlight('Estoril', '')).toEqual({
        prefix: 'Estoril',
        match: '',
        suffix: '',
      });
      expect(splitHighlight('Estoril', 'savassi')).toEqual({
        prefix: 'Estoril',
        match: '',
        suffix: '',
      });
    });
  });

  describe('filterAndSortNeighborhoods', () => {
    const entries = [
      { name: 'Buritis', count: 1 },
      { name: 'Santa Efigênia', count: 2 },
      { name: 'Estoril', count: 3 },
      { name: 'Serrano', count: 1 },
    ];

    it('returns empty array for empty or whitespace query', () => {
      expect(filterAndSortNeighborhoods(entries, '   ')).toEqual([]);
    });

    it('ranks prefix matches ahead of substring matches and sorts alphabetically in pt-BR', () => {
      const matches = filterAndSortNeighborhoods(entries, 's');
      expect(matches.map((m) => m.name)).toEqual([
        'Santa Efigênia',
        'Serrano',
        'Buritis',
        'Estoril',
      ]);
      expect(matches[0]).toMatchObject({
        prefix: '',
        match: 'S',
        suffix: 'anta Efigênia',
        count: 2,
      });
    });
  });
});
