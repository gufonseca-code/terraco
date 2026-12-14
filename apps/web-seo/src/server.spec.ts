import type express from 'express';
import { vi } from 'vitest';

const { capturedEngineOptions } = vi.hoisted(() => ({
  capturedEngineOptions: [] as {
    allowedHosts?: readonly string[];
    trustProxyHeaders?: boolean | readonly string[];
  }[],
}));

vi.mock('@angular/ssr/node', () => ({
  AngularNodeAppEngine: class {
    constructor(options?: {
      allowedHosts?: readonly string[];
      trustProxyHeaders?: boolean | readonly string[];
    }) {
      capturedEngineOptions.push(options ?? {});
    }
    handle() {
      return Promise.resolve(null);
    }
  },
  createNodeRequestHandler: (app: unknown) => app,
  isMainModule: () => false,
  writeResponseToNodeResponse: vi.fn(),
}));

vi.mock('firebase-admin/app', () => ({
  applicationDefault: vi.fn(),
  getApps: () => [],
  initializeApp: vi.fn(),
}));

vi.mock('firebase-admin/firestore', () => ({
  getFirestore: vi.fn(),
}));

import { resolveAllowedHosts, ssrErrorHandler, TRUSTED_PROXY_HEADERS } from './server';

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
}): express.Request {
  return {
    method: 'GET',
    path: options.path,
    originalUrl: options.path,
    secure: options.secure ?? false,
    headers: {},
    accepts: vi.fn().mockReturnValue(options.acceptsResult),
  } as unknown as express.Request;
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
