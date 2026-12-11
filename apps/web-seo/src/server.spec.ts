import { existsSync, readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const { handleMock, previousAllowedHosts } = vi.hoisted(() => {
  const savedAllowedHosts = process.env['ALLOWED_HOSTS'];
  process.env['ALLOWED_HOSTS'] = 'terraco--terraco-a5ff7.us-east4.hosted.app';
  return {
    previousAllowedHosts: savedAllowedHosts,
    handleMock: vi.fn(
      async () =>
        new Response('<!doctype html><html><body>SSR OK</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    ),
  };
});

vi.mock('@angular/ssr/node', () => ({
  AngularNodeAppEngine: class {
    handle = handleMock;
  },
  createNodeRequestHandler: vi.fn((handler) => handler),
  isMainModule: vi.fn(() => false),
  writeResponseToNodeResponse: vi.fn(async (source: Response, destination: ServerResponse) => {
    destination.statusCode = source.status;
    for (const [name, value] of source.headers.entries()) {
      destination.setHeader(name, value);
    }
    const body = await source.text();
    destination.end(body);
  }),
}));

import { clearAiDiscoveryCache, getCachedAiDiscovery } from './app/core/ai-discovery';
import { BAIRROS_BH } from './app/core/bairros.data';
import { BairrosService } from './app/core/bairros.service';
import { LANCAMENTOS } from './app/core/lancamentos.data';
import { LancamentosService, normalizeLancamento } from './app/core/lancamentos.service';
import { clearLlmsCache, getCachedLlmsArtifacts } from './app/core/llms';
import { resolveSiteUrl, type FirebaseEnvironmentConfig } from './app/core/site.config';
import { clearSitemapCache, getCachedSitemapXml } from './app/core/sitemap';
import { CSP_SCRIPT_HASHES } from './csp-script-hashes';
import { BUILD_LAST_MOD, CONTENT_SECURITY_POLICY, app, resolveBuildLastMod } from './server';
import {
  appendVaryHeader,
  buildCanonicalPath,
  buildMarkdownPath,
  isMarkdownNegotiablePath,
  parseComparisonSlugs,
  parseMarkdownNegotiableRoute,
  prefersMarkdownAccept,
  resolveMarkdownAlternatePath,
} from './server-markdown';
import {
  AI_SEARCH_CRAWLERS,
  AI_TRAINING_CRAWLERS,
  NON_CANONICAL_ROBOTS_TXT,
  buildRobotsTxt,
} from './server-robots';
import { SECURITY_HEADERS, STRICT_TRANSPORT_SECURITY } from './server-security';

const UNCONFIGURED_FIREBASE: FirebaseEnvironmentConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
  measurementId: '',
  metaPixelId: '',
  firestoreDatabaseId: '(default)',
  recaptchaEnterpriseSiteKey: '',
  useEmulators: false,
  emulators: {
    firestoreHost: '127.0.0.1:8080',
    storageHost: '127.0.0.1:9199',
  },
};

interface FirebaseConfig {
  apphosting?: {
    backendId: string;
    rootDir: string;
  };
  firestore?: {
    rules: string;
  };
  storage?: {
    rules: string;
  };
  emulators?: Record<string, unknown>;
  hosting?: unknown;
}

function parseVaryTokens(varyHeader: string | null): string[] {
  if (!varyHeader) {
    return [];
  }
  return varyHeader
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function expectNoDisallowedVaryTokens(res: globalThis.Response, label?: string): void {
  const tokens = parseVaryTokens(res.headers.get('vary'));
  for (const disallowed of ['host', 'x-forwarded-host', 'x-forwarded-proto', 'accept']) {
    expect(tokens, label).not.toContain(disallowed);
  }
}

describe('Express server security headers & CSP parity', () => {
  let server: ReturnType<typeof app.listen>;
  let baseUrl: string;

  beforeAll(async () => {
    const siteUrl = resolveSiteUrl();
    const serverLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([...LANCAMENTOS]),
      loadBySlug: vi.fn(async (slug: string) => LANCAMENTOS.find((item) => item.slug === slug)),
    };
    const serverBairrosReader = {
      loadList: vi.fn().mockResolvedValue([...BAIRROS_BH]),
      loadBySlug: vi.fn(async (slug: string) => BAIRROS_BH.find((item) => item.slug === slug)),
    };

    clearLlmsCache();
    clearAiDiscoveryCache();
    clearSitemapCache();
    await Promise.all([
      getCachedLlmsArtifacts(siteUrl, { serverLaunchesReader, serverBairrosReader }),
      getCachedAiDiscovery(siteUrl, {
        serverLaunchesReader,
        serverBairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
      getCachedSitemapXml(siteUrl, {
        serverLaunchesReader,
        serverBairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
    ]);

    await new Promise<void>((resolveListen) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolveListen();
      });
    });
  });

  afterAll(async () => {
    clearLlmsCache();
    if (previousAllowedHosts === undefined) {
      delete process.env['ALLOWED_HOSTS'];
    } else {
      process.env['ALLOWED_HOSTS'] = previousAllowedHosts;
    }
    clearAiDiscoveryCache();
    clearSitemapCache();
    await new Promise<void>((resolveClose, rejectClose) => {
      server.close((err) => (err ? rejectClose(err) : resolveClose()));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns identical App Hosting security headers, strict CSP, and 2xx HTML Link header', async () => {
    const [rootRes, robotsRes] = await Promise.all([
      fetch(`${baseUrl}/`),
      fetch(`${baseUrl}/robots.txt`),
    ]);

    expect(rootRes.status).toBe(200);
    expect(robotsRes.status).toBe(200);

    for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
      const normalized = header.toLowerCase();
      expect(rootRes.headers.get(normalized)).toBe(value);
      expect(robotsRes.headers.get(normalized)).toBe(value);
    }

    expect(rootRes.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
    expect(rootRes.headers.get('cache-control')).toContain('s-maxage=300');
    const rootLink = rootRes.headers.get('link') ?? '';
    expect(rootLink).toContain('</index.md>; rel="alternate"; type="text/markdown"');
    expect(rootLink).toContain('</llms.txt>; rel="describedby"; type="text/plain"');
    expect(rootLink).toContain('</.well-known/ard.json>; rel="ard"');
  });

  it('forbids unsafe-eval and wildcard https: while enforcing object-src and frame-ancestors none', () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain("'unsafe-eval'");
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/\bhttps:(?=\s|;|$)/);
    expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-ancestors 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("base-uri 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain("form-action 'self'");

    const scriptSrc = CONTENT_SECURITY_POLICY.split('; ').find((d) => d.startsWith('script-src '));
    expect(scriptSrc).toBeDefined();
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(CSP_SCRIPT_HASHES.length).toBeGreaterThan(0);
    for (const hash of CSP_SCRIPT_HASHES) {
      expect(hash).toMatch(/^'sha256-[A-Za-z0-9+/]+={0,2}'$/);
      expect(scriptSrc).toContain(hash);
    }
    const scriptSrcTokens = scriptSrc!.split(/\s+/).slice(1);
    expect(scriptSrcTokens).toContain('https://www.googletagmanager.com/gtag/js');
    expect(scriptSrcTokens).toContain('https://connect.facebook.net');
    expect(scriptSrcTokens).toContain('https://www.google.com/recaptcha/');
    expect(scriptSrcTokens).toContain('https://www.gstatic.com/recaptcha/');
    expect(scriptSrcTokens).not.toContain('https://www.googletagmanager.com');
    expect(scriptSrcTokens).not.toContain('https://www.google.com');
    expect(scriptSrcTokens).not.toContain('https://www.gstatic.com');
  });

  it('serves /robots.txt with explicit AI search and training directives, sitemap, and llms.txt pointer', async () => {
    const res = await fetch(`${baseUrl}/robots.txt`, {
      headers: { 'x-forwarded-host': 'meuterraco.com.br' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
    );

    const body = await res.text();
    for (const bot of AI_SEARCH_CRAWLERS) {
      expect(body).toContain(`User-agent: ${bot}\nAllow: /`);
    }
    for (const bot of AI_TRAINING_CRAWLERS) {
      expect(body).toContain(`User-agent: ${bot}\nDisallow: /`);
    }
    expect(body).toContain('User-agent: *\nAllow: /');
    expect(body).toContain('Sitemap: https://meuterraco.com.br/sitemap.xml');
    expect(body).toContain('https://meuterraco.com.br/llms.txt');
  });

  it('normalizes trailing slashes and supports custom policies in buildRobotsTxt', () => {
    const custom = buildRobotsTxt('https://meuterraco.com.br///', {
      searchCrawlers: ['OAI-SearchBot'],
      trainingCrawlers: ['GPTBot'],
      trainingDirective: 'Disallow',
    });

    expect(custom).toContain('User-agent: OAI-SearchBot\nAllow: /');
    expect(custom).toContain('User-agent: GPTBot\nDisallow: /');
    expect(custom).toContain('Sitemap: https://meuterraco.com.br/sitemap.xml');
    expect(custom).toContain('# llms.txt: https://meuterraco.com.br/llms.txt');
    expect(custom).not.toContain('///');
  });

  it('emits derived hub and legal <lastmod> dates while preserving Firestore updatedAt and BUILD_LAST_MOD fallback', async () => {
    expect(BUILD_LAST_MOD).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    clearSitemapCache();

    vi.spyOn(LancamentosService.prototype, 'loadLancamentos').mockResolvedValue([
      normalizeLancamento('prime-view', {
        slug: 'prime-view',
        nome: 'Prime View',
        imagem: '/images/lancamentos/prime-view.webp',
        published: true,
        updatedAt: '2026-11-15',
      }),
      normalizeLancamento('horizon', {
        slug: 'horizon',
        nome: 'Horizon',
        imagem: '/images/lancamentos/horizon.webp',
        published: true,
      }),
    ]);
    vi.spyOn(BairrosService.prototype, 'loadBairros').mockResolvedValue([
      {
        slug: 'buritis',
        nome: 'Buritis',
        regiao: 'Oeste',
        cidade: 'Belo Horizonte',
        resumo: 'Bairro residencial na região Oeste.',
        mobilidade: 'Acesso pela Avenida Professor Mário Werneck.',
        matchBairros: ['Buritis'],
        published: true,
        updatedAt: '2026-11-20',
      },
    ]);

    const [firstRes, secondRes] = await Promise.all([
      fetch(`${baseUrl}/sitemap.xml`),
      fetch(`${baseUrl}/sitemap.xml`),
    ]);

    expect(firstRes.status).toBe(200);
    expect(secondRes.status).toBe(200);
    expect(firstRes.headers.get('content-type')).toContain('application/xml');
    expect(firstRes.headers.get('cache-control')).toBe(
      'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
    );

    const firstXml = await firstRes.text();
    const secondXml = await secondRes.text();
    expect(secondXml).toBe(firstXml);

    expect(firstXml).toContain(
      '  <url>\n    <loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-11-20</lastmod>\n  </url>',
    );
    expect(firstXml).toContain(
      '  <url>\n    <loc>https://meuterraco.com.br/lancamentos</loc>\n    <lastmod>2026-11-15</lastmod>\n  </url>',
    );
    expect(firstXml).toContain(
      '  <url>\n    <loc>https://meuterraco.com.br/bairros</loc>\n    <lastmod>2026-11-20</lastmod>\n  </url>',
    );
    expect(firstXml).toContain(
      '  <url>\n    <loc>https://meuterraco.com.br/privacidade</loc>\n    <lastmod>2026-12-01</lastmod>\n  </url>',
    );
    expect(firstXml).toContain(
      '  <url>\n    <loc>https://meuterraco.com.br/termos</loc>\n    <lastmod>2026-11-01</lastmod>\n  </url>',
    );

    // Dynamic entries with Firestore updatedAt keep their own dates
    expect(firstXml).toContain(
      `  <url>\n    <loc>https://meuterraco.com.br/lancamentos/prime-view</loc>\n    <lastmod>2026-11-15</lastmod>`,
    );
    expect(firstXml).toContain(
      `  <url>\n    <loc>https://meuterraco.com.br/bairros/buritis</loc>\n    <lastmod>2026-11-20</lastmod>\n  </url>`,
    );
    // Dynamic entry without updatedAt falls back to BUILD_LAST_MOD
    expect(firstXml).toContain(
      `  <url>\n    <loc>https://meuterraco.com.br/lancamentos/horizon</loc>\n    <lastmod>${BUILD_LAST_MOD}</lastmod>`,
    );
  });

  it('resolves deterministic build lastmod from SITE_BUILD_DATE or bundle mtime without inventing dates', () => {
    expect(resolveBuildLastMod({ SITE_BUILD_DATE: '2026-12-09' }, '/nonexistent/server.mjs')).toBe(
      '2026-12-09',
    );
    expect(
      resolveBuildLastMod({ SITE_BUILD_DATE: '2026-12-09T18:30:00Z' }, '/nonexistent/server.mjs'),
    ).toBe('2026-12-09');
    expect(
      resolveBuildLastMod(
        { SITE_BUILD_DATE: 'not-a-date' },
        resolve(import.meta.dirname, 'server.ts'),
      ),
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(resolveBuildLastMod({}, '/nonexistent/path/server.mjs')).toBeUndefined();
  });

  it('removes legacy Hosting config from firebase.json and deletes shadowed public/robots.txt', () => {
    const firebaseJsonPath = resolve(import.meta.dirname, '../../../firebase.json');
    const firebaseConfig = JSON.parse(readFileSync(firebaseJsonPath, 'utf-8')) as FirebaseConfig;

    expect(firebaseConfig.hosting).toBeUndefined();
    expect(firebaseConfig.apphosting?.backendId).toBe('terraco');
    expect(firebaseConfig.apphosting?.rootDir).toBe('/apps/web-seo');
    expect(firebaseConfig.firestore?.rules).toBe('firestore.rules');
    expect(firebaseConfig.storage?.rules).toBe('storage.rules');
    expect(firebaseConfig.emulators).toBeDefined();

    const shadowedRobotsPath = resolve(import.meta.dirname, '../public/robots.txt');
    expect(existsSync(shadowedRobotsPath)).toBe(false);
  });

  it('emits X-Robots-Tag: noindex, nofollow and Disallow: / on /robots.txt for non-canonical hosts and ignores spoofed leftmost forwarded hosts', async () => {
    const [
      canonicalRoot,
      canonicalRobots,
      spoofedCanonicalRobots,
      loopbackRobots,
      previewRoot,
      previewRobots,
    ] = await Promise.all([
      fetch(`${baseUrl}/`, { headers: { 'x-forwarded-host': 'meuterraco.com.br' } }),
      fetch(`${baseUrl}/robots.txt`, { headers: { 'x-forwarded-host': 'meuterraco.com.br' } }),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-host': 'preview.example, meuterraco.com.br' },
      }),
      fetch(`${baseUrl}/robots.txt`),
      fetch(`${baseUrl}/`, {
        headers: { 'x-forwarded-host': 'terraco--terraco-a5ff7.us-east4.hosted.app' },
      }),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-host': 'terraco--terraco-a5ff7.us-east4.hosted.app' },
      }),
    ]);

    expect(canonicalRoot.status).toBe(200);
    expect(canonicalRoot.headers.get('x-robots-tag')).toBeNull();
    expect(canonicalRoot.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
    );
    expectNoDisallowedVaryTokens(canonicalRoot, 'canonicalRoot');

    expect(canonicalRobots.headers.get('x-robots-tag')).toBeNull();
    expect(canonicalRobots.headers.get('cache-control')).toBe(
      'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
    );
    expectNoDisallowedVaryTokens(canonicalRobots, 'canonicalRobots');
    expect(await canonicalRobots.text()).toContain('Allow: /');

    expect(spoofedCanonicalRobots.status).toBe(200);
    expect(spoofedCanonicalRobots.headers.get('x-robots-tag')).toBeNull();
    expectNoDisallowedVaryTokens(spoofedCanonicalRobots, 'spoofedCanonicalRobots');
    expect(await spoofedCanonicalRobots.text()).toContain('Allow: /');

    expect(loopbackRobots.headers.get('x-robots-tag')).toBeNull();
    expect(await loopbackRobots.text()).toContain('Allow: /');

    expect(previewRoot.status).toBe(200);
    expect(previewRoot.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(previewRoot.headers.get('cache-control')).toBe('private, no-store');
    expect(previewRobots.status).toBe(200);
    expect(previewRobots.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(previewRobots.headers.get('cache-control')).toBe('private, no-store');
    expectNoDisallowedVaryTokens(previewRobots, 'previewRobots');
    const previewRobotsBody = await previewRobots.text();
    expect(previewRobotsBody).toBe(NON_CANONICAL_ROBOTS_TXT);
    expect(previewRobotsBody).not.toContain('Allow: /');
  });

  it('redirects mirror hosts with 301, X-Robots-Tag: noindex, nofollow, and CDN-safe Vary headers across all paths', async () => {
    for (const mirrorHost of [
      'terraco-a5ff7.web.app',
      'terraco-a5ff7.firebaseapp.com',
      'www.meuterraco.com.br',
    ]) {
      for (const path of ['/', '/robots.txt', '/rota-inexistente-404']) {
        const res = await fetch(`${baseUrl}${path}`, {
          redirect: 'manual',
          headers: { 'x-forwarded-host': mirrorHost },
        });
        expect(res.status, `${mirrorHost}${path}`).toBe(301);
        expect(res.headers.get('location')).toBe(`https://meuterraco.com.br${path}`);
        expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
        expectNoDisallowedVaryTokens(res, `${mirrorHost}${path}`);
      }
    }
  });

  it('emits only CDN-safe Vary: Accept-Encoding on compressed publicly cached SSR responses', async () => {
    handleMock.mockResolvedValueOnce(
      new Response(`<!doctype html><html><body>${'SSR OK '.repeat(300)}</body></html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );

    const res = await fetch(`${baseUrl}/`, {
      headers: {
        'accept-encoding': 'gzip',
        'x-forwarded-host': 'meuterraco.com.br',
      },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
    );
    expect(parseVaryTokens(res.headers.get('vary'))).toEqual(['accept-encoding']);
  });

  it('configures trust proxy and emits HSTS only for HTTPS or rightmost forwarded HTTPS requests', async () => {
    expect(app.get('trust proxy')).toBe(1);

    const [httpRes, forwardedHttpsRes, forwardedHttpRes] = await Promise.all([
      fetch(`${baseUrl}/robots.txt`),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-proto': 'http, https' },
      }),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-proto': 'https, http' },
      }),
    ]);

    expect(httpRes.headers.get('strict-transport-security')).toBeNull();
    expect(forwardedHttpRes.headers.get('strict-transport-security')).toBeNull();
    expect(forwardedHttpsRes.headers.get('strict-transport-security')).toBe(
      STRICT_TRANSPORT_SECURITY,
    );
    expect(forwardedHttpsRes.headers.get('vary') ?? '').not.toContain('X-Forwarded-Proto');
  });

  it('sets Cache-Control: no-store, no-cache, must-revalidate and Retry-After: 30 on 503/5xx SSR responses while keeping 404 cache headers', async () => {
    handleMock.mockResolvedValueOnce(
      new Response('<!doctype html><html><body>503 Temporary Error</body></html>', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );

    const res503 = await fetch(`${baseUrl}/lancamentos/transient-outage`);
    expect(res503.status).toBe(503);
    expect(res503.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');
    expect(res503.headers.get('retry-after')).toBe('30');

    handleMock.mockResolvedValueOnce(
      new Response('<!doctype html><html><body>404 Not Found</body></html>', {
        status: 404,
        statusText: 'Not Found',
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );

    const res404 = await fetch(`${baseUrl}/lancamentos/inexistente`);
    expect(res404.status).toBe(404);
    expect(res404.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=300');
    expect(res404.headers.get('retry-after')).toBeNull();
  });

  it('redirects GET and HEAD /lancamentos?comparar=<slugs> to /comparar?comparar=<slugs> with HTTP 302', async () => {
    const [getRes, headRes, plainRes] = await Promise.all([
      fetch(`${baseUrl}/lancamentos?comparar=prime-view,horizon`, { redirect: 'manual' }),
      fetch(`${baseUrl}/lancamentos?comparar=prime-view,horizon`, {
        method: 'HEAD',
        redirect: 'manual',
      }),
      fetch(`${baseUrl}/lancamentos`, { redirect: 'manual' }),
    ]);

    expect(getRes.status).toBe(302);
    expect(getRes.headers.get('location')).toBe('/comparar?comparar=prime-view,horizon');

    expect(headRes.status).toBe(302);
    expect(headRes.headers.get('location')).toBe('/comparar?comparar=prime-view,horizon');

    expect(plainRes.status).toBe(200);
  });

  it('sets X-Robots-Tag: noindex, follow on parameterized /lancamentos filter requests while preserving clean /lancamentos and non-canonical noindex, nofollow', async () => {
    const canonicalHeaders = { 'x-forwarded-host': 'meuterraco.com.br' };
    const previewHeaders = { 'x-forwarded-host': 'terraco--terraco-a5ff7.us-east4.hosted.app' };

    const [
      qRes,
      bairroRes,
      tipologiaRes,
      objetivoRes,
      compararRes,
      cleanRes,
      trackingOnlyRes,
      previewFilteredRes,
    ] = await Promise.all([
      fetch(`${baseUrl}/lancamentos?q=Estoril`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?bairro=Estoril`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?tipologia=2%20quartos`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?objetivo=Investir`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?comparar=prime-view,horizon`, {
        headers: canonicalHeaders,
        redirect: 'manual',
      }),
      fetch(`${baseUrl}/lancamentos`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?utm_source=google`, { headers: canonicalHeaders }),
      fetch(`${baseUrl}/lancamentos?q=Estoril`, { headers: previewHeaders }),
    ]);

    for (const [label, res] of [
      ['q', qRes],
      ['bairro', bairroRes],
      ['tipologia', tipologiaRes],
      ['objetivo', objetivoRes],
    ] as const) {
      expect(res.status, label).toBe(200);
      expect(res.headers.get('x-robots-tag'), label).toBe('noindex, follow');
    }

    expect(compararRes.status).toBe(302);
    expect(compararRes.headers.get('x-robots-tag')).toBe('noindex, follow');

    expect(cleanRes.status).toBe(200);
    expect(cleanRes.headers.get('x-robots-tag')).toBeNull();

    expect(trackingOnlyRes.status).toBe(200);
    expect(trackingOnlyRes.headers.get('x-robots-tag')).toBeNull();

    expect(previewFilteredRes.status).toBe(200);
    expect(previewFilteredRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('normalizes /lancamentos query parameters ahead of Angular SSR and sets appropriate Cache-Control headers', async () => {
    handleMock.mockClear();

    const structuredRes = await fetch(
      `${baseUrl}/lancamentos?tipologia=2%20quartos&utm_source=partner&fbclid=xyz`,
    );
    expect(structuredRes.status).toBe(200);
    expect(structuredRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
    );
    const firstReq = (
      handleMock.mock.calls[0] as unknown as [{ url?: string; originalUrl?: string }]
    )[0];
    expect(firstReq.url).toBe('/lancamentos?tipologia=2+quartos');
    expect(firstReq.originalUrl).toBe('/lancamentos?tipologia=2+quartos');

    const freeTextRes = await fetch(`${baseUrl}/lancamentos?q=%20Estoril%20&utm_medium=cpc`);
    expect(freeTextRes.status).toBe(200);
    expect(freeTextRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=60, stale-while-revalidate=30',
    );
    const secondReq = (
      handleMock.mock.calls[1] as unknown as [{ url?: string; originalUrl?: string }]
    )[0];
    expect(secondReq.url).toBe('/lancamentos?q=Estoril');
    expect(secondReq.originalUrl).toBe('/lancamentos?q=Estoril');

    const oversizedTerm = 'e'.repeat(120);
    const oversizedRes = await fetch(`${baseUrl}/lancamentos?q=${oversizedTerm}`);
    expect(oversizedRes.status).toBe(200);
    expect(oversizedRes.headers.get('cache-control')).toBe('private, no-store');
    const thirdReq = (
      handleMock.mock.calls[2] as unknown as [{ url?: string; originalUrl?: string }]
    )[0];
    expect(thirdReq.url).toBe(`/lancamentos?q=${'e'.repeat(80)}`);
    expect(thirdReq.originalUrl).toBe(`/lancamentos?q=${'e'.repeat(80)}`);
  });

  it('rejects untrusted X-Forwarded-Host with HTTP 400 plain-text and no Cache-Control before redirects or pre-SSR routes', async () => {
    for (const path of ['/', '/robots.txt', '/bairros/']) {
      const res = await fetch(`${baseUrl}${path}`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'untrusted.example' },
      });
      expect(res.status, path).toBe(400);
      expect(res.headers.get('content-type')).toContain('text/plain');
      expect(res.headers.get('cache-control')).toBeNull();
      expect(res.headers.get('location')).toBeNull();
    }
  });

  it('serves dynamic /llms.txt and /llms-full.txt with valid non-1980 Last-Modified and live catalog data', async () => {
    const [llmsRes, fullRes, ardRes] = await Promise.all([
      fetch(`${baseUrl}/llms.txt`),
      fetch(`${baseUrl}/llms-full.txt`),
      fetch(`${baseUrl}/.well-known/ard.json`),
    ]);

    expect(llmsRes.status).toBe(200);
    expect(llmsRes.headers.get('content-type')).toContain('text/plain');
    expect(llmsRes.headers.get('content-type')).toContain('charset=utf-8');
    expect(llmsRes.headers.get('cache-control')).toContain('s-maxage=300');
    expect(llmsRes.headers.get('access-control-allow-origin')).toBe('*');

    const lastModified = llmsRes.headers.get('last-modified');
    expect(lastModified).toBeTruthy();
    const parsedDate = new Date(lastModified!);
    expect(Number.isNaN(parsedDate.getTime())).toBe(false);
    expect(parsedDate.getUTCFullYear()).toBeGreaterThan(1980);

    const llmsBody = await llmsRes.text();
    expect(llmsBody).toContain('Prime View');
    expect(llmsBody).toContain('Upside Square');
    expect(llmsBody).toContain('Horizon');
    expect(llmsBody).toContain('Brumadinho 165');
    expect(llmsBody).toContain('R$ 596.403');
    expect(llmsBody).toContain('Março/2030');
    expect(llmsBody).toContain('/llms-full.txt');

    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get('content-type')).toContain('text/markdown');
    expect(fullRes.headers.get('access-control-allow-origin')).toBe('*');
    expect(fullRes.headers.get('last-modified')).toBeTruthy();
    const fullBody = await fullRes.text();
    expect(fullBody).toContain('# Terraço — Catálogo Completo em Markdown');
    expect(fullBody).toContain('### Upside Square — Santa Efigênia');
    expect(fullBody).toContain('Rua Domingos Vieira, nº 176');
    expect(fullBody).toContain('Como é morar no bairro Estoril em Belo Horizonte?');

    expect(ardRes.status).toBe(200);
    const ardBody = await ardRes.text();
    expect(ardBody).toContain('/llms-full.txt');
  });

  it('serves explicit .md endpoints for all eight public route groups with CORS, canonical Link, noindex, and CDN-safe headers', async () => {
    const cases: readonly {
      readonly path: string;
      readonly expectedCanonical: string;
      readonly expectedSnippet: string;
      readonly expectedCacheControl: string;
    }[] = [
      {
        path: '/index.md',
        expectedCanonical: 'https://meuterraco.com.br',
        expectedSnippet: '# Terraço — Lançamentos Imobiliários em Belo Horizonte',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/lancamentos.md',
        expectedCanonical: 'https://meuterraco.com.br/lancamentos',
        expectedSnippet: 'Prime View',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/bairros.md',
        expectedCanonical: 'https://meuterraco.com.br/bairros',
        expectedSnippet: 'Estoril',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/comparar.md',
        expectedCanonical: 'https://meuterraco.com.br/comparar',
        expectedSnippet: 'Lançamentos Disponíveis para Comparação',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/comparar.md?comparar=prime-view,horizon',
        expectedCanonical: 'https://meuterraco.com.br/comparar?comparar=prime-view,horizon',
        expectedSnippet: '# Comparativo: Prime View vs Horizon — Terraço',
        expectedCacheControl: 'private, no-store',
      },
      {
        path: '/privacidade.md',
        expectedCanonical: 'https://meuterraco.com.br/privacidade',
        expectedSnippet: '# Política de Privacidade — Terraço',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/termos.md',
        expectedCanonical: 'https://meuterraco.com.br/termos',
        expectedSnippet: '# Termos de Uso — Terraço',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/lancamentos/upside-square.md',
        expectedCanonical: 'https://meuterraco.com.br/lancamentos/upside-square',
        expectedSnippet: '# Upside Square — Santa Efigênia',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/bairros/estoril.md',
        expectedCanonical: 'https://meuterraco.com.br/bairros/estoril',
        expectedSnippet: '# Estoril — Belo Horizonte (MG)',
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
    ];

    for (const testCase of cases) {
      const res = await fetch(`${baseUrl}${testCase.path}`, {
        headers: { accept: 'text/html' },
      });
      expect(res.status, testCase.path).toBe(200);
      expect(res.headers.get('content-type'), testCase.path).toBe('text/markdown; charset=utf-8');
      expect(res.headers.get('access-control-allow-origin'), testCase.path).toBe('*');
      expect(res.headers.get('link'), testCase.path).toBe(
        `<${testCase.expectedCanonical}>; rel="canonical"`,
      );
      expect(res.headers.get('x-robots-tag'), testCase.path).toBe('noindex, follow');
      expect(res.headers.get('cache-control'), testCase.path).toBe(testCase.expectedCacheControl);
      expect(res.headers.get('last-modified'), testCase.path).toBeTruthy();
      expectNoDisallowedVaryTokens(res, testCase.path);
      const body = await res.text();
      expect(body, testCase.path).toContain(testCase.expectedSnippet);
    }

    const notFoundSuffixRes = await fetch(`${baseUrl}/bairros/non-existent-bairro.md`);
    expect(notFoundSuffixRes.status).toBe(404);
    expect(notFoundSuffixRes.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=300');
    expect(notFoundSuffixRes.headers.get('access-control-allow-origin')).toBe('*');
    expect(notFoundSuffixRes.headers.get('x-robots-tag')).toBe('noindex, follow');
    expectNoDisallowedVaryTokens(notFoundSuffixRes, '404 .md');
  });

  it('redirects Accept: text/markdown (including equal-weight) on canonical HTML routes to .md with 302 and private, no-store while keeping HTML CDN-cacheable', async () => {
    const [
      homeRedirect,
      lancamentosRedirect,
      launchRedirect,
      bairroRedirect,
      compararRedirect,
      htmlRes,
    ] = await Promise.all([
      fetch(`${baseUrl}/`, {
        redirect: 'manual',
        headers: { accept: 'text/markdown, text/html' },
      }),
      fetch(`${baseUrl}/lancamentos`, {
        redirect: 'manual',
        headers: { accept: 'text/html, text/markdown' },
      }),
      fetch(`${baseUrl}/lancamentos/upside-square`, {
        redirect: 'manual',
        headers: { accept: 'text/markdown' },
      }),
      fetch(`${baseUrl}/bairros/estoril`, {
        redirect: 'manual',
        headers: { accept: 'text/markdown, text/html;q=0.8' },
      }),
      fetch(`${baseUrl}/comparar?comparar=prime-view,horizon`, {
        redirect: 'manual',
        headers: { accept: 'text/markdown, text/html' },
      }),
      fetch(`${baseUrl}/lancamentos/upside-square`, {
        headers: { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
      }),
    ]);

    for (const [label, res, expectedLocation] of [
      ['/', homeRedirect, '/index.md'],
      ['/lancamentos', lancamentosRedirect, '/lancamentos.md'],
      ['/lancamentos/upside-square', launchRedirect, '/lancamentos/upside-square.md'],
      ['/bairros/estoril', bairroRedirect, '/bairros/estoril.md'],
      ['/comparar?comparar=...', compararRedirect, '/comparar.md?comparar=prime-view,horizon'],
    ] as const) {
      expect(res.status, label).toBe(302);
      expect(res.headers.get('location'), label).toBe(expectedLocation);
      expect(res.headers.get('cache-control'), label).toBe('private, no-store');
      expect(res.headers.get('vary')?.toLowerCase(), label).toContain('accept');
    }

    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    expect(htmlRes.headers.get('cache-control')).toBe(
      'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
    );
    expectNoDisallowedVaryTokens(htmlRes, 'htmlRes');
    const htmlLink = htmlRes.headers.get('link') ?? '';
    expect(htmlLink).toContain(
      '</lancamentos/upside-square.md>; rel="alternate"; type="text/markdown"',
    );
    expect(htmlLink).toContain('</llms.txt>; rel="describedby"; type="text/plain"');
    expect(htmlLink).toContain('</.well-known/ard.json>; rel="ard"');
    expect(await htmlRes.text()).toContain('SSR OK');
  });

  it('serves dynamic ARD v1.0 manifests and sets Access-Control-Allow-Origin: * on all discovery routes', async () => {
    const [rootRes, robotsRes, llmsRes, llmsFullRes, ardRes, aiCatalogRes, sitemapRes] =
      await Promise.all([
        fetch(`${baseUrl}/`),
        fetch(`${baseUrl}/robots.txt`),
        fetch(`${baseUrl}/llms.txt`),
        fetch(`${baseUrl}/llms-full.txt`),
        fetch(`${baseUrl}/.well-known/ard.json`),
        fetch(`${baseUrl}/.well-known/ai-catalog.json`),
        fetch(`${baseUrl}/sitemap.xml`),
      ]);

    expect(rootRes.headers.get('access-control-allow-origin')).toBeNull();
    expect(rootRes.headers.get('link')).toContain('</.well-known/ard.json>; rel="ard"');

    for (const [label, res] of [
      ['/robots.txt', robotsRes],
      ['/llms.txt', llmsRes],
      ['/llms-full.txt', llmsFullRes],
      ['/.well-known/ard.json', ardRes],
      ['/.well-known/ai-catalog.json', aiCatalogRes],
      ['/sitemap.xml', sitemapRes],
    ] as const) {
      expect(res.status, label).toBe(200);
      expect(res.headers.get('access-control-allow-origin'), label).toBe('*');
    }

    const [llmsBody, ardBody, aiCatalogBody] = await Promise.all([
      llmsRes.text(),
      ardRes.text(),
      aiCatalogRes.text(),
    ]);

    expect(llmsBody).toContain('ARD v1.0');
    expect(ardBody).toBe(aiCatalogBody);

    const parsedArd = JSON.parse(ardBody) as {
      specVersion: string;
      entries: {
        identifier: string;
        capabilities?: string[];
        data?: {
          launches?: {
            slug: string;
            name: string;
            neighborhood: string;
            bedrooms: string;
            area: string;
            parking: string;
            delivery: string | null;
            startingPrice: number | null;
            url: string;
          }[];
        };
      }[];
    };

    expect(parsedArd.specVersion).toBe('1.0');
    const launchesEntry = parsedArd.entries.find(
      (entry) => entry.identifier === 'urn:air:meuterraco.com.br:web:launches-catalog',
    );
    expect(launchesEntry?.capabilities).toEqual(['list_launches', 'get_launch_details']);
    expect(launchesEntry?.data?.launches?.length).toBeGreaterThan(0);
    for (const launch of launchesEntry?.data?.launches ?? []) {
      expect(typeof launch.slug).toBe('string');
      expect(typeof launch.name).toBe('string');
      expect(typeof launch.neighborhood).toBe('string');
      expect(typeof launch.bedrooms).toBe('string');
      expect(typeof launch.area).toBe('string');
      expect(typeof launch.parking).toBe('string');
      expect(launch.delivery === null || typeof launch.delivery === 'string').toBe(true);
      expect(launch.startingPrice === null || typeof launch.startingPrice === 'number').toBe(true);
      expect(launch.url).toContain(`/lancamentos/${launch.slug}`);
    }
  });
});

describe('server-markdown negotiation helpers', () => {
  it('evaluates Accept header quality preferences accurately including equal-weight headers', () => {
    expect(prefersMarkdownAccept('text/markdown')).toBe(true);
    expect(prefersMarkdownAccept('text/markdown, text/html;q=0.9')).toBe(true);
    expect(prefersMarkdownAccept('text/html;q=0.5, text/markdown;q=0.8')).toBe(true);
    expect(prefersMarkdownAccept('text/markdown; charset=utf-8, */*;q=0.5')).toBe(true);
    expect(prefersMarkdownAccept('text/html, text/markdown')).toBe(true);
    expect(prefersMarkdownAccept('text/markdown, text/html')).toBe(true);
    expect(prefersMarkdownAccept('text/html;q=0.8, text/markdown;q=0.8')).toBe(true);

    expect(prefersMarkdownAccept(undefined)).toBe(false);
    expect(prefersMarkdownAccept('*/*')).toBe(false);
    expect(prefersMarkdownAccept('text/html,application/xhtml+xml,*/*;q=0.8')).toBe(false);
    expect(prefersMarkdownAccept('text/html;q=0.9, text/markdown;q=0.8')).toBe(false);
    expect(prefersMarkdownAccept('text/markdown;q=0')).toBe(false);
    expect(prefersMarkdownAccept('text/markdown;q=0, text/html;q=0')).toBe(false);
  });

  it('parses all public routes and their .md counterparts cleanly', () => {
    expect(parseMarkdownNegotiableRoute('/')).toEqual({ kind: 'home', explicitMd: false });
    expect(parseMarkdownNegotiableRoute('/index.md')).toEqual({ kind: 'home', explicitMd: true });
    expect(parseMarkdownNegotiableRoute('/lancamentos')).toEqual({
      kind: 'lancamentos',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/lancamentos.md')).toEqual({
      kind: 'lancamentos',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/bairros')).toEqual({
      kind: 'bairros',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/bairros.md')).toEqual({
      kind: 'bairros',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/comparar')).toEqual({
      kind: 'comparar',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/comparar.md')).toEqual({
      kind: 'comparar',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/privacidade')).toEqual({
      kind: 'privacidade',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/privacidade.md')).toEqual({
      kind: 'privacidade',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/termos')).toEqual({
      kind: 'termos',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/termos.md')).toEqual({
      kind: 'termos',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/lancamentos/upside-square')).toEqual({
      kind: 'launch',
      slug: 'upside-square',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/lancamentos/upside-square.md')).toEqual({
      kind: 'launch',
      slug: 'upside-square',
      explicitMd: true,
    });
    expect(parseMarkdownNegotiableRoute('/bairros/estoril/')).toEqual({
      kind: 'bairro',
      slug: 'estoril',
      explicitMd: false,
    });
    expect(parseMarkdownNegotiableRoute('/index')).toBeNull();
    expect(parseMarkdownNegotiableRoute('/rota-desconhecida')).toBeNull();

    expect(buildMarkdownPath({ kind: 'home', explicitMd: false })).toBe('/index.md');
    expect(buildCanonicalPath({ kind: 'home', explicitMd: true })).toBe('/');
    expect(resolveMarkdownAlternatePath('/')).toBe('/index.md');
    expect(resolveMarkdownAlternatePath('/lancamentos')).toBe('/lancamentos.md');
    expect(resolveMarkdownAlternatePath('/index.md')).toBeNull();

    expect(parseComparisonSlugs('prime-view, HORIZON, prime-view')).toEqual([
      'prime-view',
      'horizon',
    ]);

    expect(isMarkdownNegotiablePath('/lancamentos/upside-square')).toBe(true);
    expect(isMarkdownNegotiablePath('/lancamentos/upside-square.md')).toBe(false);
    expect(isMarkdownNegotiablePath('/bairros/estoril')).toBe(true);
    expect(isMarkdownNegotiablePath('/')).toBe(true);

    const headers = new Headers({ Vary: 'Accept-Encoding' });
    appendVaryHeader(headers, 'Accept');
    appendVaryHeader(headers, 'accept');
    expect(headers.get('vary')).toBe('Accept-Encoding, Accept');
  });
});
