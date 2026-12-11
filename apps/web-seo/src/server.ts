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
import { getCachedLlmsArtifacts } from './app/core/llms';
import { resolveSiteUrl } from './app/core/site.config';
import { formatLastMod, getCachedSitemapXml } from './app/core/sitemap';
import { createCatalogQueryNormalizationMiddleware } from './server-catalog-query';
import {
  appendVaryHeader,
  isMarkdownNegotiablePath,
  parseMarkdownNegotiableRoute,
  prefersMarkdownAccept,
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

export const RELEASE_HEADER_NAME = 'X-App-Release';

const SAFE_RELEASE_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

function sanitizeReleaseId(rawValue: string | undefined): string | undefined {
  if (typeof rawValue !== 'string') {
    return undefined;
  }
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto') {
    return undefined;
  }
  return SAFE_RELEASE_ID_PATTERN.test(trimmed) ? trimmed : undefined;
}

/**
 * Resolves a non-sensitive release identifier (commit SHA, Cloud Run revision,
 * or deterministic server bundle build timestamp) for live deployment probes.
 */
export function resolveReleaseId(
  env: Record<string, string | undefined> = process.env,
  serverFilePath: string = fileURLToPath(import.meta.url),
): string {
  for (const key of ['APP_RELEASE_ID', 'COMMIT_SHA', 'GITHUB_SHA', 'K_REVISION'] as const) {
    const candidate = sanitizeReleaseId(env[key]);
    if (candidate) {
      return candidate;
    }
  }

  try {
    const { mtime } = statSync(serverFilePath);
    return `build-${mtime.toISOString().replace(/\.\d{3}Z$/, 'Z')}`;
  } catch {
    return 'unknown';
  }
}

export const RELEASE_ID = resolveReleaseId();

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());

const CATALOG_NOINDEX_QUERY_KEYS = ['q', 'bairro', 'tipologia', 'objetivo', 'comparar'] as const;

function hasCatalogFilterQuery(query: express.Request['query']): boolean {
  return CATALOG_NOINDEX_QUERY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(query, key));
}

app.use((req, res, next) => {
  res.vary('Host');
  res.vary('X-Forwarded-Host');
  res.vary('X-Forwarded-Proto');
  res.setHeader(RELEASE_HEADER_NAME, RELEASE_ID);
  for (const [header, value] of Object.entries(
    buildSecurityHeaders({ isHttps: isHttpsRequest(req), env: process.env }),
  )) {
    res.setHeader(header, value);
  }
  if (isNonCanonicalHost(extractEffectiveHostname(req.headers), CANONICAL_HOST)) {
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
    .vary('Host')
    .vary('X-Forwarded-Host')
    .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
    .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
    .type('text/plain')
    .send(body);
});

app.get('/llms.txt', async (_req, res, next) => {
  try {
    const artifacts = await getCachedLlmsArtifacts(SITE_URL);
    res
      .setHeader('Access-Control-Allow-Origin', DISCOVERY_CORS_ALLOW_ORIGIN)
      .setHeader('Cache-Control', LLMS_CACHE_CONTROL)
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
      .setHeader('Cache-Control', LLMS_CACHE_CONTROL)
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
      .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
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
      .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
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
      if (HASHED_ASSET_PATTERN.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL);
      }
    },
  }),
);

/**
 * Negotiate markdown for launch and neighborhood routes when the client
 * explicitly requests `.md` or prefers `text/markdown` over `text/html`.
 */
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }

  const parsedRoute = parseMarkdownNegotiableRoute(req.path);
  if (!parsedRoute) {
    return next();
  }

  if (!parsedRoute.explicitMd && !prefersMarkdownAccept(req.headers.accept)) {
    return next();
  }

  try {
    const artifacts = await getCachedLlmsArtifacts(SITE_URL);
    const markdown =
      parsedRoute.kind === 'launch'
        ? artifacts.launchesBySlug.get(parsedRoute.slug)
        : artifacts.bairrosBySlug.get(parsedRoute.slug);

    res.vary('Accept');
    if (!markdown) {
      res
        .status(404)
        .setHeader('Cache-Control', SSR_NOT_FOUND_CACHE_CONTROL)
        .type('text/plain; charset=utf-8')
        .send('Not Found\n');
      return;
    }

    res
      .setHeader('Cache-Control', SSR_HTML_CACHE_CONTROL)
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
      if (isMarkdownNegotiablePath(req.path)) {
        appendVaryHeader(headers, 'Accept');
      }
      if (response.status >= 500) {
        headers.set('Cache-Control', SSR_SERVER_ERROR_CACHE_CONTROL);
        if (!headers.has('retry-after')) {
          headers.set('Retry-After', SSR_SERVER_ERROR_RETRY_AFTER);
        }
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
