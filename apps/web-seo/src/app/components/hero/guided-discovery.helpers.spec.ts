import { describe, expect, it } from 'vitest';
import { OBJETIVO_OPTIONS, buildCatalogEntrySubtitle } from './guided-discovery.helpers';

describe('guided-discovery.helpers', () => {
  it('exposes the 3 supported objective options in display order', () => {
    expect(OBJETIVO_OPTIONS).toEqual(['Sair do aluguel', 'Dar um upgrade', 'Investir']);
  });

  it('formats catalog entry subtitle for 0, 1, and multiple launches', () => {
    expect(buildCatalogEntrySubtitle(0)).toBe('Explore os lançamentos em Belo Horizonte.');
    expect(buildCatalogEntrySubtitle(1)).toBe('1 lançamento em Belo Horizonte para comparar.');
    expect(buildCatalogEntrySubtitle(4)).toBe('4 lançamentos em Belo Horizonte para comparar.');
  });
});
