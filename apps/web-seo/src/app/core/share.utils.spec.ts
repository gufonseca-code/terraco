import { vi } from 'vitest';
import {
  MAX_COMPARISON_SLUGS,
  buildComparisonShareUrl,
  buildLaunchShareUrl,
  parseComparisonSlugs,
  shareOrCopyUrl,
} from './share.utils';

describe('share.utils', () => {
  const validSlugs = new Set([
    'prime-view',
    'upside-square',
    'brumadinho-165',
    'varanda-serrano',
    'residencial-extra',
  ]);

  describe('parseComparisonSlugs', () => {
    it('parses valid comma-separated slugs, deduplicates, filters unknowns, and caps count', () => {
      const parsed = parseComparisonSlugs(
        ' prime-view , INVALID , upside-square, PRIME-VIEW, brumadinho-165, varanda-serrano, residencial-extra ',
        validSlugs,
      );

      expect(parsed).toEqual(['prime-view', 'upside-square', 'brumadinho-165', 'varanda-serrano']);
      expect(parsed).toHaveLength(MAX_COMPARISON_SLUGS);
    });

    it('returns an empty array for null, undefined, empty, or all-invalid input', () => {
      expect(parseComparisonSlugs(null, validSlugs)).toEqual([]);
      expect(parseComparisonSlugs(undefined, validSlugs)).toEqual([]);
      expect(parseComparisonSlugs('  , , ', validSlugs)).toEqual([]);
      expect(parseComparisonSlugs('nao-existe,outro', validSlugs)).toEqual([]);
    });
  });

  describe('URL builders', () => {
    it('builds launch share URL with copy_share UTM parameters', () => {
      expect(buildLaunchShareUrl('prime-view', 'https://meuterraco.com.br')).toBe(
        'https://meuterraco.com.br/lancamentos/prime-view?utm_source=shared&utm_medium=copy_share',
      );
    });

    it('builds stateless /comparar share URL with deduplicated slugs and copy_share UTMs', () => {
      expect(
        buildComparisonShareUrl(
          ['prime-view', 'upside-square', 'prime-view'],
          'https://meuterraco.com.br',
        ),
      ).toBe(
        'https://meuterraco.com.br/comparar?imoveis=prime-view%2Cupside-square&utm_source=shared&utm_medium=copy_share',
      );
    });
  });

  describe('shareOrCopyUrl', () => {
    it('uses navigator.share when available and returns shared', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      const writeText = vi.fn().mockResolvedValue(undefined);

      const outcome = await shareOrCopyUrl(
        { title: 'Prime View', url: 'https://meuterraco.com.br/lancamentos/prime-view' },
        { navigator: { share, clipboard: { writeText } } as unknown as Navigator },
      );

      expect(outcome).toBe('shared');
      expect(share).toHaveBeenCalledTimes(1);
      expect(writeText).not.toHaveBeenCalled();
    });

    it('returns cancelled without copying when user aborts native share sheet', async () => {
      const abortError = new DOMException('Share cancelled', 'AbortError');
      const share = vi.fn().mockRejectedValue(abortError);
      const writeText = vi.fn().mockResolvedValue(undefined);

      const outcome = await shareOrCopyUrl(
        { title: 'Prime View', url: 'https://meuterraco.com.br/lancamentos/prime-view' },
        { navigator: { share, clipboard: { writeText } } as unknown as Navigator },
      );

      expect(outcome).toBe('cancelled');
      expect(writeText).not.toHaveBeenCalled();
    });

    it('falls back to navigator.clipboard.writeText when navigator.share is unavailable', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);

      const outcome = await shareOrCopyUrl(
        { title: 'Prime View', url: 'https://meuterraco.com.br/lancamentos/prime-view' },
        { navigator: { clipboard: { writeText } } as unknown as Navigator },
      );

      expect(outcome).toBe('copied');
      expect(writeText).toHaveBeenCalledWith('https://meuterraco.com.br/lancamentos/prime-view');
    });
  });
});
