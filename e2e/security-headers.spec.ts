import { expect, test } from '@playwright/test';
import { buildContentSecurityPolicy } from '../apps/web-seo/src/server-security';

function getExpectedCsp(): string {
  return buildContentSecurityPolicy(process.env);
}

test.describe('Security headers & unified strict CSP', () => {
  test('returns identical strict CSP and X-Frame-Options: DENY across SSR and metadata routes', async ({
    request,
  }) => {
    const expectedCsp = getExpectedCsp();
    const routes = ['/', '/robots.txt', '/sitemap.xml', '/llms.txt', '/.well-known/ard.json'];

    const responses = await Promise.all(routes.map((route) => request.get(route)));
    for (let i = 0; i < routes.length; i++) {
      const res = responses[i];
      expect(res, `response for ${routes[i]}`).toBeDefined();
      if (!res) continue;
      expect(res.status(), `status for ${routes[i]}`).toBe(200);
      const headers = res.headers();
      const csp = headers['content-security-policy'];

      expect(csp, `CSP on ${routes[i]}`).toBe(expectedCsp);
      const scriptSrc = csp?.split('; ').find((directive) => directive.startsWith('script-src '));
      expect(scriptSrc, `script-src on ${routes[i]}`).toBeDefined();
      expect(scriptSrc, `script-src forbids unsafe-inline on ${routes[i]}`).not.toContain(
        "'unsafe-inline'",
      );
      expect(scriptSrc, `script-src contains sha256 hash on ${routes[i]}`).toMatch(
        /'sha256-[A-Za-z0-9+/]+={0,2}'/,
      );
      expect(csp).not.toContain("'unsafe-eval'");
      expect(csp).not.toMatch(/\bhttps:(?=\s|;|$)/);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    }

    expect(responses[0]?.headers()['cache-control']).toContain('s-maxage=300');
  });

  test('hydrates key routes without CSP console violations', async ({ page }) => {
    const cspViolations: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (text.toLowerCase().includes('content security policy')) {
        cspViolations.push(text);
      }
    });

    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.error(
          `Content Security Policy violation: ${event.violatedDirective} blocked ${event.blockedURI}`,
        );
      });
    });

    const routesToHydrate = [
      '/',
      '/lancamentos',
      '/lancamentos/prime-view',
      '/bairros',
      '/bairros/buritis',
      '/privacidade',
    ];
    for (const route of routesToHydrate) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('site-header')).toBeVisible();
    }

    expect(cspViolations).toEqual([]);
  });
});
