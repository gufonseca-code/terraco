export type ObjetivoOption = 'Sair do aluguel' | 'Dar um upgrade' | 'Investir';

export const OBJETIVO_OPTIONS: readonly ObjetivoOption[] = [
  'Sair do aluguel',
  'Dar um upgrade',
  'Investir',
];

export function buildCatalogEntrySubtitle(launchCount: number): string {
  if (launchCount === 1) {
    return '1 lançamento em Belo Horizonte para comparar.';
  }
  if (launchCount > 1) {
    return `${launchCount} lançamentos em Belo Horizonte para comparar.`;
  }
  return 'Explore os lançamentos em Belo Horizonte.';
}
