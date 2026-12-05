import type { BairroGuide } from './bairros.data';
import type { Lancamento } from './lancamentos.data';

interface SitemapEntry {
  loc: string;
  lastmod?: string;
}

const STATIC_PATHS: readonly string[] = [
  '',
  '/lancamentos',
  '/bairros',
  '/privacidade',
  '/termos',
];

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Formats an `updatedAt` value as `YYYY-MM-DD` for `<lastmod>`.
 * Returns `undefined` when missing or invalid so callers omit `<lastmod>`
 * instead of inventing a date.
 */
export function formatLastMod(
  updatedAt: string | null | undefined,
): string | undefined {
  if (typeof updatedAt !== 'string') {
    return undefined;
  }

  const trimmed = updatedAt.trim();
  if (!trimmed) {
    return undefined;
  }

  const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const parsed = new Date(`${dateOnlyMatch[1]}T00:00:00.000Z`);
    if (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().startsWith(dateOnlyMatch[1])
    ) {
      return dateOnlyMatch[1];
    }
    return undefined;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }

  return parsed.toISOString().slice(0, 10);
}

/**
 * Builds valid Sitemaps.org XML from published launches, published bairros,
 * and static routes, including `<lastmod>` only when `updatedAt` is present.
 */
export function buildSitemapXml(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const entries: SitemapEntry[] = [];

  for (const path of STATIC_PATHS) {
    entries.push({ loc: `${baseUrl}${path}` });

    if (path === '/lancamentos') {
      for (const item of lancamentos) {
        if (item.published === false) {
          continue;
        }
        const slug = item.slug.trim();
        if (!slug) {
          continue;
        }
        entries.push({
          loc: `${baseUrl}/lancamentos/${encodeURIComponent(slug)}`,
          lastmod: formatLastMod(item.updatedAt),
        });
      }
    } else if (path === '/bairros') {
      for (const bairro of bairros) {
        if (bairro.published === false) {
          continue;
        }
        const slug = bairro.slug.trim();
        if (!slug) {
          continue;
        }
        entries.push({
          loc: `${baseUrl}/bairros/${encodeURIComponent(slug)}`,
          lastmod: formatLastMod(bairro.updatedAt),
        });
      }
    }
  }

  const urls = entries
    .map(({ loc, lastmod }) => {
      const lines = [`  <url>`, `    <loc>${escapeXml(loc)}</loc>`];
      if (lastmod) {
        lines.push(`    <lastmod>${lastmod}</lastmod>`);
      }
      lines.push(`  </url>`);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
