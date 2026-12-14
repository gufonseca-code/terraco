/**
 * Resolves a relative path or absolute HTTP(S) URL against `baseUrl`.
 * Returns `undefined` for empty or whitespace-only inputs.
 */
export function toAbsoluteUrl(baseUrl: string, pathOrUrl: string): string | undefined {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return undefined;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${normalizedBase}${normalizedPath}`;
}
