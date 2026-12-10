import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import type { ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { handleMock } = vi.hoisted(() => ({
  handleMock: vi.fn(
    async () =>
      new Response('<!doctype html><html><body>SSR OK</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
  ),
}));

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
import { LANCAMENTOS } from './app/core/lancamentos.data';
import { resolveSiteUrl, type FirebaseEnvironmentConfig } from './app/core/site.config';
import { clearSitemapCache, getCachedSitemapXml } from './app/core/sitemap';
import { CSP_SCRIPT_HASHES } from './csp-script-hashes';
import { CONTENT_SECURITY_POLICY, app } from './server';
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

interface FirebaseHostingHeader {
  key: string;
  value: string;
}

interface FirebaseHostingRedirect {
  source?: string;
  regex?: string;
  destination: string;
  type: number;
}

interface FirebaseHostingRewrite {
  source?: string;
  regex?: string;
  destination?: string;
}

interface FirebaseConfig {
  hosting: {
    headers: {
      source: string;
      headers: FirebaseHostingHeader[];
    }[];
    redirects?: FirebaseHostingRedirect[];
    rewrites?: FirebaseHostingRewrite[];
  }[];
}

describe('Express server security headers & CSP parity', () => {
  let server: ReturnType<typeof app.listen>;
  let baseUrl: string;

  beforeAll(async () => {
    const siteUrl = resolveSiteUrl();
    const serverLaunchesReader = {
      loadList: vi.fn().mockResolvedValue(LANCAMENTOS),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader = {
      loadList: vi.fn().mockResolvedValue(BAIRROS_BH),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    clearAiDiscoveryCache();
    clearSitemapCache();
    await Promise.all([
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
    clearAiDiscoveryCache();
    clearSitemapCache();
    await new Promise<void>((resolveClose, rejectClose) => {
      server.close((err) => (err ? rejectClose(err) : resolveClose()));
    });
  });

  it('returns identical strict allowlist CSP and X-Frame-Options: DENY on / and /robots.txt', async () => {
    const [rootRes, robotsRes] = await Promise.all([
      fetch(`${baseUrl}/`),
      fetch(`${baseUrl}/robots.txt`),
    ]);

    expect(rootRes.status).toBe(200);
    expect(robotsRes.status).toBe(200);

    const rootCsp = rootRes.headers.get('content-security-policy');
    const robotsCsp = robotsRes.headers.get('content-security-policy');

    expect(rootCsp).toBe(CONTENT_SECURITY_POLICY);
    expect(robotsCsp).toBe(CONTENT_SECURITY_POLICY);
    expect(rootCsp).toBe(robotsCsp);

    expect(rootRes.headers.get('x-frame-options')).toBe('DENY');
    expect(robotsRes.headers.get('x-frame-options')).toBe('DENY');
    expect(rootRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(robotsRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(rootRes.headers.get('cache-control')).toContain('s-maxage=300');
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

  it('matches firebase.json security headers and Strict-Transport-Security verbatim', () => {
    const firebaseJsonPath = resolve(import.meta.dirname, '../../../firebase.json');
    const firebaseConfig = JSON.parse(readFileSync(firebaseJsonPath, 'utf-8')) as FirebaseConfig;

    const securityBlock = firebaseConfig.hosting[0]?.headers.find(
      (rule) =>
        rule.source === '**' && rule.headers.some((h) => h.key === 'Content-Security-Policy'),
    );
    expect(securityBlock).toBeDefined();

    const firebaseHeaders = new Map(
      securityBlock?.headers.map((header) => [header.key, header.value]) ?? [],
    );

    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      expect(firebaseHeaders.get(key)).toBe(value);
    }

    expect(firebaseHeaders.get('Strict-Transport-Security')).toBe(STRICT_TRANSPORT_SECURITY);
    expect(firebaseHeaders.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('configures firebase.json with 301 mirror redirects excluding /__/ and without /index.html catch-all rewrite', () => {
    const firebaseJsonPath = resolve(import.meta.dirname, '../../../firebase.json');
    const firebaseConfig = JSON.parse(readFileSync(firebaseJsonPath, 'utf-8')) as FirebaseConfig;
    const hosting = firebaseConfig.hosting[0];

    expect(hosting?.rewrites ?? []).not.toContainEqual(
      expect.objectContaining({ source: '**', destination: '/index.html' }),
    );

    const redirectRule = hosting?.redirects?.find(
      (rule) => rule.type === 301 && rule.destination.startsWith('https://meuterraco.com.br'),
    );
    expect(redirectRule).toBeDefined();
    expect(redirectRule?.regex).toBeDefined();

    const pattern = new RegExp(redirectRule!.regex!);
    const resolveTarget = (path: string) => {
      const match = pattern.exec(path);
      if (!match) {
        return null;
      }
      return redirectRule!.destination.replace(':1', match[1] ?? '');
    };

    expect(resolveTarget('/')).toBe('https://meuterraco.com.br/');
    expect(resolveTarget('/robots.txt')).toBe('https://meuterraco.com.br/robots.txt');
    expect(resolveTarget('/rota-inexistente-404')).toBe(
      'https://meuterraco.com.br/rota-inexistente-404',
    );
    expect(resolveTarget('/lancamentos/prime-view')).toBe(
      'https://meuterraco.com.br/lancamentos/prime-view',
    );
    expect(resolveTarget('/_custom')).toBe('https://meuterraco.com.br/_custom');

    expect(resolveTarget('/__/auth/handler')).toBeNull();
    expect(resolveTarget('/__/auth/iframe')).toBeNull();
    expect(resolveTarget('/__/firebase/init.json')).toBeNull();
    expect(resolveTarget('/__/')).toBeNull();
    expect(resolveTarget('/__')).toBeNull();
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
    expect(canonicalRoot.headers.get('vary')).toContain('Host');
    expect(canonicalRoot.headers.get('vary')).toContain('X-Forwarded-Host');
    expect(canonicalRoot.headers.get('vary')).toContain('X-Forwarded-Proto');

    expect(canonicalRobots.headers.get('x-robots-tag')).toBeNull();
    expect(canonicalRobots.headers.get('vary')).toContain('Host');
    expect(canonicalRobots.headers.get('vary')).toContain('X-Forwarded-Host');
    expect(await canonicalRobots.text()).toContain('Allow: /');

    expect(spoofedCanonicalRobots.status).toBe(200);
    expect(spoofedCanonicalRobots.headers.get('x-robots-tag')).toBeNull();
    expect(spoofedCanonicalRobots.headers.get('vary')).toContain('Host');
    expect(spoofedCanonicalRobots.headers.get('vary')).toContain('X-Forwarded-Host');
    expect(await spoofedCanonicalRobots.text()).toContain('Allow: /');

    expect(loopbackRobots.headers.get('x-robots-tag')).toBeNull();
    expect(await loopbackRobots.text()).toContain('Allow: /');

    expect(previewRoot.status).toBe(200);
    expect(previewRoot.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(previewRobots.status).toBe(200);
    expect(previewRobots.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(previewRobots.headers.get('vary')).toContain('Host');
    expect(previewRobots.headers.get('vary')).toContain('X-Forwarded-Host');
    const previewRobotsBody = await previewRobots.text();
    expect(previewRobotsBody).toBe('User-Agent: *\nDisallow: /\n');
    expect(previewRobotsBody).not.toContain('Allow: /');
  });

  it('redirects mirror hosts with 301, Vary headers, and X-Robots-Tag: noindex, nofollow across all paths', async () => {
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
        expect(res.headers.get('vary')).toContain('Host');
        expect(res.headers.get('vary')).toContain('X-Forwarded-Host');
      }
    }
  });

  it('preserves Vary: Accept-Encoding alongside Host, X-Forwarded-Host, and X-Forwarded-Proto on compressed SSR responses', async () => {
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
    const vary = res.headers.get('vary') ?? '';
    expect(vary).toContain('Accept-Encoding');
    expect(vary).toContain('Host');
    expect(vary).toContain('X-Forwarded-Host');
    expect(vary).toContain('X-Forwarded-Proto');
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
      'max-age=31536000; includeSubDomains',
    );
    expect(forwardedHttpsRes.headers.get('vary')).toContain('X-Forwarded-Proto');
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

  it('serves dynamic ARD v1.0 manifests and sets Access-Control-Allow-Origin: * on all discovery routes', async () => {
    const [rootRes, robotsRes, llmsRes, ardRes, aiCatalogRes, sitemapRes] = await Promise.all([
      fetch(`${baseUrl}/`),
      fetch(`${baseUrl}/robots.txt`),
      fetch(`${baseUrl}/llms.txt`),
      fetch(`${baseUrl}/.well-known/ard.json`),
      fetch(`${baseUrl}/.well-known/ai-catalog.json`),
      fetch(`${baseUrl}/sitemap.xml`),
    ]);

    expect(rootRes.headers.get('access-control-allow-origin')).toBeNull();
    expect(rootRes.headers.get('link')).toContain('</.well-known/ard.json>; rel="ard"');

    for (const [label, res] of [
      ['/robots.txt', robotsRes],
      ['/llms.txt', llmsRes],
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

  it('matches firebase.json Access-Control-Allow-Origin: * headers on ARD and llms.txt rules', () => {
    const firebaseJsonPath = resolve(import.meta.dirname, '../../../firebase.json');
    const firebaseConfig = JSON.parse(readFileSync(firebaseJsonPath, 'utf-8')) as FirebaseConfig;
    const rules = firebaseConfig.hosting[0]?.headers ?? [];

    for (const source of ['/.well-known/@(ard|ai-catalog).json', '/llms.txt']) {
      const rule = rules.find((candidate) => candidate.source === source);
      expect(rule, source).toBeDefined();
      const corsHeader = rule?.headers.find(
        (header) => header.key === 'Access-Control-Allow-Origin',
      );
      expect(corsHeader?.value, source).toBe('*');
    }
  });
});
