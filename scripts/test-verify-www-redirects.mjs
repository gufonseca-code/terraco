import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const execFileAsync = promisify(execFile);
const SCRIPT_PATH = path.join(ROOT_DIR, 'infra/verify-www-redirects.sh');
const EXPECTED_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

const EXPRESS_SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
};

function startMockServer(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Failed to bind mock HTTP server')));
        return;
      }
      resolve({
        server,
        origin: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

async function runVerificationScript(args) {
  try {
    const { stdout, stderr } = await execFileAsync(SCRIPT_PATH, args, {
      cwd: ROOT_DIR,
      env: { ...process.env, CDN_RETRY_DELAY_SECONDS: '0' },
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    return {
      code: typeof error.code === 'number' ? error.code : 1,
      stdout: error.stdout ?? '',
      stderr: error.stderr ?? '',
    };
  }
}

describe('infra/verify-www-redirects.sh', () => {
  it('is executable and passes bash syntax check', async () => {
    accessSync(SCRIPT_PATH, constants.X_OK);
    const { stderr } = await execFileAsync('bash', ['-n', SCRIPT_PATH], { cwd: ROOT_DIR });
    assert.equal(stderr, '');
  });

  it('documents the App Hosting custom domain serving configuration via --help', async () => {
    const result = await runVerificationScript(['--help']);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /--www-origin/);
    assert.match(result.stdout, /--apex-origin/);
    assert.match(result.stdout, /--skip-cdn-hit/);
  });

  describe('against local mock HTTP servers', () => {
    let mode = 'express-301';
    let wwwRootRequests = 0;
    let wwwMock;
    let apexMock;

    const wwwHandler = (req, res) => {
      const rawUrl = req.url ?? '/';
      const queryIndex = rawUrl.indexOf('?');
      const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
      const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex);

      if (rawPath === '/' && query === '') {
        wwwRootRequests += 1;
      }

      if (mode === 'envoy-edge-302') {
        res.writeHead(302, {
          Location: `${apexMock.origin}${rawPath}${query}`,
          'Cache-Control': 'max-age=60',
          Server: 'envoy',
          'cdn-cache-status': 'miss',
        });
        res.end();
        return;
      }

      if (mode === 'two-hop-trailing-slash') {
        res.writeHead(301, {
          ...EXPRESS_SECURITY_HEADERS,
          Location: `${apexMock.origin}${rawPath}${query}`,
          'Cache-Control': EXPECTED_CACHE_CONTROL,
          'cdn-cache-status': wwwRootRequests >= 2 ? 'hit' : 'miss',
        });
        res.end();
        return;
      }

      const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
      const headers = {
        ...EXPRESS_SECURITY_HEADERS,
        Location: `${apexMock.origin}${normalizedPath}${query}`,
        'Cache-Control': mode === 'short-cache-ttl' ? 'max-age=60' : EXPECTED_CACHE_CONTROL,
        'cdn-cache-status':
          mode === 'cdn-always-miss' ? 'miss' : wwwRootRequests >= 2 ? 'hit' : 'miss',
      };

      if (mode === 'missing-hsts') {
        delete headers['Strict-Transport-Security'];
      }

      res.writeHead(301, headers);
      res.end();
    };

    const apexHandler = (req, res) => {
      const rawUrl = req.url ?? '/';
      const queryIndex = rawUrl.indexOf('?');
      const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
      const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex);

      if (rawPath.length > 1 && rawPath.endsWith('/')) {
        const normalizedPath = rawPath.replace(/\/+$/, '');
        res.writeHead(301, {
          ...EXPRESS_SECURITY_HEADERS,
          Location: `${normalizedPath}${query}`,
          'Cache-Control': EXPECTED_CACHE_CONTROL,
        });
        res.end();
        return;
      }

      res.writeHead(200, {
        ...EXPRESS_SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
      });
      res.end();
    };

    before(async () => {
      wwwMock = await startMockServer(wwwHandler);
      apexMock = await startMockServer(apexHandler);
    });

    after(async () => {
      await Promise.all([closeServer(wwwMock.server), closeServer(apexMock.server)]);
    });

    it('passes when www returns single-hop 301 with 24h CDN cache, HSTS, security headers, and repeat CDN hit', async () => {
      mode = 'express-301';
      wwwRootRequests = 0;

      const result = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--cdn-retries',
        '2',
      ]);

      assert.equal(result.code, 0, `stderr:\n${result.stderr}\nstdout:\n${result.stdout}`);
      assert.match(result.stdout, /PASS \[www-root\]: HTTP 301/);
      assert.match(result.stdout, /PASS \[www-bairros-trailing-slash\]: HTTP 301/);
      assert.match(result.stdout, /PASS \[www-bairros-trailing-slash-query\]: HTTP 301/);
      assert.match(result.stdout, /PASS \[apex-bairros-trailing-slash\]: HTTP 301/);
      assert.match(
        result.stdout,
        /PASS \[www-root-cdn-cache-hit\]: HTTP 301 with cdn-cache-status: hit/,
      );
    });

    it('fails on Envoy edge 302 with 60s cache TTL and missing Express security headers', async () => {
      mode = 'envoy-edge-302';
      wwwRootRequests = 0;

      const result = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--cdn-retries',
        '1',
      ]);

      assert.notEqual(result.code, 0);
      assert.match(result.stderr, /expected HTTP 301, got HTTP 302/);
      assert.match(result.stderr, /expected Cache-Control/);
      assert.match(result.stderr, /expected Strict-Transport-Security/);
    });

    it('fails when www trailing-slash URL redirects to a trailing-slash apex URL (two-hop chain)', async () => {
      mode = 'two-hop-trailing-slash';
      wwwRootRequests = 0;

      const result = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--skip-cdn-hit',
      ]);

      assert.notEqual(result.code, 0);
      assert.match(
        result.stderr,
        /FAIL \[www-bairros-trailing-slash\]: expected single-hop Location/,
      );
      assert.match(
        result.stderr,
        /FAIL \[www-bairros-trailing-slash-query\]: expected single-hop Location/,
      );
    });

    it('fails when HSTS or 24h Cache-Control is missing', async () => {
      mode = 'missing-hsts';
      wwwRootRequests = 0;

      const missingHsts = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--skip-cdn-hit',
      ]);
      assert.notEqual(missingHsts.code, 0);
      assert.match(missingHsts.stderr, /expected Strict-Transport-Security/);

      mode = 'short-cache-ttl';
      const shortCache = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--skip-cdn-hit',
      ]);
      assert.notEqual(shortCache.code, 0);
      assert.match(shortCache.stderr, /expected Cache-Control/);
    });

    it('fails when cdn-cache-status never becomes hit, but passes with --skip-cdn-hit', async () => {
      mode = 'cdn-always-miss';
      wwwRootRequests = 0;

      const failedCdn = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--cdn-retries',
        '2',
      ]);
      assert.notEqual(failedCdn.code, 0);
      assert.match(failedCdn.stderr, /FAIL \[www-root-cdn-cache-hit\]/);

      const skippedCdn = await runVerificationScript([
        '--www-origin',
        wwwMock.origin,
        '--apex-origin',
        apexMock.origin,
        '--skip-cdn-hit',
      ]);
      assert.equal(skippedCdn.code, 0);
      assert.match(skippedCdn.stdout, /SKIP \[www-root-cdn-cache-hit\]/);
    });
  });
});
