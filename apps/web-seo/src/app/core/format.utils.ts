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
 * Formata telefone brasileiro (10 ou 11 dígitos) para exibição em inputs.
 */
export function formatBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

const BRL_CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

/**
 * Formata valor em BRL ou retorna fallback ("Sob consulta") quando ausente/inválido.
 */
export function formatPriceOrConsult(
  value: number | undefined,
  fallback = 'Sob consulta'
): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return BRL_CURRENCY_FORMATTER.format(value);
  }
  return fallback;
}
