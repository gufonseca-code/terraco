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

const IMAGE_FORMAT_LABELS: Readonly<Record<string, string>> = {
  '.webp': 'WebP',
  '.jpg': 'JPG',
  '.jpeg': 'JPG',
  '.png': 'PNG',
  '.avif': 'AVIF',
  '.svg': 'SVG',
};

/**
 * Extrai o rótulo de formato de imagem (ex.: "WebP", "JPG") a partir da extensão da URL.
 */
export function getImageFormatLabel(url: string): string | null {
  const cleanPath = url.split(/[?#]/, 1)[0] ?? '';
  const lastSegment = cleanPath.slice(cleanPath.lastIndexOf('/') + 1);
  const extMatch = lastSegment.match(/(\.[a-z0-9]{2,5})$/i);
  const ext = extMatch?.[1]?.toLowerCase() ?? '';
  return IMAGE_FORMAT_LABELS[ext] ?? null;
}

/**
 * Formata dimensões em pixels quando ambas forem inteiros positivos válidos (ex.: "491×489 px").
 */
export function formatImageDimensions(width?: number, height?: number): string | null {
  if (
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    return `${Math.round(width)}×${Math.round(height)} px`;
  }
  return null;
}

/**
 * Monta rótulo transparente para download de imagem indicando formato e resolução
 * (ex.: "Baixar imagem (WebP · 491×489 px)").
 */
export function formatImageDownloadLabel(
  baseLabel: string,
  url: string,
  width?: number,
  height?: number,
): string {
  const format = getImageFormatLabel(url);
  const dims = formatImageDimensions(width, height);
  const metaParts = [format, dims].filter((part): part is string => Boolean(part));
  if (metaParts.length === 0) {
    return baseLabel;
  }
  return `${baseLabel} (${metaParts.join(' · ')})`;
}

/**
 * Verifica se uma URL é same-origin (caminho relativo local ou mesma origem do documento)
 * para permitir download direto sem abrir aba de imagem crua.
 */
export function isSameOriginUrl(url: string, currentOrigin?: string | null): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  if (!currentOrigin || currentOrigin === 'null') {
    return false;
  }
  try {
    return new URL(trimmed, currentOrigin).origin === currentOrigin;
  } catch {
    return false;
  }
}
