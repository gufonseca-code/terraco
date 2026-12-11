import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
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

import { RELEASE_HEADER_NAME, RELEASE_ID, app, resolveReleaseId } from './server';

describe('Express server release metadata header', () => {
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

  it('emits the X-App-Release header on HTTP responses', async () => {
    const [rootRes, robotsRes] = await Promise.all([
      fetch(`${baseUrl}/`),
      fetch(`${baseUrl}/robots.txt`),
    ]);

    expect(rootRes.status).toBe(200);
    expect(robotsRes.status).toBe(200);
    expect(rootRes.headers.get(RELEASE_HEADER_NAME.toLowerCase())).toBe(RELEASE_ID);
    expect(robotsRes.headers.get(RELEASE_HEADER_NAME.toLowerCase())).toBe(RELEASE_ID);
  });

  it('resolves a non-sensitive release identifier from env vars or bundle mtime and rejects unsafe values', () => {
    expect(
      resolveReleaseId(
        { APP_RELEASE_ID: 'abc1234', COMMIT_SHA: 'def5678' },
        '/nonexistent/server.mjs',
      ),
    ).toBe('abc1234');
    expect(
      resolveReleaseId(
        { APP_RELEASE_ID: 'auto', COMMIT_SHA: '1234567890abcdef' },
        '/nonexistent/server.mjs',
      ),
    ).toBe('1234567890abcdef');
    expect(
      resolveReleaseId(
        { APP_RELEASE_ID: 'auto', GITHUB_SHA: 'deadbeef01234567' },
        '/nonexistent/server.mjs',
      ),
    ).toBe('deadbeef01234567');
    expect(
      resolveReleaseId(
        { APP_RELEASE_ID: 'auto', K_REVISION: 'terraco-build-2026-12-10-001' },
        '/nonexistent/server.mjs',
      ),
    ).toBe('terraco-build-2026-12-10-001');
    expect(
      resolveReleaseId(
        { APP_RELEASE_ID: 'invalid value with spaces & secrets=1' },
        resolve(import.meta.dirname, 'server.ts'),
      ),
    ).toMatch(/^build-\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(
      resolveReleaseId({ APP_RELEASE_ID: 'a'.repeat(65) }, '/nonexistent/path/server.mjs'),
    ).toBe('unknown');
    expect(resolveReleaseId({}, '/nonexistent/path/server.mjs')).toBe('unknown');
  });
});
