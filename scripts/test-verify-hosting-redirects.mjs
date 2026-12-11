import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { ROOT_DIR } from './lib/node-utils.mjs';
import {
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_ORIGINS,
  DEFAULT_PATHS,
  EXPECTED_ROBOTS_TAG,
  evaluateProbeResponse,
  parseCliArgs,
  verifyHostingRedirects,
} from './verify-hosting-redirects.mjs';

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

describe('verify-hosting-redirects', () => {
  it('uses the expected default origins, paths, and canonical target', () => {
    const args = parseCliArgs([], {});
    assert.deepEqual(args.origins, DEFAULT_ORIGINS);
    assert.deepEqual(args.paths, DEFAULT_PATHS);
    assert.equal(args.canonicalOrigin, DEFAULT_CANONICAL_ORIGIN);
    assert.deepEqual(args.origins, [
      'https://terraco-a5ff7.web.app',
      'https://terraco-a5ff7.firebaseapp.com',
    ]);
    assert.deepEqual(args.paths, [
      '/',
      '/lancamentos',
      '/privacidade',
      '/llms.txt',
      '/robots.txt',
      '/sitemap.xml',
    ]);
  });

  it('detects HTTP 200, wrong Location, and missing or invalid X-Robots-Tag', () => {
    const stale200 = evaluateProbeResponse({
      url: 'https://terraco-a5ff7.web.app/',
      expectedLocation: 'https://meuterraco.com.br/',
      status: 200,
      location: null,
      robotsTag: null,
    });
    assert.equal(stale200.ok, false);
    assert.equal(stale200.errors.length, 3);

    const wrongLocation = evaluateProbeResponse({
      url: 'https://terraco-a5ff7.web.app/lancamentos',
      expectedLocation: 'https://meuterraco.com.br/lancamentos',
      status: 301,
      location: 'https://meuterraco.com.br/',
      robotsTag: EXPECTED_ROBOTS_TAG,
    });
    assert.equal(wrongLocation.ok, false);
    assert.match(wrongLocation.errors[0], /Location mismatch/);

    const wrongRobots = evaluateProbeResponse({
      url: 'https://terraco-a5ff7.web.app/llms.txt',
      expectedLocation: 'https://meuterraco.com.br/llms.txt',
      status: 301,
      location: 'https://meuterraco.com.br/llms.txt',
      robotsTag: 'index, follow',
    });
    assert.equal(wrongRobots.ok, false);
    assert.match(wrongRobots.errors[0], /X-Robots-Tag mismatch/);
  });

  describe('against live local HTTP servers', () => {
    let mode = 'redirect';
    let attemptCounter = 0;
    let mockA;
    let mockB;

    const handler = (req, res) => {
      const requestPath = req.url ?? '/';
      if (mode === 'redirect') {
        res.writeHead(301, {
          Location: `${DEFAULT_CANONICAL_ORIGIN}${requestPath}`,
          'X-Robots-Tag': EXPECTED_ROBOTS_TAG,
        });
        res.end();
        return;
      }

      if (mode === 'stale-200') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body>stale build</body></html>');
        return;
      }

      if (mode === 'missing-robots') {
        res.writeHead(301, {
          Location: `${DEFAULT_CANONICAL_ORIGIN}${requestPath}`,
        });
        res.end();
        return;
      }

      if (mode === 'flaky-once') {
        attemptCounter += 1;
        if (attemptCounter <= DEFAULT_PATHS.length) {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          res.end('propagating');
          return;
        }
        res.writeHead(301, {
          Location: `${DEFAULT_CANONICAL_ORIGIN}${requestPath}`,
          'X-Robots-Tag': EXPECTED_ROBOTS_TAG,
        });
        res.end();
      }
    };

    before(async () => {
      mockA = await startMockServer(handler);
      mockB = await startMockServer(handler);
    });

    after(async () => {
      await Promise.all([closeServer(mockA.server), closeServer(mockB.server)]);
    });

    it('passes when all mirror origins return 301 with exact Location and X-Robots-Tag', async () => {
      mode = 'redirect';
      const result = await verifyHostingRedirects({
        origins: [mockA.origin, mockB.origin],
        paths: DEFAULT_PATHS,
      });

      assert.equal(result.ok, true);
      assert.equal(result.attempts, 1);
      assert.equal(result.results.length, DEFAULT_PATHS.length * 2);
      assert.ok(result.results.every((entry) => entry.ok));
    });

    it('fails when mirror serves HTTP 200 without redirect or X-Robots-Tag', async () => {
      mode = 'stale-200';
      const result = await verifyHostingRedirects({
        origins: [mockA.origin],
        paths: DEFAULT_PATHS,
      });

      assert.equal(result.ok, false);
      assert.ok(result.results.every((entry) => !entry.ok && entry.status === 200));
    });

    it('fails when mirror returns 301 without X-Robots-Tag', async () => {
      mode = 'missing-robots';
      const result = await verifyHostingRedirects({
        origins: [mockA.origin],
        paths: DEFAULT_PATHS,
      });

      assert.equal(result.ok, false);
      assert.ok(
        result.results.every(
          (entry) => !entry.ok && entry.errors.some((err) => err.includes('missing X-Robots-Tag')),
        ),
      );
    });

    it('retries and passes once CDN propagation completes', async () => {
      mode = 'flaky-once';
      attemptCounter = 0;
      const result = await verifyHostingRedirects({
        origins: [mockA.origin],
        paths: DEFAULT_PATHS,
        retries: 2,
        retryDelayMs: 0,
      });

      assert.equal(result.ok, true);
      assert.equal(result.attempts, 2);
    });
  });

  it('decouples firebase.json hosting[0].public from static HTML and SEO files while redirecting non-reserved paths', () => {
    const firebaseConfig = JSON.parse(readFileSync(path.join(ROOT_DIR, 'firebase.json'), 'utf8'));
    assert.equal(firebaseConfig.apphosting?.backendId, 'terraco');
    assert.equal(firebaseConfig.apphosting?.rootDir, '/apps/web-seo');

    const hosting = firebaseConfig.hosting?.[0];
    assert.ok(hosting, 'firebase.json hosting[0] must be defined');
    assert.equal(hosting.target, 'web-seo');
    assert.equal(hosting.public, 'infra/hosting-redirect');

    const publicDir = path.join(ROOT_DIR, hosting.public);
    assert.ok(existsSync(publicDir), `hosting[0].public directory must exist: ${hosting.public}`);

    const forbiddenFiles = readdirSync(publicDir, { recursive: true }).filter((entry) => {
      const normalized = String(entry).toLowerCase();
      return (
        normalized.endsWith('.html') ||
        path.basename(normalized) === 'robots.txt' ||
        path.basename(normalized) === 'sitemap.xml'
      );
    });
    assert.deepEqual(
      forbiddenFiles,
      [],
      `hosting[0].public (${hosting.public}) must not contain .html, robots.txt, or sitemap.xml files`,
    );

    const hasNoIndexHeader = hosting.headers?.some(
      (rule) =>
        rule.source === '**' &&
        rule.headers?.some(
          (header) =>
            header.key === 'X-Robots-Tag' && header.value.toLowerCase() === EXPECTED_ROBOTS_TAG,
        ),
    );
    assert.ok(hasNoIndexHeader, 'hosting[0] must emit X-Robots-Tag: noindex, nofollow on **');

    const regexRedirect = hosting.redirects?.find((rule) => typeof rule.regex === 'string');
    assert.ok(regexRedirect, 'hosting[0] must define a regex 301 redirect rule');
    assert.equal(regexRedirect.type, 301);
    assert.equal(regexRedirect.destination, `${DEFAULT_CANONICAL_ORIGIN}/:1`);

    const redirectPattern = new RegExp(regexRedirect.regex);
    for (const probedPath of DEFAULT_PATHS) {
      if (probedPath !== '/') {
        assert.equal(
          redirectPattern.test(probedPath),
          true,
          `redirect regex must match ${probedPath}`,
        );
      }
    }
    assert.equal(
      redirectPattern.test('/__/auth/handler'),
      false,
      'redirect regex must exclude Firebase /__/ reserved auth paths',
    );
  });

  it('consolidates hosting:web-seo deployment into deploy-hosting-redirects.yml with OIDC WIF and drift issue tracking', () => {
    const firebaseDeployWorkflow = readFileSync(
      path.join(ROOT_DIR, '.github/workflows/firebase-deploy.yml'),
      'utf8',
    );
    const deployHostingRedirectsWorkflow = readFileSync(
      path.join(ROOT_DIR, '.github/workflows/deploy-hosting-redirects.yml'),
      'utf8',
    );
    const checkHostingRedirectsWorkflow = readFileSync(
      path.join(ROOT_DIR, '.github/workflows/check-hosting-redirects.yml'),
      'utf8',
    );

    assert.equal(
      firebaseDeployWorkflow.includes('hosting:web-seo'),
      false,
      'firebase-deploy.yml must not deploy hosting:web-seo',
    );
    assert.equal(
      firebaseDeployWorkflow.includes('apps/web-seo'),
      false,
      'firebase-deploy.yml must not build apps/web-seo',
    );
    assert.equal(
      firebaseDeployWorkflow.includes('roles/firebasehosting.admin'),
      false,
      'firebase-deploy.yml must not require roles/firebasehosting.admin',
    );

    assert.ok(
      deployHostingRedirectsWorkflow.includes('GCP_WORKLOAD_IDENTITY_PROVIDER') &&
        deployHostingRedirectsWorkflow.includes('GCP_HOSTING_DEPLOY_SERVICE_ACCOUNT'),
      'deploy-hosting-redirects.yml must authenticate via OIDC WIF variables',
    );
    assert.ok(
      deployHostingRedirectsWorkflow.includes('deploy --only hosting:web-seo'),
      'deploy-hosting-redirects.yml must be the single workflow deploying hosting:web-seo',
    );
    assert.ok(
      deployHostingRedirectsWorkflow.includes('scripts/verify-hosting-redirects.mjs'),
      'deploy-hosting-redirects.yml must verify live redirects immediately after deploy',
    );

    assert.ok(
      checkHostingRedirectsWorkflow.includes('issues: write'),
      'check-hosting-redirects.yml must grant issues: write for drift tracking',
    );
    assert.ok(
      checkHostingRedirectsWorkflow.includes('scripts/report-hosting-redirect-drift.mjs'),
      'check-hosting-redirects.yml must report drift failures via tracking issues',
    );
  });
});
