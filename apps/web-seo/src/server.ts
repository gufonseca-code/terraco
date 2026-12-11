import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCachedAiDiscovery } from './app/core/ai-discovery';
import { buildComparisonMarkdown, getCachedLlmsArtifacts } from './app/core/llms';
import { resolveSiteUrl } from './app/core/site.config';
import { formatLastMod, getCachedSitemapXml } from './app/core/sitemap';
import { buildCanonicalUrl } from './app/core/url.utils';
import { createCatalogQueryNormalizationMiddleware } from './server-catalog-query';
import {
  buildCanonicalPath,
  buildMarkdownPath,
  parseComparisonSlugs,
  parseMarkdownNegotiableRoute,
  prefersMarkdownAccept,
  resolveMarkdownAlternatePath,
} from './server-markdown';
import {
  createCanonicalRedirectMiddleware,
  createLegacyComparisonRedirectMiddleware,
  extractEffectiveHostname,
  isNonCanonicalHost,
} from './server-redirects';
import { buildRobotsTxt, NON_CANONICAL_ROBOTS_TXT } from './server-robots';
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  CONTENT_SECURITY_POLICY,
  createHostAllowlistMiddleware,
  isHttpsRequest,
  resolveAllowedHosts,
  SECURITY_HEADERS,
  TRUSTED_PROXY_HEADERS,
} from './server-security';

export { buildContentSecurityPolicy, CONTENT_SECURITY_POLICY, SECURITY_HEADERS };

const browserDistFolder = join(import.meta.dirname, '../browser');

const SITE_URL = resolveSiteUrl();
const CANONICAL_HOST = new URL(SITE_URL).hostname.toLowerCase();

/**
 * Resolves a deterministic `YYYY-MM-DD` build or release date for sitemap
 * static routes, preferring an explicit `SITE_BUILD_DATE` environment variable
 * and falling back to the server bundle modification time.
 */
export function resolveBuildLastMod(
  env: Record<string, string | undefined> = process.env,
  serverFilePath: string = fileURLToPath(import.meta.url),
): string | undefined {
  const envDate = formatLastMod(env['SITE_BUILD_DATE']);
  if (envDate) {
    return envDate;
  }

  try {
    const { mtime } = statSync(serverFilePath);
    return formatLastMod(mtime.toISOString());
  } catch {
    return undefined;
  }
}

export const BUILD_LAST_MOD = resolveBuildLastMod();

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());

const CATALOG_NOINDEX_QUERY_KEYS = ['q', 'bairro', 'tipologia', 'objetivo', 'comparar'] as const;

function hasCatalogFilterQuery(query: express.Request['query']): boolean {
  return CATALOG_NOINDEX_QUERY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(query, key));
}

const PRIVATE_NO_STORE_CACHE_CONTROL = 'private, no-store';

function isNonCanonicalResponse(res: express.Response): boolean {
  return res.locals['isNonCanonicalHost'] === true;
}

function resolveCacheControl(res: express.Response, publicCacheControl: string): string {
  return isNonCanonicalResponse(res) ? PRIVATE_NO_STORE_CACHE_CONTROL : publicCacheControl;
}

app.use((req, res, next) => {
  for (const [header, value] of Object.entries(
    buildSecurityHeaders({ isHttps: isHttpsRequest(req), env: process.env }),
  )) {
    res.setHeader(header, value);
  }
  const nonCanonicalHost = isNonCanonicalHost(
    extractEffectiveHostname(req.headers),
    CANONICAL_HOST,
  );
  res.locals['isNonCanonicalHost'] = nonCanonicalHost;
  if (nonCanonicalHost) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  } else if (req.path === '/lancamentos' && hasCatalogFilterQuery(req.query)) {
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  next();
});
const ALLOWED_HOSTS = resolveAllowedHosts(process.env);
app.use(
  createHostAllowlistMiddleware({
    allowedHosts: ALLOWED_HOSTS,
    trustProxyHeaders: TRUSTED_PROXY_HEADERS,
  }),
);
app.use(createCanonicalRedirectMiddleware({ canonicalOrigin: SITE_URL }));
app.use(createLegacyComparisonRedirectMiddleware());
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ALLOWED_HOSTS,
  trustProxyHeaders: TRUSTED_PROXY_HEADERS,
});

const SSR_HTML_CACHE_CONTROL = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60';
const SSR_NOT_FOUND_CACHE_CONTROL = 'public, max-age=60, s-maxage=300';
const SSR_SERVER_ERROR_CACHE_CONTROL = 'no-store, no-cache, must-revalidate';
const SSR_SERVER_ERROR_RETRY_AFTER = '30';
const LLMS_CACHE_CONTROL = 'public, max-age=300, s-maxage=300, stale-while-revalidate=60';
const SEO_STATIC_CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';
const DISCOVERY_CORS_ALLOW_ORIGIN = '*';

app.get('/robots.txt', (req, res) => {
  const effectiveHost = extractEffectiveHostname(req.headers);
  const body = isNonCanonicalHost(effectiveHost, CANONICAL_HOST)
    ? NON_CANONICAL_ROBOTS_TXT
    : buildRobotsTxt(SITE_URL);

  res
    .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
    .setHeader('Cache-Control', resolveCacheControl(res, SEO_STATIC_CACHE_CONTROL))
    .type('text/plain')
    .send(body);
});

app.get('/llms.txt', async (_req, res, next) => {
  try {
    const artifacts = await getCachedLlmsArtifacts(SITE_URL);
    res
      .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
      .setHeader('Cache-Control', resolveCacheControl(res, LLMS_CACHE_CONTROL))
      .setHeader('Last-Modified', artifacts.lastModifiedHeader)
      .type('text/plain; charset=utf-8')
      .send(artifacts.llmsTxt);
  } catch (error) {
    next(error);
  }
});

app.get('/llms-full.txt', async (_req, res, next) => {
  try {
    const artifacts = await getCachedLlmsArtifacts(SITE_URL);
    res
      .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
      .setHeader('Cache-Control', resolveCacheControl(res, LLMS_CACHE_CONTROL))
      .setHeader('Last-Modified', artifacts.lastModifiedHeader)
      .type('text/markdown; charset=utf-8')
      .send(artifacts.llmsFullTxt);
  } catch (error) {
    next(error);
  }
});

app.get(['/.well-known/ard.json', '/.well-known/ai-catalog.json'], async (_req, res, next) => {
  try {
    const { ardJson } = await getCachedAiDiscovery(SITE_URL);
    res
      .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
      .setHeader('Cache-Control', resolveCacheControl(res, SEO_STATIC_CACHE_CONTROL))
      .type('application/json; charset=utf-8')
      .send(ardJson);
  } catch (error) {
    next(error);
  }
});

app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const xml = await getCachedSitemapXml(
      SITE_URL,
      BUILD_LAST_MOD ? { defaultLastMod: BUILD_LAST_MOD } : undefined,
    );
    res
      .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
      .setHeader('Cache-Control', resolveCacheControl(res, SEO_STATIC_CACHE_CONTROL))
      .type('application/xml')
      .send(xml);
  } catch (error) {
    next(error);
  }
});

const HASHED_ASSET_PATTERN = /-[A-Za-z0-9_-]{8}\.(?:js|css|woff2|svg|png|jpe?g|webp|avif)$/i;

/**
 * Serve static files from /browser.
 * Content-hashed bundles receive immutable 1-year caching; unhashed public
 * assets (images, icons) use shorter TTL with CDN stale-while-revalidate.
 */
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      const publicPolicy = HASHED_ASSET_PATTERN.test(filePath)
        ? 'public, max-age=31536000, immutable'
        : SEO_STATIC_CACHE_CONTROL;
      res.setHeader('Cache-Control', resolveCacheControl(res as express.Response, publicPolicy));
    },
  }),
);

/**
 * Serve explicit `.md` endpoints for all public routes with CDN-safe headers,
 * and redirect origin-level `Accept: text/markdown` requests on canonical HTML
 * routes to their `.md` counterparts with `302 Found` and `private, no-store`.
 */
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }

  const parsedRoute = parseMarkdownNegotiableRoute(req.path);
  if (!parsedRoute) {
    return next();
  }

  if (!parsedRoute.explicitMd) {
    if (!prefersMarkdownAccept(req.headers.accept)) {
      return next();
    }
    const rawUrl = req.originalUrl || req.url || req.path;
    const queryIndex = rawUrl.indexOf('?');
    const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex);
    const redirectTarget = `${buildMarkdownPath(parsedRoute)}${query}`;
    res
      .vary('Accept')
      .setHeader('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL)
      .redirect(302, redirectTarget);
    return;
  }

  try {
    const artifacts = await getCachedLlmsArtifacts(SITE_URL);
    let markdown: string | undefined;
    let canonicalPath = buildCanonicalPath(parsedRoute);
    let cacheControl = resolveCacheControl(res, SSR_HTML_CACHE_CONTROL);

    switch (parsedRoute.kind) {
      case 'home':
        markdown = artifacts.indexMd;
        break;
      case 'lancamentos':
        markdown = artifacts.lancamentosMd;
        break;
      case 'bairros':
        markdown = artifacts.bairrosMd;
        break;
      case 'privacidade':
        markdown = artifacts.privacidadeMd;
        break;
      case 'termos':
        markdown = artifacts.termosMd;
        break;
      case 'launch':
        markdown = parsedRoute.slug ? artifacts.launchesBySlug.get(parsedRoute.slug) : undefined;
        break;
      case 'bairro':
        markdown = parsedRoute.slug ? artifacts.bairrosBySlug.get(parsedRoute.slug) : undefined;
        break;
      case 'comparar': {
        const rawUrl = req.originalUrl || req.url || req.path;
        const hasQueryParams = rawUrl.includes('?') || Object.keys(req.query).length > 0;
        const requestedSlugs = parseComparisonSlugs(req.query['comparar']);
        const matchedLaunches = requestedSlugs
          .map((slug) => artifacts.launchesDataBySlug.get(slug))
          .filter((item): item is NonNullable<typeof item> => item !== undefined);
        markdown = buildComparisonMarkdown(
          SITE_URL,
          matchedLaunches,
          requestedSlugs,
          artifacts.publishedLaunches,
        );
        if (matchedLaunches.length > 0) {
          const encodedSlugs = matchedLaunches
            .map((launch) => encodeURIComponent(launch.slug.trim()))
            .join(',');
          canonicalPath = `/comparar?comparar=${encodedSlugs}`;
        }
        if (hasQueryParams) {
          cacheControl = PRIVATE_NO_STORE_CACHE_CONTROL;
        }
        break;
      }
    }

    res.setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN);
    if (!isNonCanonicalResponse(res)) {
      res.setHeader('X-Robots-Tag', 'noindex, follow');
    }

    if (!markdown) {
      res
        .status(404)
        .setHeader('Cache-Control', resolveCacheControl(res, SSR_NOT_FOUND_CACHE_CONTROL))
        .type('text/plain; charset=utf-8')
        .send('Not Found\n');
      return;
    }

    const canonicalUrl = buildCanonicalUrl(canonicalPath, SITE_URL);
    res
      .setHeader('Cache-Control', cacheControl)
      .setHeader('Link', `<${canonicalUrl}>; rel="canonical"`)
      .setHeader('Last-Modified', artifacts.lastModifiedHeader)
      .type('text/markdown; charset=utf-8')
      .send(markdown);
  } catch (error) {
    next(error);
  }
});

/**
 * Normalize `/lancamentos` query parameters ahead of Angular SSR so unknown
 * tracking keys never fragment SSR output and oversized/free-text queries get
 * bounded or `private, no-store` Cache-Control policies.
 */
app.use(createCatalogQueryNormalizationMiddleware(SSR_HTML_CACHE_CONTROL));

/**
 * Handle all other requests by rendering the Angular application.
 * Sets Blaze free-tier CDN Cache-Control headers on SSR HTML responses so
 * Firebase Hosting / Cloud CDN absorbs traffic and prevents repeated Firestore reads.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => {
      if (!response) {
        return next();
      }
      const headers = new Headers(response.headers);
      if (response.status >= 500) {
        headers.set('Cache-Control', SSR_SERVER_ERROR_CACHE_CONTROL);
        if (!headers.has('retry-after')) {
          headers.set('Retry-After', SSR_SERVER_ERROR_RETRY_AFTER);
        }
      } else if (isNonCanonicalResponse(res)) {
        headers.set('Cache-Control', PRIVATE_NO_STORE_CACHE_CONTROL);
      } else if (!headers.has('cache-control')) {
        if (response.status >= 200 && response.status < 300) {
          const catalogCacheControl =
            typeof res.locals['catalogCacheControl'] === 'string'
              ? res.locals['catalogCacheControl']
              : SSR_HTML_CACHE_CONTROL;
          headers.set('Cache-Control', catalogCacheControl);
        } else if (response.status === 404) {
          headers.set('Cache-Control', SSR_NOT_FOUND_CACHE_CONTROL);
        }
      }
      if (response.status >= 200 && response.status < 300) {
        const markdownAlternatePath = resolveMarkdownAlternatePath(req.path);
        if (markdownAlternatePath) {
          let alternateHref = markdownAlternatePath;
          if (req.path === '/comparar') {
            const slugs = parseComparisonSlugs(req.query['comparar']);
            if (slugs.length > 0) {
              alternateHref = `${markdownAlternatePath}?comparar=${slugs.map((slug) => encodeURIComponent(slug)).join(',')}`;
            }
          }
          headers.append('Link', `<${alternateHref}>; rel="alternate"; type="text/markdown"`);
        }
        headers.append('Link', '</llms.txt>; rel="describedby"; type="text/plain"');
        headers.append('Link', '</.well-known/ard.json>; rel="ard"');
      }
      const responseVary = headers.get('vary');
      if (responseVary) {
        for (const field of responseVary.split(',')) {
          const trimmed = field.trim();
          if (trimmed) {
            res.vary(trimmed);
          }
        }
        headers.delete('vary');
      }

      const cachedResponse = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      return writeResponseToNodeResponse(cachedResponse, res);
    })
    .catch(next);
});

function resolvePort(): number | string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) {
      continue;
    }
    const nextArg = args[i + 1];
    if ((arg === '--port' || arg === '-p') && nextArg) {
      return Number(nextArg) || nextArg;
    }
    if (arg.startsWith('--port=')) {
      const val = arg.slice('--port='.length);
      return Number(val) || val;
    }
  }
  return process.env['PORT'] || 4000;
}

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by `--port <number>` CLI arg, `PORT` env variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = resolvePort();
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
