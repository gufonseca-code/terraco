/**
 * Normaliza texto para busca e comparação (minúsculas, sem acentos, sem espaços extras).
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Normaliza nomes ou slugs de bairros para comparação (minúsculas, sem acentos,
 * hífens e underscores convertidos em espaços simples).
 */
export function normalizeNeighborhoodKey(value: string): string {
  return normalizeSearchText(value).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const BRL_CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

/**
 * Formata valor em BRL ou retorna fallback ("Sob consulta") quando ausente/inválido.
 */
export function formatPriceOrConsult(value: number | undefined, fallback = 'Sob consulta'): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return BRL_CURRENCY_FORMATTER.format(value);
  }
  return fallback;
}
