import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import compression from 'compression';
import express from 'express';
import { join } from 'node:path';
import { generateSitemapXml } from './app/core/sitemap';

const browserDistFolder = join(import.meta.dirname, '../browser');

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: https://firebasestorage.googleapis.com https://www.google-analytics.com https://www.facebook.com",
  "connect-src 'self' https://firestore.googleapis.com https://firebasestorage.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const app = express();
app.disable('x-powered-by');
app.use(compression());

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
const BASE_ALLOWED_HOSTS: readonly string[] = [
  'meuterraco.com.br',
  'www.meuterraco.com.br',
  '*.meuterraco.com.br',
  'terraco-a5ff7.web.app',
  'terraco-a5ff7.firebaseapp.com',
];

const LOCAL_ALLOWED_HOSTS: readonly string[] = ['localhost', '127.0.0.1'];

export const TRUSTED_PROXY_HEADERS: readonly string[] = ['x-forwarded-host', 'x-forwarded-proto'];

export function resolveAllowedHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const hosts = new Set<string>(BASE_ALLOWED_HOSTS);

  const isProductionRuntime = env['NODE_ENV'] === 'production' || Boolean(env['K_SERVICE']);
  if (!isProductionRuntime) {
    for (const host of LOCAL_ALLOWED_HOSTS) {
      hosts.add(host);
    }
  }

  const extraHosts = env['ALLOWED_HOSTS'];
  if (extraHosts) {
    for (const rawHost of extraHosts.split(',')) {
      const host = rawHost.trim();
      if (host.length > 0 && host !== '*' && host !== '*:*') {
        hosts.add(host);
      }
    }
  }

  return Array.from(hosts);
}

const angularApp = new AngularNodeAppEngine({
  allowedHosts: resolveAllowedHosts(),
  trustProxyHeaders: TRUSTED_PROXY_HEADERS,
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
        headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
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

const SERVER_ERROR_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Algo deu errado — Terraço</title>
    <style>
      :root {
        color-scheme: light;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        background: #faf8f3;
        color: #1e1d1b;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      header {
        border-bottom: 1px solid #e6e0d5;
        padding: 1.25rem 1.5rem;
      }
      .header-inner {
        max-width: 72rem;
        margin: 0 auto;
        display: flex;
        align-items: center;
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 0.625rem;
        color: #1e1d1b;
        text-decoration: none;
        font-family: Georgia, 'Times New Roman', serif;
        font-size: 1.375rem;
        font-weight: 600;
        letter-spacing: -0.02em;
      }
      main {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 3rem 1.5rem;
      }
      .card {
        width: 100%;
        max-width: 32.5rem;
        background: #fffdf9;
        border: 1px solid #e6e0d5;
        border-radius: 1rem;
        padding: 2.5rem 2rem;
        text-align: center;
      }
      .badge {
        width: 2.5rem;
        height: 2.5rem;
        margin: 0 auto 1rem;
        border-radius: 9999px;
        background: #f3efe6;
        color: #5c5952;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      h1 {
        margin: 0 0 0.625rem;
        font-family: Georgia, 'Times New Roman', serif;
        font-size: 1.625rem;
        font-weight: 600;
        line-height: 1.2;
        letter-spacing: -0.02em;
        color: #1e1d1b;
      }
      p {
        margin: 0 auto 1.75rem;
        max-width: 38ch;
        font-size: 0.9375rem;
        line-height: 1.6;
        color: #5c5952;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.75rem 1.25rem;
      }
      .btn-primary {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        padding: 0.625rem 1.5rem;
        border: 0;
        border-radius: 9999px;
        background: #2e5b46;
        color: #faf8f3;
        font-size: 0.875rem;
        font-weight: 500;
        text-decoration: none;
        cursor: pointer;
      }
      .btn-primary:hover {
        background: #224636;
      }
      .link-secondary {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        color: #1e1d1b;
        font-size: 0.875rem;
        font-weight: 500;
        text-decoration: underline;
        text-underline-offset: 4px;
        text-decoration-color: #c8c2b6;
      }
      .link-secondary:hover {
        color: #2e5b46;
        text-decoration-color: #2e5b46;
      }
    </style>
  </head>
  <body>
    <header>
      <div class="header-inner">
        <a class="brand" href="/">
          <svg aria-hidden="true" width="20" height="16" viewBox="0 0 20 16" fill="none">
            <rect x="4" y="1" width="14" height="2.5" rx="1.25" fill="currentColor" />
            <rect x="0" y="6.75" width="16" height="2.5" rx="1.25" fill="currentColor" />
            <rect x="2" y="12.5" width="18" height="2.5" rx="1.25" fill="currentColor" />
          </svg>
          <span>Terraço</span>
        </a>
      </div>
    </header>
    <main role="alert">
      <div class="card">
        <div class="badge" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12.5" />
            <circle cx="12" cy="16" r="0.6" fill="currentColor" />
          </svg>
        </div>
        <h1>Não foi possível carregar esta página</h1>
        <p>
          Ocorreu uma instabilidade temporária ao preparar o conteúdo. Tente recarregar a página ou
          volte para o início do Terraço.
        </p>
        <div class="actions">
          <button type="button" class="btn-primary" onclick="window.location.reload()">
            Tentar novamente
          </button>
          <a class="link-secondary" href="/">Voltar para o início</a>
          <a class="link-secondary" href="/lancamentos">Ver lançamentos</a>
        </div>
      </div>
    </main>
  </body>
</html>`;

export function renderServerErrorHtml(): string {
  return SERVER_ERROR_HTML;
}

export const ssrErrorHandler: express.ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  console.error('[SSR Error]', req.method, req.originalUrl, err);

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const isNonHtmlRoute = /\.(?:xml|json|txt)$/i.test(req.path);
  const acceptsHtml = !isNonHtmlRoute && req.accepts(['html', 'json', 'text']) === 'html';

  if (acceptsHtml) {
    res.status(500).type('text/html; charset=utf-8').send(SERVER_ERROR_HTML);
    return;
  }

  res.status(500).type('text/plain; charset=utf-8').send('Erro interno do servidor.');
};

app.use(ssrErrorHandler);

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
