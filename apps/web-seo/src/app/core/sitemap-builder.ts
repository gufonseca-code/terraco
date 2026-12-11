import type { BairroGuide } from './bairros.data';
import type { Lancamento } from './lancamentos.data';

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  image?: string;
}

export interface BuildSitemapOptions {
  defaultLastMod?: string;
}

const STATIC_PATHS: readonly string[] = ['', '/lancamentos', '/bairros', '/privacidade', '/termos'];

const LEGAL_LAST_MOD_BY_PATH: Readonly<Record<string, string>> = {
  '/privacidade': '2026-12-05',
  '/termos': '2026-12-05',
};

function maxLastMod(a: string | undefined, b: string | undefined): string | undefined {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return a >= b ? a : b;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function toAbsoluteUrl(baseUrl: string, pathOrUrl: string): string | undefined {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) {
    return undefined;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${baseUrl}${normalizedPath}`;
}

/**
 * Formats an `updatedAt` value as `YYYY-MM-DD` for `<lastmod>`.
 * Returns `undefined` when missing or invalid so callers omit `<lastmod>`
 * instead of inventing a date.
 */
export function formatLastMod(updatedAt: string | null | undefined): string | undefined {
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
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(dateOnlyMatch[1])) {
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
 * and static routes, deriving hub `<lastmod>` dates from published content,
 * emitting explicit legal revision dates, falling back to `defaultLastMod`
 * only for static/hub routes when explicitly provided, omitting `<lastmod>`
 * on undated content entries, and attaching `<image:image>` on launch pages.
 */
export function buildSitemapXml(
  siteUrl: string,
  lancamentos: readonly Lancamento[],
  bairros: readonly BairroGuide[],
  options?: BuildSitemapOptions,
): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const fallbackLastMod = formatLastMod(options?.defaultLastMod);

  let latestLaunchLastMod: string | undefined;
  const launchEntries: SitemapEntry[] = [];
  for (const item of lancamentos) {
    if (item.published === false) {
      continue;
    }
    const slug = item.slug.trim();
    if (!slug) {
      continue;
    }
    const itemLastMod = formatLastMod(item.updatedAt);
    latestLaunchLastMod = maxLastMod(latestLaunchLastMod, itemLastMod);
    launchEntries.push({
      loc: `${baseUrl}/lancamentos/${encodeURIComponent(slug)}`,
      lastmod: itemLastMod,
      image: toAbsoluteUrl(baseUrl, item.imagem),
    });
  }

  let latestBairroLastMod: string | undefined;
  const bairroEntries: SitemapEntry[] = [];
  for (const bairro of bairros) {
    if (bairro.published === false) {
      continue;
    }
    const slug = bairro.slug.trim();
    if (!slug) {
      continue;
    }
    const bairroLastMod = formatLastMod(bairro.updatedAt);
    latestBairroLastMod = maxLastMod(latestBairroLastMod, bairroLastMod);
    bairroEntries.push({
      loc: `${baseUrl}/bairros/${encodeURIComponent(slug)}`,
      lastmod: bairroLastMod,
    });
  }

  const latestHomeLastMod = maxLastMod(latestLaunchLastMod, latestBairroLastMod);
  const staticLastModByPath: Readonly<Record<string, string | undefined>> = {
    '': latestHomeLastMod ?? fallbackLastMod,
    '/lancamentos': latestLaunchLastMod ?? fallbackLastMod,
    '/bairros': latestBairroLastMod ?? fallbackLastMod,
    '/privacidade': formatLastMod(LEGAL_LAST_MOD_BY_PATH['/privacidade']) ?? fallbackLastMod,
    '/termos': formatLastMod(LEGAL_LAST_MOD_BY_PATH['/termos']) ?? fallbackLastMod,
  };

  const entries: SitemapEntry[] = [];

  for (const path of STATIC_PATHS) {
    entries.push({ loc: `${baseUrl}${path}`, lastmod: staticLastModByPath[path] });

    if (path === '/lancamentos') {
      entries.push(...launchEntries);
    } else if (path === '/bairros') {
      entries.push(...bairroEntries);
    }
  }

  const urls = entries
    .map(({ loc, lastmod, image }) => {
      const lines = [`  <url>`, `    <loc>${escapeXml(loc)}</loc>`];
      if (lastmod) {
        lines.push(`    <lastmod>${lastmod}</lastmod>`);
      }
      if (image) {
        lines.push(`    <image:image>`);
        lines.push(`      <image:loc>${escapeXml(image)}</image:loc>`);
        lines.push(`    </image:image>`);
      }
      lines.push(`  </url>`);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}
