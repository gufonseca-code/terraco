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

    it('appends published zero-inventory guides with optional nearby launch counts and skips duplicates or unpublished guides', () => {
      const result = aggregateNeighborhoods(
        [{ bairro: 'Estoril' }, { bairro: 'Prado' }, { bairro: 'Estoril' }],
        [
          {
            nome: 'Estoril',
            matchBairros: ['Estoril'],
            published: true,
          },
          {
            nome: 'Buritis',
            matchBairros: ['Buritis'],
            nearbyBairros: ['Estoril', 'estoril', 'Savassi'],
            published: true,
          },
          {
            nome: 'Rascunho',
            matchBairros: ['Rascunho'],
            nearbyBairros: ['Estoril'],
            published: false,
          },
          {
            nome: 'Sem Vizinhos Ativos',
            matchBairros: ['Sem Vizinhos Ativos'],
            nearbyBairros: ['Savassi'],
            published: true,
          },
        ],
      );

      expect(result).toEqual([
        { name: 'Estoril', count: 2 },
        { name: 'Prado', count: 1 },
        { name: 'Buritis', count: 0, nearbyBairros: ['Estoril'], nearbyCount: 2 },
        { name: 'Sem Vizinhos Ativos', count: 0 },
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

    it('returns active neighborhoods first and nearby-inventory guides next for empty or whitespace query', () => {
      const mixed = [
        { name: 'Buritis', count: 0, nearbyBairros: ['Estoril'], nearbyCount: 1 },
        { name: 'Santa Efigênia', count: 2 },
        { name: 'Estoril', count: 1 },
        { name: 'Sem Estoque', count: 0 },
      ];

      expect(filterAndSortNeighborhoods(mixed, '   ')).toEqual([
        { name: 'Estoril', count: 1, prefix: 'Estoril', match: '', suffix: '' },
        { name: 'Santa Efigênia', count: 2, prefix: 'Santa Efigênia', match: '', suffix: '' },
        {
          name: 'Buritis',
          count: 0,
          nearbyBairros: ['Estoril'],
          nearbyCount: 1,
          prefix: 'Buritis',
          match: '',
          suffix: '',
        },
      ]);
    });

    it('preserves nearby metadata when matching a zero-inventory guide', () => {
      const mixed = [
        { name: 'Estoril', count: 1 },
        { name: 'Buritis', count: 0, nearbyBairros: ['Estoril'], nearbyCount: 1 },
      ];

      expect(filterAndSortNeighborhoods(mixed, 'buri')).toEqual([
        {
          name: 'Buritis',
          count: 0,
          nearbyBairros: ['Estoril'],
          nearbyCount: 1,
          prefix: '',
          match: 'Buri',
          suffix: 'tis',
        },
      ]);
    });

    it('ranks neighborhoods with active launches ahead of zero-launch published neighborhoods when prefix priority ties', () => {
      const mixed = [
        { name: 'Buritis', count: 0, nearbyBairros: ['Estoril'], nearbyCount: 1 },
        { name: 'Belo Vale', count: 0 },
        { name: 'Barro Preto', count: 2 },
        { name: 'Estoril', count: 1 },
        { name: 'Alvorada', count: 0 },
      ];

      // Prefix tie ("b"): active Barro Preto ranks ahead of zero-launch Belo Vale and Buritis
      expect(filterAndSortNeighborhoods(mixed, 'b').map((m) => m.name)).toEqual([
        'Barro Preto',
        'Belo Vale',
        'Buritis',
      ]);

      // Substring tie ("i"): active Estoril ranks ahead of zero-launch Buritis
      expect(filterAndSortNeighborhoods(mixed, 'i').map((m) => m.name)).toEqual([
        'Estoril',
        'Buritis',
      ]);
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

    it('includes nearby-neighborhood launches when query matches a zero-inventory guide such as Buritis', () => {
      const launches = [
        {
          slug: 'prime-view',
          nome: 'Prime View',
          bairro: 'Estoril',
          quartos: '1 e 2 quartos com suíte',
        },
        {
          slug: 'brumadinho-165',
          nome: 'Brumadinho 165',
          bairro: 'Prado',
          quartos: 'Studios compactos',
        },
      ];
      const entries = extractLaunchSearchEntries(launches);
      const neighborhoods = aggregateNeighborhoods(launches, [
        {
          nome: 'Buritis',
          matchBairros: ['Buritis'],
          nearbyBairros: ['Estoril'],
          published: true,
        },
      ]);

      const buritisMatches = filterAndSortLaunches(entries, 'Buritis', neighborhoods);
      expect(buritisMatches.map((m) => m.slug)).toEqual(['prime-view']);
      expect(buritisMatches[0]?.bairro).toBe('Estoril');

      // Direct name matches still rank ahead of nearby-neighborhood matches
      const prefixBMatches = filterAndSortLaunches(entries, 'b', neighborhoods);
      expect(prefixBMatches.map((m) => m.slug)).toEqual(['brumadinho-165', 'prime-view']);

      // Unknown neighborhood without a published guide still returns empty
      expect(filterAndSortLaunches(entries, 'Savassi', neighborhoods)).toEqual([]);
    });

    it('matches quartos, tipologias, and canonical typology aliases as rank 3 with quartosHighlight', () => {
      const entries = extractLaunchSearchEntries([
        {
          slug: 'studio-park',
          nome: 'Studio Park',
          bairro: 'Estoril',
          quartos: '2 quartos',
          tipologias: 'Tipo',
        },
        {
          slug: 'vila-studio',
          nome: 'Vila Studio',
          bairro: 'Prado',
          quartos: '2 quartos',
          tipologias: 'Tipo',
        },
        {
          slug: 'residencial-alpha',
          nome: 'Residencial Alpha',
          bairro: 'Bairro Studio',
          quartos: '3 quartos',
          tipologias: 'Tipo',
        },
        {
          slug: 'brumadinho-165',
          nome: 'Brumadinho 165',
          bairro: 'Prado',
          quartos: 'Studios compactos',
          tipologias: 'Studio (5 layouts ilustrativos)',
        },
        {
          slug: 'prime-view',
          nome: 'Prime View',
          bairro: 'Estoril',
          quartos: '1 e 2 quartos com suíte',
          tipologias: 'Tipo, Garden, PCD e Cobertura Linear',
        },
        {
          slug: 'upside-square',
          nome: 'Upside Square',
          bairro: 'Santa Efigênia',
          quartos: 'Studios, 1 quarto e 2 suítes',
          tipologias: 'Studio, 1 Quarto, 2 Suítes, Garden',
        },
      ]);

      // Rank order: name prefix (0) -> name substring (1) -> bairro (2) -> typology (3)
      const studioMatches = filterAndSortLaunches(entries, 'studio');
      expect(studioMatches.map((m) => m.slug)).toEqual([
        'studio-park',
        'vila-studio',
        'residencial-alpha',
        'brumadinho-165',
        'upside-square',
      ]);
      expect(studioMatches[0]?.quartosHighlight).toBeUndefined();
      expect(studioMatches[1]?.quartosHighlight).toBeUndefined();
      expect(studioMatches[2]?.quartosHighlight).toBeUndefined();
      expect(studioMatches[3]?.quartosHighlight).toEqual({
        prefix: '',
        match: 'Studio',
        suffix: 's compactos',
      });
      expect(studioMatches[4]?.quartosHighlight).toEqual({
        prefix: '',
        match: 'Studio',
        suffix: 's, 1 quarto e 2 suítes',
      });

      // Multi-word typology query matches direct quartos text and canonical alias ("2 suítes" -> "2 quartos")
      const twoBedMatches = filterAndSortLaunches(entries, '2 quartos');
      expect(twoBedMatches.map((m) => m.slug)).toEqual([
        'prime-view',
        'studio-park',
        'upside-square',
        'vila-studio',
      ]);
      expect(twoBedMatches[0]?.quartosHighlight).toEqual({
        prefix: '1 e ',
        match: '2 quartos',
        suffix: ' com suíte',
      });
      // Upside Square matched via canonical alias ("2 suítes") so quartosHighlight is omitted
      expect(twoBedMatches[2]?.quartosHighlight).toBeUndefined();

      // Canonical alias "1 e 2 quartos" -> "1 quarto"
      const oneBedMatches = filterAndSortLaunches(entries, '1 quarto');
      expect(oneBedMatches.map((m) => m.slug)).toEqual(['prime-view', 'upside-square']);
      expect(oneBedMatches[0]?.quartosHighlight).toBeUndefined();
      expect(oneBedMatches[1]?.quartosHighlight).toEqual({
        prefix: 'Studios, ',
        match: '1 quarto',
        suffix: ' e 2 suítes',
      });

      // Typologias field match ("garden") without direct match in quartos
      const gardenMatches = filterAndSortLaunches(entries, 'garden');
      expect(gardenMatches.map((m) => m.slug)).toEqual(['prime-view', 'upside-square']);
      expect(gardenMatches[0]?.quartosHighlight).toBeUndefined();
    });

    it('reuses cached normalized typology and quartos highlight indexes on warm queries', () => {
      const entries = extractLaunchSearchEntries([
        {
          slug: 'prime-view',
          nome: 'Prime View',
          bairro: 'Estoril',
          quartos: '1 e 2 quartos com suíte',
          tipologias: 'Tipo, Garden',
        },
        {
          slug: 'brumadinho-165',
          nome: 'Brumadinho 165',
          bairro: 'Prado',
          quartos: 'Studios compactos',
          tipologias: 'Studio',
        },
      ]);

      // Warm up highlight caches
      expect(filterAndSortLaunches(entries, '2 quartos')).toHaveLength(1);
      expect(filterAndSortLaunches(entries, 'studio')).toHaveLength(1);

      const normalizeSpy = vi.spyOn(String.prototype, 'normalize');
      try {
        const result = filterAndSortLaunches(entries, '2 quartos');
        expect(result[0]?.quartosHighlight).toEqual({
          prefix: '1 e ',
          match: '2 quartos',
          suffix: ' com suíte',
        });
        // Only the raw query is normalized on warm typology queries.
        expect(normalizeSpy).toHaveBeenCalledTimes(1);
      } finally {
        normalizeSpy.mockRestore();
      }
    });
  });
});
