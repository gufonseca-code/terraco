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

import { CSP_SCRIPT_HASHES } from './csp-script-hashes';
import { CONTENT_SECURITY_POLICY, app } from './server';
import { SECURITY_HEADERS, STRICT_TRANSPORT_SECURITY } from './server-security';

interface FirebaseHostingHeader {
  key: string;
  value: string;
}

interface FirebaseConfig {
  hosting: {
    headers: {
      source: string;
      headers: FirebaseHostingHeader[];
    }[];
  }[];
}

describe('Express server security headers & CSP parity', () => {
  let server: ReturnType<typeof app.listen>;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolveListen) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolveListen();
      });
    });
  });

  afterAll(async () => {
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
    expect(scriptSrc).toContain('https://www.googletagmanager.com');
    expect(scriptSrc).toContain('https://connect.facebook.net');
    expect(scriptSrc).toContain('https://www.google.com');
    expect(scriptSrc).toContain('https://www.gstatic.com');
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
  });

  it('configures trust proxy and emits HSTS only for HTTPS or forwarded HTTPS requests', async () => {
    expect(app.get('trust proxy')).toBe(1);

    const [httpRes, forwardedHttpsRes, forwardedHttpRes] = await Promise.all([
      fetch(`${baseUrl}/robots.txt`),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-proto': 'https, http' },
      }),
      fetch(`${baseUrl}/robots.txt`, {
        headers: { 'x-forwarded-proto': 'http, https' },
      }),
    ]);

    expect(httpRes.headers.get('strict-transport-security')).toBeNull();
    expect(forwardedHttpRes.headers.get('strict-transport-security')).toBeNull();
    expect(forwardedHttpsRes.headers.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
  });
});
