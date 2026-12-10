import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import { join } from 'node:path';
import { getCachedAiDiscovery } from './app/core/ai-discovery';
import { getCachedLlmsArtifacts } from './app/core/llms';
import { resolveSiteUrl } from './app/core/site.config';
import { getCachedSitemapXml } from './app/core/sitemap';
import {
  appendVaryHeader,
  isMarkdownNegotiablePath,
  parseMarkdownNegotiableRoute,
  prefersMarkdownAccept,
} from './server-markdown';
import {
  createCanonicalRedirectMiddleware,
  extractEffectiveHostname,
  isNonCanonicalHost,
} from './server-redirects';
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  CONTENT_SECURITY_POLICY,
  isHttpsRequest,
  resolveAllowedHosts,
  SECURITY_HEADERS,
  TRUSTED_PROXY_HEADERS,
} from './server-security';

export { buildContentSecurityPolicy, CONTENT_SECURITY_POLICY, SECURITY_HEADERS };

const browserDistFolder = join(import.meta.dirname, '../browser');

const SITE_URL = resolveSiteUrl();
const CANONICAL_HOST = new URL(SITE_URL).hostname.toLowerCase();

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());

app.use((req, res, next) => {
  for (const [header, value] of Object.entries(
    buildSecurityHeaders({ isHttps: isHttpsRequest(req), env: process.env }),
  )) {
    res.setHeader(header, value);
  }
  if (isNonCanonicalHost(extractEffectiveHostname(req.headers), CANONICAL_HOST)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});
app.use(createCanonicalRedirectMiddleware({ canonicalOrigin: SITE_URL }));
const angularApp = new AngularNodeAppEngine({
  allowedHosts: resolveAllowedHosts(process.env),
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
    ? 'User-Agent: *\nDisallow: /\n'
    : `User-Agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;

  res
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
    const xml = await getCachedSitemapXml(SITE_URL);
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
          headers.set('Cache-Control', SSR_HTML_CACHE_CONTROL);
        } else if (response.status === 404) {
          headers.set('Cache-Control', SSR_NOT_FOUND_CACHE_CONTROL);
        }
      }
      if (response.status >= 200 && response.status < 300) {
        headers.append('Link', '</.well-known/ard.json>; rel="ard"');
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
