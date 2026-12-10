export type ObjetivoOption = 'Sair do aluguel' | 'Dar um upgrade' | 'Investir';

export const OBJETIVO_OPTIONS: readonly ObjetivoOption[] = [
  'Sair do aluguel',
  'Dar um upgrade',
  'Investir',
];

export function buildCatalogEntrySubtitle(launchCount: number): string {
  if (launchCount === 1) {
    return '1 lançamento aberto para você comparar no catálogo completo, sem cadastro.';
  }
  if (launchCount > 1) {
    return `Todos os ${launchCount} lançamentos abertos para você comparar no catálogo completo, sem cadastro.`;
  }
  return 'Explore os lançamentos abertos no catálogo completo, sem cadastro.';
}
