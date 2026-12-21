import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createStaticServer, isSafeRedirectLocation, parseRequestTarget } from './serve-static.mjs';

function sendRawRequest(port, requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method: 'GET',
        path: requestPath,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('serve-static redirect sanitization helpers', () => {
  it('validates safe same-origin redirect locations', () => {
    assert.equal(isSafeRedirectLocation('/lancamentos'), true);
    assert.equal(isSafeRedirectLocation('/bairros?q=a'), true);
    assert.equal(isSafeRedirectLocation('/bairros?next=https://example.com'), true);

    assert.equal(isSafeRedirectLocation('//example.invalid?ref=1'), false);
    assert.equal(isSafeRedirectLocation('/\\example.invalid'), false);
    assert.equal(isSafeRedirectLocation('https://example.invalid'), false);
    assert.equal(isSafeRedirectLocation(''), false);
    assert.equal(isSafeRedirectLocation('/foo\r\nX-Injected: 1'), false);
  });

  it('normalizes leading slashes and rejects malformed raw request targets', () => {
    assert.deepEqual(parseRequestTarget('/'), { pathname: '/', search: '' });
    assert.deepEqual(parseRequestTarget('//'), { pathname: '/', search: '' });
    assert.deepEqual(parseRequestTarget('///'), { pathname: '/', search: '' });
    assert.deepEqual(parseRequestTarget('//?foo=bar'), { pathname: '/', search: '?foo=bar' });
    assert.deepEqual(parseRequestTarget('/a/..//example.invalid/?ref=1'), {
      pathname: '/example.invalid/',
      search: '?ref=1',
    });

    assert.equal(parseRequestTarget('//example.invalid/'), null);
    assert.equal(parseRequestTarget('///example.invalid/'), null);
    assert.equal(parseRequestTarget('/\\example.invalid/'), null);
    assert.equal(parseRequestTarget('http://example.invalid/'), null);
  });
});

describe('serve-static HTTP trailing-slash redirects', () => {
  let fixtureDir;
  let server;
  let port;

  before(async () => {
    fixtureDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-serve-static-'));
    await writeFile(path.join(fixtureDir, 'index.html'), '<h1>Home</h1>', 'utf8');
    await writeFile(path.join(fixtureDir, '404.html'), '<h1>Not Found</h1>', 'utf8');
    await mkdir(path.join(fixtureDir, 'lancamentos'), { recursive: true });
    await writeFile(
      path.join(fixtureDir, 'lancamentos', 'index.html'),
      '<h1>Lancamentos</h1>',
      'utf8',
    );
    await mkdir(path.join(fixtureDir, 'bairros'), { recursive: true });
    await writeFile(path.join(fixtureDir, 'bairros', 'index.html'), '<h1>Bairros</h1>', 'utf8');

    server = await createStaticServer({ distDir: fixtureDir });
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    port = server.address().port;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (fixtureDir) {
      await rm(fixtureDir, { recursive: true, force: true });
    }
  });

  it('redirects legitimate trailing-slash routes and preserves query strings', async () => {
    const res1 = await sendRawRequest(port, '/lancamentos/');
    assert.equal(res1.statusCode, 301);
    assert.equal(res1.headers.location, '/lancamentos');

    const res2 = await sendRawRequest(port, '/bairros/?q=a');
    assert.equal(res2.statusCode, 301);
    assert.equal(res2.headers.location, '/bairros?q=a');

    const res3 = await sendRawRequest(port, '/bairros/?next=https://example.com');
    assert.equal(res3.statusCode, 301);
    assert.equal(res3.headers.location, '/bairros?next=https://example.com');
  });

  it('never emits protocol-relative or external Location headers for malicious paths', async () => {
    const maliciousPaths = [
      '/a/..//example.invalid/?ref=1',
      '/.//example.invalid/',
      '//example.invalid/',
      '///example.invalid/',
      '/\\example.invalid/',
    ];

    for (const maliciousPath of maliciousPaths) {
      const res = await sendRawRequest(port, maliciousPath);
      const location = res.headers.location || '';

      if (res.statusCode >= 300 && res.statusCode < 400) {
        assert.equal(
          location.startsWith('//'),
          false,
          `Path ${maliciousPath} emitted protocol-relative redirect: ${location}`,
        );
        assert.equal(
          location.startsWith('/\\'),
          false,
          `Path ${maliciousPath} emitted backslash redirect: ${location}`,
        );
        assert.equal(
          new URL(location, 'http://localhost').origin,
          'http://localhost',
          `Path ${maliciousPath} redirected off-origin: ${location}`,
        );
      }
    }

    const directProtocolRelative = await sendRawRequest(port, '//example.invalid/');
    assert.equal(directProtocolRelative.statusCode, 400);
    assert.equal(directProtocolRelative.headers.location, undefined);
  });

  it('collapses slash-only paths to / and serves index.html without redirecting', async () => {
    for (const slashOnlyPath of ['//', '///', '/a/..//']) {
      const res = await sendRawRequest(port, slashOnlyPath);
      assert.equal(res.statusCode, 200, `Expected 200 for ${slashOnlyPath}`);
      assert.equal(res.headers.location, undefined);
      assert.equal(res.body, '<h1>Home</h1>');
    }
  });

  it('serves clean URLs and falls back to 404.html for unknown routes', async () => {
    const okRes = await sendRawRequest(port, '/lancamentos');
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body, '<h1>Lancamentos</h1>');

    const notFoundRes = await sendRawRequest(port, '/nao-existe');
    assert.equal(notFoundRes.statusCode, 404);
    assert.equal(notFoundRes.body, '<h1>Not Found</h1>');
  });
});
