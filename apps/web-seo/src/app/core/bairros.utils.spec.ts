import { BAIRROS_BH } from './bairros.data';
import {
  findBairroGuide,
  matchBairroLaunches,
  normalizeBairroKey,
  type BairroMatchTarget,
} from './bairros.utils';

describe('bairros.utils', () => {
  describe('normalizeBairroKey', () => {
    it('trims, lowercases, strips accents, and replaces hyphens with spaces', () => {
      expect(normalizeBairroKey('  Santa Efigênia  ')).toBe('santa efigenia');
      expect(normalizeBairroKey('santa-efigenia')).toBe('santa efigenia');
      expect(normalizeBairroKey('Funcionários')).toBe('funcionarios');
      expect(normalizeBairroKey('Centro-Sul')).toBe('centro sul');
      expect(normalizeBairroKey('   ---   ')).toBe('');
    });
  });

  describe('matchBairroLaunches', () => {
    const launches = [
      { id: '1', bairro: 'Santa Efigenia' },
      { id: '2', bairro: '  santa efigênia  ' },
      { id: '3', bairro: 'Funcionarios' },
      { id: '4', bairro: 'Estoril' },
    ];

    it('matches accented and unaccented direct neighborhood names', () => {
      const target: BairroMatchTarget = {
        matchBairros: ['Santa Efigênia'],
      };

      const result = matchBairroLaunches(target, launches);
      expect(result.directMatches.map((l) => l.id)).toEqual(['1', '2']);
      expect(result.nearbyMatches).toEqual([]);
      expect(result.firstActiveNearby).toBeNull();
    });

    it('computes nearbyMatches and firstActiveNearby preserving nearbyBairros order with accent-insensitive comparison', () => {
      const target: BairroMatchTarget = {
        matchBairros: ['Savassi'],
        nearbyBairros: ['Lourdes', 'Funcionários', 'Estoril'],
      };

      const result = matchBairroLaunches(target, launches);
      expect(result.directMatches).toEqual([]);
      expect(result.nearbyMatches.map((l) => l.id)).toEqual(['3', '4']);
      expect(result.firstActiveNearby).toBe('Funcionários');
    });

    it('returns empty matches and null firstActiveNearby when no launches match', () => {
      const target: BairroMatchTarget = {
        matchBairros: ['Savassi'],
        nearbyBairros: ['Lourdes'],
      };

      const result = matchBairroLaunches(target, launches);
      expect(result.directMatches).toEqual([]);
      expect(result.nearbyMatches).toEqual([]);
      expect(result.firstActiveNearby).toBeNull();
    });
  });

  describe('findBairroGuide', () => {
    const customGuides = [
      ...BAIRROS_BH,
      {
        slug: 'funcionarios-savassi',
        nome: 'Funcionários',
        matchBairros: ['Funcionários', 'Savassi-Centro'],
      },
    ];

    it('resolves accented, unaccented, and hyphenated queries against nome, slug, and matchBairros', () => {
      expect(findBairroGuide(customGuides, 'Santa Efigênia')?.slug).toBe('santa-efigenia');
      expect(findBairroGuide(customGuides, 'santa efigenia')?.slug).toBe('santa-efigenia');
      expect(findBairroGuide(customGuides, 'santa-efigenia')?.slug).toBe('santa-efigenia');
      expect(findBairroGuide(customGuides, '  SANTA-EFIGÊNIA ')?.slug).toBe('santa-efigenia');

      expect(findBairroGuide(customGuides, 'Funcionários')?.slug).toBe('funcionarios-savassi');
      expect(findBairroGuide(customGuides, 'funcionarios')?.slug).toBe('funcionarios-savassi');
      expect(findBairroGuide(customGuides, 'funcionarios-savassi')?.slug).toBe(
        'funcionarios-savassi',
      );
      expect(findBairroGuide(customGuides, 'savassi centro')?.slug).toBe('funcionarios-savassi');
    });

    it('returns null for blank or unmatched queries', () => {
      expect(findBairroGuide(customGuides, '')).toBeNull();
      expect(findBairroGuide(customGuides, '   ')).toBeNull();
      expect(findBairroGuide(customGuides, 'todos')).toBeNull();
      expect(findBairroGuide(customGuides, 'Pampulha')).toBeNull();
    });
  });
});
