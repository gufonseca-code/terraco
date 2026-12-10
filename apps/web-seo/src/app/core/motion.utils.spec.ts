import { describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion } from './motion.utils';

describe('prefersReducedMotion', () => {
  it('returns false when window is null', () => {
    expect(prefersReducedMotion(null)).toBe(false);
  });

  it('returns false when matchMedia is missing or not a function', () => {
    const fakeWin = {} as Window;
    expect(prefersReducedMotion(fakeWin)).toBe(false);
  });

  it('returns true when prefers-reduced-motion: reduce matches', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: true });
    const fakeWin = { matchMedia } as unknown as Window;

    expect(prefersReducedMotion(fakeWin)).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it('returns false when prefers-reduced-motion: reduce does not match', () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: false });
    const fakeWin = { matchMedia } as unknown as Window;

    expect(prefersReducedMotion(fakeWin)).toBe(false);
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });
});
