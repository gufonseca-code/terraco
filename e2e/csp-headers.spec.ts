import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const DIST_BROWSER_DIR = resolve(process.cwd(), 'apps/web-seo/dist/web-seo/browser');

function findBuiltHashedAsset(extension: '.js' | '.css'): string {
  const entries = readdirSync(DIST_BROWSER_DIR);
  const match = entries.find(
    (entry) => entry.endsWith(extension) && /-[A-Z0-9]{8,}\./i.test(entry),
  );
  if (!match) {
    throw new Error(`Expected a hashed ${extension} bundle in ${DIST_BROWSER_DIR}`);
  }
  return `/${match}`;
}

function getCloudflareHeadersCsp(): string {
  const headersPath = resolve(DIST_BROWSER_DIR, '_headers');
  const headersContent = readFileSync(headersPath, 'utf8');
  const match = headersContent.match(/^\s*Content-Security-Policy:\s*(.+)$/m);
  if (!match?.[1]) {
    throw new Error(`Content-Security-Policy header not found in ${headersPath}`);
  }
  return match[1].trim();
}

function parseCspDirectives(csp: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      directives.set(tokens[0].toLowerCase(), tokens.slice(1));
    }
  }
  return directives;
}

function hasEffectiveUnsafeInline(tokens: string[]): boolean {
  const lower = tokens.map((token) => token.toLowerCase());
  if (!lower.includes("'unsafe-inline'")) {
    return false;
  }
  const hasMitigator = lower.some(
    (token) =>
      token.startsWith("'nonce-") ||
      token.startsWith("'sha256-") ||
      token.startsWith("'sha384-") ||
      token.startsWith("'sha512-") ||
      token === "'strict-dynamic'",
  );
  return !hasMitigator;
}

test.describe('Unified hardened Content-Security-Policy', () => {
  test('static HTML routes return identical hardened CSP headers matching _headers', async ({
    request,
  }) => {
    const expectedCsp = getCloudflareHeadersCsp();
    const routes: Array<{ path: string; expectedStatus: number; expectedCacheControl: string }> = [
      {
        path: '/',
        expectedStatus: 200,
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/lancamentos',
        expectedStatus: 200,
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/index.html',
        expectedStatus: 200,
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/lancamentos/index.html',
        expectedStatus: 200,
        expectedCacheControl: 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
      },
      {
        path: '/rota-inexistente-csp-check',
        expectedStatus: 404,
        expectedCacheControl: 'public, max-age=60, s-maxage=300',
      },
    ];
    const observedCsps = new Map<string, string>();

    for (const { path, expectedStatus, expectedCacheControl } of routes) {
      const response = await request.get(path);
      expect(response.status(), `Expected ${expectedStatus} for ${path}`).toBe(expectedStatus);

      const csp = response.headers()['content-security-policy'];
      expect(csp, `Expected CSP header for ${path}`).toBe(expectedCsp);
      expect(response.headers()['x-frame-options']).toBe('DENY');

      const directives = parseCspDirectives(csp);
      const scriptSrc = directives.get('script-src') ?? [];
      expect(scriptSrc).toContain("'self'");
      expect(scriptSrc).toContain('https://www.googletagmanager.com');
      expect(scriptSrc).toContain('https://connect.facebook.net');
      expect(
        scriptSrc.some((token) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(token)),
        `Expected SHA-256 script hashes in script-src for ${path}`,
      ).toBe(true);
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(
        hasEffectiveUnsafeInline(scriptSrc),
        `Expected no effective 'unsafe-inline' in script-src for ${path}`,
      ).toBe(false);
      expect(scriptSrc).not.toContain("'unsafe-eval'");
      expect(scriptSrc).not.toContain('https:');
      expect(directives.get('object-src')).toEqual(["'none'"]);
      expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
      expect(directives.get('base-uri')).toEqual(["'self'"]);
      expect(directives.get('form-action')).toEqual(["'self'"]);

      const cacheControl = response.headers()['cache-control'];
      expect(cacheControl, `Expected HTML Cache-Control header for ${path}`).toBe(
        expectedCacheControl,
      );

      observedCsps.set(path, csp);
    }

    const uniqueCsps = new Set(observedCsps.values());
    expect(uniqueCsps.size).toBe(1);
  });

  test('static assets and metadata routes return single-value detached Cache-Control headers', async ({
    request,
  }) => {
    const hashedJsPath = findBuiltHashedAsset('.js');
    const hashedCssPath = findBuiltHashedAsset('.css');

    const assetExpectations: Array<{ path: string; cacheControl: string }> = [
      { path: hashedJsPath, cacheControl: 'public, max-age=31536000, immutable' },
      { path: hashedCssPath, cacheControl: 'public, max-age=31536000, immutable' },
      {
        path: '/images/lancamentos/prime-view/cover.webp',
        cacheControl: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
      {
        path: '/icon.svg',
        cacheControl: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
      {
        path: '/favicon.ico',
        cacheControl: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
      {
        path: '/apple-touch-icon.png',
        cacheControl: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      },
      {
        path: '/sitemap.xml',
        cacheControl: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
      {
        path: '/robots.txt',
        cacheControl: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
      {
        path: '/llms.txt',
        cacheControl: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
      {
        path: '/.well-known/ard.json',
        cacheControl: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
      {
        path: '/404.html',
        cacheControl: 'public, max-age=60, s-maxage=300',
      },
    ];

    for (const { path, cacheControl: expectedCacheControl } of assetExpectations) {
      const response = await request.get(path);
      expect(response.status(), `Expected 200 for ${path}`).toBe(200);

      const cacheControlHeaders = response
        .headersArray()
        .filter((header) => header.name.toLowerCase() === 'cache-control');
      expect(
        cacheControlHeaders,
        `Expected exactly one Cache-Control header for ${path}`,
      ).toHaveLength(1);

      const observedCacheControl = cacheControlHeaders[0].value;
      expect(observedCacheControl, `Unexpected Cache-Control header for ${path}`).toBe(
        expectedCacheControl,
      );
      expect(
        observedCacheControl.match(/\bmax-age=/gi) ?? [],
        `Expected a single max-age directive for ${path}`,
      ).toHaveLength(1);
      expect(response.headers()['x-frame-options']).toBe('DENY');
    }
  });

  test('404 responses and /404.html include X-Robots-Tag: noindex, nofollow and noindex meta tags', async ({
    request,
  }) => {
    const notFoundPaths = [
      '/rota-inexistente-404',
      '/lancamentos/nao-existe-404',
      '/bairros/nao-existe',
      '/llms-full.txt',
      '/.well-known/ai-plugin.json',
    ];

    for (const path of notFoundPaths) {
      const response = await request.get(path);
      expect(response.status(), `Expected 404 for ${path}`).toBe(404);
      expect(
        response.headers()['x-robots-tag'],
        `Expected X-Robots-Tag: noindex, nofollow for ${path}`,
      ).toBe('noindex, nofollow');
      const body = await response.text();
      expect(body, `Expected noindex, nofollow meta tag for ${path}`).toMatch(
        /<meta[^>]+name="robots"[^>]+content="noindex,\s*nofollow"/i,
      );
    }

    const direct404 = await request.get('/404.html');
    expect(direct404.status()).toBe(200);
    expect(direct404.headers()['x-robots-tag']).toBe('noindex, nofollow');
    const direct404Body = await direct404.text();
    expect(direct404Body).toMatch(/<meta[^>]+name="robots"[^>]+content="noindex,\s*nofollow"/i);

    const validPaths = [
      '/',
      '/lancamentos',
      '/bairros',
      '/sitemap.xml',
      '/robots.txt',
      '/llms.txt',
      '/.well-known/ard.json',
    ];
    for (const path of validPaths) {
      const response = await request.get(path);
      expect(response.status(), `Expected 200 for ${path}`).toBe(200);
      expect(
        response.headers()['x-robots-tag'],
        `Expected no X-Robots-Tag header for ${path}`,
      ).toBeUndefined();
    }
  });

  test('pages load without CSP violations before and after accepting analytics/pixel consent', async ({
    page,
  }) => {
    const cspViolations: Array<{ violatedDirective: string; blockedURI: string }> = [];
    const cspConsoleErrors: string[] = [];

    await page.addInitScript(() => {
      (
        window as unknown as {
          __TERRACO_ENABLE_ANALYTICS_FOR_TEST__?: boolean;
          __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean;
          __CSP_VIOLATIONS__?: Array<{ violatedDirective: string; blockedURI: string }>;
        }
      ).__TERRACO_ENABLE_ANALYTICS_FOR_TEST__ = true;
      (
        window as unknown as { __TERRACO_ENABLE_META_PIXEL_FOR_TEST__?: boolean }
      ).__TERRACO_ENABLE_META_PIXEL_FOR_TEST__ = true;
      const violations: Array<{ violatedDirective: string; blockedURI: string }> = [];
      (
        window as unknown as {
          __CSP_VIOLATIONS__?: Array<{ violatedDirective: string; blockedURI: string }>;
        }
      ).__CSP_VIOLATIONS__ = violations;
      document.addEventListener('securitypolicyviolation', (event) => {
        violations.push({
          violatedDirective: event.violatedDirective,
          blockedURI: event.blockedURI,
        });
      });
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error' && /content security policy|csp/i.test(msg.text())) {
        cspConsoleErrors.push(msg.text());
      }
    });

    await page.route('**/*googletagmanager.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '/* stubbed gtag.js */',
      });
    });

    await page.route('**/*connect.facebook.net/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '/* stubbed fbevents.js */',
      });
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const banner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
    if (await banner.isVisible()) {
      await banner.getByRole('button', { name: 'Aceitar' }).click();
      await expect(banner).toBeHidden();
    }

    await page.waitForTimeout(300);

    const homeViolations = await page.evaluate(
      () =>
        (
          window as unknown as {
            __CSP_VIOLATIONS__?: Array<{ violatedDirective: string; blockedURI: string }>;
          }
        ).__CSP_VIOLATIONS__ ?? [],
    );
    cspViolations.push(...homeViolations);

    await page.goto('/lancamentos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    const lancamentosViolations = await page.evaluate(
      () =>
        (
          window as unknown as {
            __CSP_VIOLATIONS__?: Array<{ violatedDirective: string; blockedURI: string }>;
          }
        ).__CSP_VIOLATIONS__ ?? [],
    );
    cspViolations.push(...lancamentosViolations);

    expect(cspViolations).toEqual([]);
    expect(cspConsoleErrors).toEqual([]);
  });
});
