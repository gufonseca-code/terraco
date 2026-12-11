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

export const BRL_CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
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

/**
 * Gera um nome de arquivo slugificado para o atributo `download`,
 * preservando a extensão da URL quando presente.
 */
export function buildDownloadFilename(label: string, url: string, fallback = 'arquivo'): string {
  const slug = label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const cleanPath = url.split(/[?#]/, 1)[0] ?? '';
  const lastSegment = cleanPath.slice(cleanPath.lastIndexOf('/') + 1);
  const extMatch = lastSegment.match(/(\.[a-z0-9]{2,5})$/i);
  const ext = extMatch?.[1]?.toLowerCase() ?? '';

  return `${slug || fallback}${ext}`;
}
