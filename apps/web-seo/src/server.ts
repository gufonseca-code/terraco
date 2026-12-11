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
import { generateSitemapXml } from './app/core/sitemap';

const browserDistFolder = join(import.meta.dirname, '../browser');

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
app.use(compression());

app.use((req, res, next) => {
  res.setHeader(RELEASE_HEADER_NAME, RELEASE_ID);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
const angularApp = new AngularNodeAppEngine({
  allowedHosts: [
    'localhost',
    '127.0.0.1',
    'meuterraco.com.br',
    'www.meuterraco.com.br',
    '*.meuterraco.com.br',
    '*.web.app',
    '*.firebaseapp.com',
    '*.hosted.app',
    '*.run.app',
  ],
  trustProxyHeaders: true,
});

const SITE_URL = (
  process.env['NEXT_PUBLIC_SITE_URL'] ??
  process.env['SITE_URL'] ??
  'https://meuterraco.com.br'
).replace(/\/+$/, '');

const SSR_HTML_CACHE_CONTROL = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60';
const SSR_NOT_FOUND_CACHE_CONTROL = 'public, max-age=60, s-maxage=300';
const SEO_STATIC_CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

app.get('/robots.txt', (_req, res) => {
  res
    .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
    .type('text/plain')
    .send(`User-Agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

app.get('/llms.txt', (_req, res) => {
  res
    .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
    .type('text/plain; charset=utf-8')
    .sendFile(join(browserDistFolder, 'llms.txt'), (err) => {
      if (err && !res.headersSent) {
        res
          .type('text/plain; charset=utf-8')
          .send(
            `# Terraço\n\n> Curadoria de lançamentos imobiliários residenciais em Belo Horizonte (MG), com plantas claras e atendimento direto no WhatsApp.\n\n## Páginas Principais\n\n- [Início](${SITE_URL}/)\n- [Catálogo de Lançamentos](${SITE_URL}/lancamentos)\n- [Guia de Bairros](${SITE_URL}/bairros)\n`,
          );
      }
    });
});

app.get(['/.well-known/ard.json', '/.well-known/ai-catalog.json'], (req, res) => {
  const manifestFile = req.path.endsWith('ai-catalog.json') ? 'ai-catalog.json' : 'ard.json';
  const sendArdFallback = () => {
    const devArdPath = join(process.cwd(), `apps/web-seo/public/.well-known/${manifestFile}`);
    res
      .type('application/json; charset=utf-8')
      .sendFile(devArdPath, { dotfiles: 'allow' }, (fallbackErr) => {
        if (fallbackErr && !res.headersSent) {
          res.status(404).json({ error: 'ARD manifest not found' });
        }
      });
  };

  res
    .setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL)
    .type('application/json; charset=utf-8')
    .sendFile(
      join(browserDistFolder, `.well-known/${manifestFile}`),
      { dotfiles: 'allow' },
      (err) => {
        if (err && !res.headersSent) {
          sendArdFallback();
        }
      },
    );
});

app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const xml = await generateSitemapXml(SITE_URL);
    res.setHeader('Cache-Control', SEO_STATIC_CACHE_CONTROL).type('application/xml').send(xml);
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
const IMMUTABLE_IMAGE_PATTERN = /\.(?:png|jpe?g|webp|avif|svg|ico)$/i;

app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, filePath) => {
      if (HASHED_ASSET_PATTERN.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (IMMUTABLE_IMAGE_PATTERN.test(filePath)) {
        res.setHeader(
          'Cache-Control',
          'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
        );
      } else {
        res.setHeader(
          'Cache-Control',
          'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
        );
      }
    },
  }),
);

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
      if (!headers.has('cache-control')) {
        if (response.status >= 200 && response.status < 300) {
          headers.set('Cache-Control', SSR_HTML_CACHE_CONTROL);
        } else if (response.status === 404) {
          headers.set('Cache-Control', SSR_NOT_FOUND_CACHE_CONTROL);
        }
      }
      if (response.status >= 200 && response.status < 300) {
        headers.append('Link', '</.well-known/ard.json>; rel="ard"');
      }

      // Security headers for all responses
      if (!headers.has('X-Content-Type-Options')) {
        headers.set('X-Content-Type-Options', 'nosniff');
      }
      if (!headers.has('X-Frame-Options')) {
        headers.set('X-Frame-Options', 'DENY');
      }
      if (!headers.has('Referrer-Policy')) {
        headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      }
      if (!headers.has('Permissions-Policy')) {
        headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      }
      if (!headers.has('Strict-Transport-Security') && req.secure) {
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      if (!headers.has('Content-Security-Policy')) {
        headers.set(
          'Content-Security-Policy',
          [
            "default-src 'self' https:",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:",
            "style-src 'self' 'unsafe-inline' https: fonts.googleapis.com",
            "font-src 'self' https: fonts.gstatic.com data:",
            "img-src 'self' data: https:",
            "connect-src 'self' https: wss:",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
          ].join('; '),
        );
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
    if ((arg === '--port' || arg === '-p') && args[i + 1]) {
      return Number(args[i + 1]) || args[i + 1];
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
