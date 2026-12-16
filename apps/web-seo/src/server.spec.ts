import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import type express from 'express';
import { vi } from 'vitest';

const { capturedEngineOptions, mockAngularHandle, mockWriteResponseToNodeResponse } = vi.hoisted(
  () => ({
    capturedEngineOptions: [] as {
      allowedHosts?: readonly string[];
      trustProxyHeaders?: boolean | readonly string[];
    }[],
    mockAngularHandle: vi.fn<() => Promise<Response | null>>(() => Promise.resolve(null)),
    mockWriteResponseToNodeResponse: vi.fn<
      (response: Response, nodeResponse: http.ServerResponse) => Promise<void>
    >(async (response, nodeResponse) => {
      nodeResponse.statusCode = response.status;
      response.headers.forEach((value, key) => {
        nodeResponse.setHeader(key, value);
      });
      nodeResponse.end(await response.text());
    }),
  }),
);

vi.mock('@angular/ssr/node', () => ({
  AngularNodeAppEngine: class {
    constructor(options?: {
      allowedHosts?: readonly string[];
      trustProxyHeaders?: boolean | readonly string[];
    }) {
      capturedEngineOptions.push(options ?? {});
    }
    handle() {
      return mockAngularHandle();
    }
  },
  createNodeRequestHandler: (app: unknown) => app,
  isMainModule: () => false,
  writeResponseToNodeResponse: mockWriteResponseToNodeResponse,
}));

vi.mock('firebase-admin/app', () => ({
  applicationDefault: vi.fn(),
  getApps: () => [],
  initializeApp: vi.fn(),
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: vi.fn(),
}));

import {
  CONTENT_SECURITY_POLICY,
  reqHandler,
  resolveAllowedHosts,
  ssrErrorHandler,
  TRUSTED_PROXY_HEADERS,
} from './server';

interface MockResponse {
  headersSent: boolean;
  statusCode: number;
  contentType: string;
  body: string;
  headers: Record<string, string>;
  setHeader: (name: string, value: string) => MockResponse;
  status: (code: number) => MockResponse;
  type: (contentType: string) => MockResponse;
  send: (body: string) => MockResponse;
}

function createMockResponse(headersSent = false): MockResponse {
  const res: MockResponse = {
    headersSent,
    statusCode: 200,
    contentType: '',
    body: '',
    headers: {},
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    type(contentType: string) {
      this.contentType = contentType;
      return this;
    },
    send(body: string) {
      this.body = body;
      return this;
    },
  };
  return res;
}

function createMockRequest(options: {
  path: string;
  acceptsResult: string | false;
  secure?: boolean;
  headers?: Record<string, string | string[]>;
}): express.Request {
  return {
    method: 'GET',
    path: options.path,
    originalUrl: options.path,
    secure: options.secure ?? false,
    headers: options.headers ?? {},
    accepts: vi.fn().mockReturnValue(options.acceptsResult),
  } as unknown as express.Request;
}

async function sendTestRequest(
  path: string,
  headers: Record<string, string> = {},
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  const server = http.createServer(reqHandler as unknown as http.RequestListener);
  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => resolveListen());
  });

  try {
    const { port } = server.address() as AddressInfo;
    return await new Promise((resolveResponse, rejectResponse) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path,
          method: 'GET',
          headers,
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            body += chunk;
          });
          res.on('end', () => {
            resolveResponse({
              statusCode: res.statusCode ?? 0,
              headers: res.headers,
              body,
            });
          });
        },
      );
      req.on('error', rejectResponse);
      req.end();
    });
  } finally {
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
    });
  }
}

describe('Express SSR error middleware (ssrErrorHandler)', () => {
  it('returns HTTP 500 with Cache-Control: no-store, security headers, and branded HTML for browser HTML requests', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const req = createMockRequest({ path: '/bairros/estoril', acceptsResult: 'html' });
    const res = createMockResponse();
    const next = vi.fn();

    ssrErrorHandler(
      new Error('Simulated SSR failure'),
      req,
      res as unknown as express.Response,
      next,
    );

    expect(errorSpy).toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(500);
    expect(res.contentType).toContain('text/html');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['content-security-policy']).toContain("object-src 'none'");
    expect(res.headers['content-security-policy']).toContain("base-uri 'self'");
    expect(res.headers['content-security-policy']).toContain("form-action 'self'");
    expect(res.body).toContain('Terraço');
    expect(res.body).toContain('Tentar novamente');
    expect(res.body).toContain('Voltar para o início');
    expect(res.body).not.toContain('Simulated SSR failure');

    errorSpy.mockRestore();
  });

  it('returns HTTP 500 plain text with Cache-Control: no-store for /sitemap.xml even when HTML is accepted', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const req = createMockRequest({ path: '/sitemap.xml', acceptsResult: 'html' });
    const res = createMockResponse();
    const next = vi.fn();

    ssrErrorHandler(
      new Error('Sitemap generation crashed'),
      req,
      res as unknown as express.Response,
      next,
    );

    expect(res.statusCode).toBe(500);
    expect(res.contentType).toContain('text/plain');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toBe('Erro interno do servidor.');

    errorSpy.mockRestore();
  });

  it('delegates to next(err) when headers were already sent', () => {
    const req = createMockRequest({ path: '/', acceptsResult: 'html' });
    const res = createMockResponse(true);
    const next = vi.fn();
    const err = new Error('Stream interrupted');

    ssrErrorHandler(err, req, res as unknown as express.Response, next);

    expect(next).toHaveBeenCalledWith(err);
  });

  it('sets proxy-aware HSTS, Cache-Control: no-store, and stricter inline CSP when x-forwarded-proto is https', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const req = createMockRequest({
      path: '/lancamentos',
      acceptsResult: 'html',
      secure: false,
      headers: { 'x-forwarded-proto': 'https' },
    });
    const res = createMockResponse();
    const next = vi.fn();

    ssrErrorHandler(
      new Error('Simulated proxied SSR failure'),
      req,
      res as unknown as express.Response,
      next,
    );

    expect(res.statusCode).toBe(500);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(res.headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    expect(res.headers['content-security-policy']).not.toBe(CONTENT_SECURITY_POLICY);

    errorSpy.mockRestore();
  });

  it('omits HSTS on plain HTTP requests without x-forwarded-proto', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const req = createMockRequest({ path: '/', acceptsResult: 'html', secure: false });
    const res = createMockResponse();
    const next = vi.fn();

    ssrErrorHandler(new Error('Plain HTTP failure'), req, res as unknown as express.Response, next);

    expect(res.headers['strict-transport-security']).toBeUndefined();
    expect(res.headers['cache-control']).toBe('no-store');

    errorSpy.mockRestore();
  });
});

describe('Security headers across Express middleware and Angular SSR', () => {
  afterEach(() => {
    mockAngularHandle.mockReset();
    mockAngularHandle.mockImplementation(() => Promise.resolve(null));
    mockWriteResponseToNodeResponse.mockClear();
  });

  it('sets proxy-aware HSTS and security headers in Express middleware when x-forwarded-proto is https', async () => {
    const httpsRes = await sendTestRequest('/robots.txt', { 'x-forwarded-proto': 'https' });

    expect(httpsRes.statusCode).toBe(200);
    expect(httpsRes.headers['x-content-type-options']).toBe('nosniff');
    expect(httpsRes.headers['x-frame-options']).toBe('DENY');
    expect(httpsRes.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(httpsRes.headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(httpsRes.headers['content-security-policy']).toBe(CONTENT_SECURITY_POLICY);
    expect(httpsRes.headers['strict-transport-security']).toBe(
      'max-age=31536000; includeSubDomains',
    );

    const httpRes = await sendTestRequest('/robots.txt');
    expect(httpRes.statusCode).toBe(200);
    expect(httpRes.headers['strict-transport-security']).toBeUndefined();
  });

  it('sets proxy-aware HSTS on Angular SSR responses without overwriting existing response headers', async () => {
    mockAngularHandle.mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SSR</body></html>', {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Frame-Options': 'SAMEORIGIN',
        },
      }),
    );

    const res = await sendTestRequest('/', { 'x-forwarded-proto': 'https' });

    expect(res.statusCode).toBe(200);
    expect(mockWriteResponseToNodeResponse).toHaveBeenCalledTimes(1);
    const ssrResponse = mockWriteResponseToNodeResponse.mock.calls[0][0];
    expect(ssrResponse.headers.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(ssrResponse.headers.get('x-content-type-options')).toBe('nosniff');
    expect(ssrResponse.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(ssrResponse.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(ssrResponse.headers.get('permissions-policy')).toBe(
      'camera=(), microphone=(), geolocation=()',
    );
    expect(ssrResponse.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);

    mockAngularHandle.mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SSR HTTP</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );

    const httpRes = await sendTestRequest('/');
    expect(httpRes.statusCode).toBe(200);
    expect(mockWriteResponseToNodeResponse).toHaveBeenCalledTimes(2);
    const httpSsrResponse = mockWriteResponseToNodeResponse.mock.calls[1][0];
    expect(httpSsrResponse.headers.get('strict-transport-security')).toBeNull();
    expect(httpSsrResponse.headers.get('x-frame-options')).toBe('DENY');
  });
});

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

describe('Unified Content-Security-Policy (CONTENT_SECURITY_POLICY)', () => {
  it('enforces strict allowlist directives without unsafe-eval or wildcard https: in script-src', () => {
    const directives = parseCspDirectives(CONTENT_SECURITY_POLICY);

    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'self'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);

    const scriptSrc = directives.get('script-src') ?? [];
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain('https:');
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toContain('https://www.googletagmanager.com');
    expect(scriptSrc).toContain('https://connect.facebook.net');

    expect(directives.get('style-src')).toEqual([
      "'self'",
      "'unsafe-inline'",
      'https://fonts.googleapis.com',
    ]);
    expect(directives.get('font-src')).toEqual(["'self'", 'https://fonts.gstatic.com', 'data:']);
    expect(directives.get('img-src')).toEqual([
      "'self'",
      'data:',
      'https://firebasestorage.googleapis.com',
      'https://www.google-analytics.com',
      'https://www.facebook.com',
    ]);
    expect(directives.get('connect-src')).toEqual([
      "'self'",
      'https://firestore.googleapis.com',
      'https://firebasestorage.googleapis.com',
      'https://*.google-analytics.com',
      'https://*.analytics.google.com',
      'https://www.googletagmanager.com',
      'https://www.facebook.com',
    ]);
  });

  it('matches the Content-Security-Policy header configured in firebase.json verbatim', () => {
    const candidates = [
      resolve(process.cwd(), 'firebase.json'),
      resolve(process.cwd(), '../../firebase.json'),
    ];
    const firebaseJsonPath = candidates.find((candidate) => existsSync(candidate));
    expect(firebaseJsonPath).toBeDefined();

    const firebaseConfig = JSON.parse(readFileSync(firebaseJsonPath!, 'utf8')) as {
      hosting: {
        headers: {
          source: string;
          headers: { key: string; value: string }[];
        }[];
      }[];
    };

    const cspHeader = firebaseConfig.hosting[0].headers
      .flatMap((rule) => rule.headers)
      .find((header) => header.key === 'Content-Security-Policy');

    expect(cspHeader?.value).toBe(CONTENT_SECURITY_POLICY);
  });
});

describe('SSR allowedHosts and trustProxyHeaders configuration', () => {
  it('configures AngularNodeAppEngine with explicit proxy header allowlist and without multi-tenant wildcards', () => {
    expect(capturedEngineOptions).toHaveLength(1);
    const options = capturedEngineOptions[0];

    expect(options.trustProxyHeaders).toEqual(['x-forwarded-host', 'x-forwarded-proto']);
    expect(TRUSTED_PROXY_HEADERS).toEqual(['x-forwarded-host', 'x-forwarded-proto']);

    const allowedHosts = options.allowedHosts ?? [];
    expect(allowedHosts).toContain('meuterraco.com.br');
    expect(allowedHosts).toContain('www.meuterraco.com.br');
    expect(allowedHosts).toContain('*.meuterraco.com.br');
    expect(allowedHosts).toContain('terraco-a5ff7.web.app');
    expect(allowedHosts).toContain('terraco-a5ff7.firebaseapp.com');

    expect(allowedHosts).not.toContain('*.web.app');
    expect(allowedHosts).not.toContain('*.firebaseapp.com');
    expect(allowedHosts).not.toContain('*.hosted.app');
    expect(allowedHosts).not.toContain('*.run.app');
    expect(allowedHosts).not.toContain('*');
  });

  it('includes local hosts only outside production runtimes', () => {
    const devHosts = resolveAllowedHosts({});
    expect(devHosts).toContain('localhost');
    expect(devHosts).toContain('127.0.0.1');

    const prodNodeEnvHosts = resolveAllowedHosts({ NODE_ENV: 'production' });
    expect(prodNodeEnvHosts).not.toContain('localhost');
    expect(prodNodeEnvHosts).not.toContain('127.0.0.1');

    const cloudRunHosts = resolveAllowedHosts({ K_SERVICE: 'terraco' });
    expect(cloudRunHosts).not.toContain('localhost');
    expect(cloudRunHosts).not.toContain('127.0.0.1');
  });

  it('parses deployment-specific ALLOWED_HOSTS entries, trims whitespace, deduplicates, and ignores wildcards', () => {
    const hosts = resolveAllowedHosts({
      NODE_ENV: 'production',
      ALLOWED_HOSTS:
        ' terraco--terraco-a5ff7.us-central1.hosted.app , , *, *:*, terraco-preview.run.app, meuterraco.com.br ',
    });

    expect(hosts).toContain('terraco--terraco-a5ff7.us-central1.hosted.app');
    expect(hosts).toContain('terraco-preview.run.app');
    expect(hosts).not.toContain('*');
    expect(hosts).not.toContain('*:*');
    expect(hosts.filter((host) => host === 'meuterraco.com.br')).toHaveLength(1);
  });
});
