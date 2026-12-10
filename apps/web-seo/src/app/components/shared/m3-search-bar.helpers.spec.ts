import { describe, expect, it, vi } from 'vitest';
import {
  aggregateNeighborhoods,
  extractLaunchSearchEntries,
  filterAndSortLaunches,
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
      expect(result.map((entry) => Object.keys(entry))).toEqual([
        ['name', 'count'],
        ['name', 'count'],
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
      expect(splitHighlight('Santa Efigênia', 'santa efigenia')).toEqual({
        prefix: 'Santa Efigênia',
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

    it('runs zero per-item normalizations and Collator allocations on warm queries for aggregated and literal entries', () => {
      const scaledLaunches = Array.from({ length: 120 }, (_, i) => ({
        bairro:
          i % 4 === 0
            ? `Santa Efigênia ${i}`
            : i % 4 === 1
              ? `Estoril ${i}`
              : i % 4 === 2
                ? `São Pedro ${i}`
                : `Buritis ${i}`,
      }));
      const aggregated = aggregateNeighborhoods(scaledLaunches);

      const firstPass = filterAndSortNeighborhoods(aggregated, 's');
      expect(firstPass.length).toBeGreaterThan(0);

      const normalizeSpy = vi.spyOn(String.prototype, 'normalize');
      const collatorSpy = vi.spyOn(Intl, 'Collator');
      try {
        const secondPass = filterAndSortNeighborhoods(aggregated, 'sa');
        expect(secondPass.length).toBeGreaterThan(0);
        expect(secondPass[0]).toMatchObject({
          prefix: '',
          match: expect.stringMatching(/^[Ss][aãá]/),
        });
        // Only the raw query is normalized; all neighborhood keys and highlight maps are cached.
        expect(normalizeSpy).toHaveBeenCalledTimes(1);
        expect(collatorSpy).not.toHaveBeenCalled();

        // Plain literal entries passed directly without aggregateNeighborhoods populate lazily.
        const freshLiterals = [
          { name: 'Água Branca', count: 2 },
          { name: 'Alípio de Melo', count: 1 },
          { name: 'Anchieta', count: 3 },
        ];
        const coldLiterals = filterAndSortNeighborhoods(freshLiterals, 'a');
        expect(coldLiterals.map((m) => m.name)).toEqual([
          'Água Branca',
          'Alípio de Melo',
          'Anchieta',
        ]);

        normalizeSpy.mockClear();
        collatorSpy.mockClear();
        const warmLiterals = filterAndSortNeighborhoods(freshLiterals, 'ag');
        expect(warmLiterals).toEqual([
          { name: 'Água Branca', count: 2, prefix: '', match: 'Ág', suffix: 'ua Branca' },
        ]);
        expect(normalizeSpy).toHaveBeenCalledTimes(1);
        expect(collatorSpy).not.toHaveBeenCalled();
      } finally {
        normalizeSpy.mockRestore();
        collatorSpy.mockRestore();
      }
    });
  });

  describe('extractLaunchSearchEntries & filterAndSortLaunches', () => {
    it('extracts valid launches, ignores entries without nome, and ranks name matches ahead of neighborhood matches', () => {
      const entries = extractLaunchSearchEntries([
        {
          slug: 'prime-view',
          nome: 'Prime View',
          bairro: 'Estoril',
          quartos: '1 e 2 quartos com suíte',
        },
        {
          slug: 'upside-square',
          nome: 'Upside Square',
          bairro: 'Santa Efigênia',
          quartos: 'Studios, 1 quarto e 2 suítes',
        },
        { bairro: 'Buritis' },
      ]);

      expect(entries).toHaveLength(2);

      const byName = filterAndSortLaunches(entries, 'prime');
      expect(byName).toEqual([
        {
          slug: 'prime-view',
          name: 'Prime View',
          bairro: 'Estoril',
          quartos: '1 e 2 quartos com suíte',
          prefix: '',
          match: 'Prime',
          suffix: ' View',
        },
      ]);

      const byNeighborhood = filterAndSortLaunches(entries, 'santa efigenia');
      expect(byNeighborhood).toHaveLength(1);
      expect(byNeighborhood[0]?.name).toBe('Upside Square');
      expect(byNeighborhood[0]?.match).toBe('');
    });

    it('returns empty array for empty or unmatched queries', () => {
      const entries = extractLaunchSearchEntries([
        { slug: 'prime-view', nome: 'Prime View', bairro: 'Estoril', quartos: '2 quartos' },
      ]);
      expect(filterAndSortLaunches(entries, '   ')).toEqual([]);
      expect(filterAndSortLaunches(entries, 'Savassi')).toEqual([]);
    });
  });
});
