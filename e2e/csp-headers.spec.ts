import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

interface FirebaseConfig {
  hosting: Array<{
    headers: Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>;
  }>;
}

function getFirebaseHostingCsp(): string {
  const firebaseConfig = JSON.parse(
    readFileSync(resolve(process.cwd(), 'firebase.json'), 'utf8'),
  ) as FirebaseConfig;
  const cspHeader = firebaseConfig.hosting[0].headers
    .flatMap((rule) => rule.headers)
    .find((header) => header.key === 'Content-Security-Policy');
  if (!cspHeader) {
    throw new Error('Content-Security-Policy header not found in firebase.json');
  }
  return cspHeader.value;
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

test.describe('Unified hardened Content-Security-Policy', () => {
  test('SSR and static HTML routes return identical hardened CSP headers matching firebase.json', async ({
    request,
  }) => {
    const expectedCsp = getFirebaseHostingCsp();
    const paths = ['/', '/lancamentos', '/index.html', '/lancamentos/index.html'];
    const observedCsps = new Map<string, string>();

    for (const path of paths) {
      const response = await request.get(path);
      expect(response.status(), `Expected 200 for ${path}`).toBe(200);

      const csp = response.headers()['content-security-policy'];
      expect(csp, `Expected CSP header for ${path}`).toBe(expectedCsp);
      expect(response.headers()['x-frame-options']).toBe('DENY');

      const directives = parseCspDirectives(csp);
      const scriptSrc = directives.get('script-src') ?? [];
      expect(scriptSrc).not.toContain("'unsafe-eval'");
      expect(scriptSrc).not.toContain('https:');
      expect(directives.get('object-src')).toEqual(["'none'"]);
      expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
      expect(directives.get('base-uri')).toEqual(["'self'"]);
      expect(directives.get('form-action')).toEqual(["'self'"]);

      if (path === '/' || path === '/lancamentos') {
        expect(response.headers()['cache-control']).toBe(
          'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
        );
      }

      observedCsps.set(path, csp);
    }

    const uniqueCsps = new Set(observedCsps.values());
    expect(uniqueCsps.size).toBe(1);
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
