#!/usr/bin/env node
/**
 * Smoke-tests the compiled Angular SSR server (`apps/web-seo/dist/web-seo/server/server.mjs`)
 * under production App Hosting environment settings (`NODE_ENV=production` and `ALLOWED_HOSTS`
 * parsed from `apps/web-seo/apphosting.yaml`).
 *
 * Verifies:
 *  1. Production proxy headers with the Cloud Run service hostname (`Host: terraco-781209113133.us-east4.run.app`,
 *     `X-Forwarded-Host: meuterraco.com.br`) return HTTP 200 HTML.
 *  2. Production proxy headers with the App Hosting hostname (`Host: terraco--terraco-a5ff7.us-east4.hosted.app`,
 *     `X-Forwarded-Host: meuterraco.com.br`) return HTTP 200 HTML.
 *  3. Unknown routes under production proxy headers return HTTP 404 HTML (not HTTP 400 plain text).
 *  4. Untrusted `Host` headers (e.g. `evil.run.app`) are rejected with HTTP 400.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { ROOT_DIR } from './lib/script-utils.mjs';

const APPHOSTING_YAML_PATH = path.join(ROOT_DIR, 'apps/web-seo/apphosting.yaml');
const SERVER_ENTRY_PATH = path.join(ROOT_DIR, 'apps/web-seo/dist/web-seo/server/server.mjs');
const CLOUD_RUN_HOST = 'terraco-781209113133.us-east4.run.app';
const APP_HOSTING_HOST = 'terraco--terraco-a5ff7.us-east4.hosted.app';
const CANONICAL_HOST = 'meuterraco.com.br';
const WWW_HOST = 'www.meuterraco.com.br';
const EXPECTED_REDIRECT_CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';
const EXPECTED_HSTS = 'max-age=31536000; includeSubDomains';
const UNTRUSTED_HOST = 'evil.run.app';
const STARTUP_TIMEOUT_MS = 15_000;

function extractAppHostingEnvValue(yamlContent, variableName) {
  const lines = yamlContent.split(/\r?\n/);
  const variablePattern = new RegExp(`^\\s*-\\s*variable:\\s*${variableName}\\s*(?:#.*)?$`);

  for (let i = 0; i < lines.length; i++) {
    if (!variablePattern.test(lines[i])) {
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (/^\s*-\s*variable:/.test(line) || /^\S/.test(line)) {
        break;
      }
      const match = /^\s*value:\s*(.+?)\s*$/.exec(line);
      if (match && match[1]) {
        const raw = match[1].trim();
        if (
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"))
        ) {
          return raw.slice(1, -1);
        }
        return raw.replace(/\s+#.*$/, '').trim();
      }
    }
  }

  return undefined;
}

function getAvailablePort() {
  return new Promise((resolvePort, rejectPort) => {
    const server = net.createServer();
    server.unref();
    server.on('error', rejectPort);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => rejectPort(new Error('Failed to allocate an ephemeral TCP port')));
        return;
      }
      const { port } = address;
      server.close((err) => (err ? rejectPort(err) : resolvePort(port)));
    });
  });
}

function sendHttpRequest(port, requestPath, headers) {
  return new Promise((resolveResponse, rejectResponse) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: requestPath,
        method: 'GET',
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolveResponse({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', rejectResponse);
    req.setTimeout(10_000, () => {
      req.destroy(new Error(`Request timed out for ${requestPath}`));
    });
    req.end();
  });
}

async function waitForServerReady(port, child, stderrChunks) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `SSR server exited prematurely with code ${child.exitCode}:\n${stderrChunks.join('')}`,
      );
    }
    try {
      const res = await sendHttpRequest(port, '/robots.txt', { Host: CANONICAL_HOST });
      if (res.status === 200) {
        return;
      }
    } catch {
      // Server not accepting connections yet.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(
    `Timed out waiting for SSR server on port ${port} after ${STARTUP_TIMEOUT_MS}ms:\n${stderrChunks.join('')}`,
  );
}

function assertHtmlResponse(label, res, expectedStatus) {
  const contentType = String(res.headers['content-type'] ?? '');
  if (res.status !== expectedStatus) {
    throw new Error(
      `${label}: expected HTTP ${expectedStatus}, got HTTP ${res.status} (content-type: ${contentType})\nBody preview: ${res.body.slice(0, 300)}`,
    );
  }
  if (!contentType.toLowerCase().includes('text/html')) {
    throw new Error(`${label}: expected text/html content-type, got "${contentType}"`);
  }
  if (!/<!doctype html>/i.test(res.body) && !/<html\b/i.test(res.body)) {
    throw new Error(
      `${label}: expected rendered HTML document, got body preview: ${res.body.slice(0, 300)}`,
    );
  }
}

function assertWwwRedirectResponse(label, res, expectedLocation) {
  if (res.status !== 301) {
    throw new Error(
      `${label}: expected HTTP 301, got HTTP ${res.status}\nBody preview: ${res.body.slice(0, 300)}`,
    );
  }
  if (res.headers['location'] !== expectedLocation) {
    throw new Error(
      `${label}: expected Location "${expectedLocation}", got "${String(res.headers['location'] ?? '')}"`,
    );
  }
  if (res.headers['cache-control'] !== EXPECTED_REDIRECT_CACHE_CONTROL) {
    throw new Error(
      `${label}: expected Cache-Control "${EXPECTED_REDIRECT_CACHE_CONTROL}", got "${String(res.headers['cache-control'] ?? '')}"`,
    );
  }
  if (res.headers['strict-transport-security'] !== EXPECTED_HSTS) {
    throw new Error(
      `${label}: expected Strict-Transport-Security "${EXPECTED_HSTS}", got "${String(res.headers['strict-transport-security'] ?? '')}"`,
    );
  }
  if (res.headers['x-content-type-options'] !== 'nosniff') {
    throw new Error(
      `${label}: expected X-Content-Type-Options "nosniff", got "${String(res.headers['x-content-type-options'] ?? '')}"`,
    );
  }
  if (res.headers['x-frame-options'] !== 'DENY') {
    throw new Error(
      `${label}: expected X-Frame-Options "DENY", got "${String(res.headers['x-frame-options'] ?? '')}"`,
    );
  }
  if (res.headers['x-robots-tag'] !== 'noindex, nofollow') {
    throw new Error(
      `${label}: expected X-Robots-Tag "noindex, nofollow", got "${String(res.headers['x-robots-tag'] ?? '')}"`,
    );
  }
}

async function main() {
  if (!existsSync(SERVER_ENTRY_PATH)) {
    throw new Error(
      `Compiled SSR server not found at ${SERVER_ENTRY_PATH}. Run "npm run build" first.`,
    );
  }

  const apphostingYaml = await readFile(APPHOSTING_YAML_PATH, 'utf8');
  const allowedHosts = extractAppHostingEnvValue(apphostingYaml, 'ALLOWED_HOSTS');
  if (!allowedHosts) {
    throw new Error(`Could not parse ALLOWED_HOSTS from ${APPHOSTING_YAML_PATH}`);
  }

  const port = await getAvailablePort();
  const stderrChunks = [];
  const child = spawn(process.execPath, [SERVER_ENTRY_PATH, '--port', String(port)], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ALLOWED_HOSTS: allowedHosts,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stderr.on('data', (chunk) => stderrChunks.push(chunk.toString('utf8')));

  try {
    await waitForServerReady(port, child, stderrChunks);

    const cloudRunRes = await sendHttpRequest(port, '/', {
      Host: CLOUD_RUN_HOST,
      'X-Forwarded-Host': CANONICAL_HOST,
      'X-Forwarded-Proto': 'https',
    });
    assertHtmlResponse(
      `GET / (Host: ${CLOUD_RUN_HOST}, X-Forwarded-Host: ${CANONICAL_HOST})`,
      cloudRunRes,
      200,
    );

    const appHostingRes = await sendHttpRequest(port, '/', {
      Host: APP_HOSTING_HOST,
      'X-Forwarded-Host': CANONICAL_HOST,
      'X-Forwarded-Proto': 'https',
    });
    assertHtmlResponse(
      `GET / (Host: ${APP_HOSTING_HOST}, X-Forwarded-Host: ${CANONICAL_HOST})`,
      appHostingRes,
      200,
    );

    const notFoundRes = await sendHttpRequest(port, '/rota-inexistente-smoke-test', {
      Host: CLOUD_RUN_HOST,
      'X-Forwarded-Host': CANONICAL_HOST,
      'X-Forwarded-Proto': 'https',
    });
    assertHtmlResponse(
      `GET /rota-inexistente-smoke-test (Host: ${CLOUD_RUN_HOST}, X-Forwarded-Host: ${CANONICAL_HOST})`,
      notFoundRes,
      404,
    );

    for (const [requestPath, expectedLocation] of [
      ['/', `https://${CANONICAL_HOST}/`],
      ['/bairros', `https://${CANONICAL_HOST}/bairros`],
      ['/bairros/', `https://${CANONICAL_HOST}/bairros`],
      ['/bairros/?utm_source=google', `https://${CANONICAL_HOST}/bairros?utm_source=google`],
    ]) {
      const wwwRes = await sendHttpRequest(port, requestPath, {
        Host: CLOUD_RUN_HOST,
        'X-Forwarded-Host': WWW_HOST,
        'X-Forwarded-Proto': 'https',
      });
      assertWwwRedirectResponse(
        `GET ${requestPath} (Host: ${CLOUD_RUN_HOST}, X-Forwarded-Host: ${WWW_HOST})`,
        wwwRes,
        expectedLocation,
      );
    }

    const untrustedRes = await sendHttpRequest(port, '/', {
      Host: UNTRUSTED_HOST,
    });
    if (untrustedRes.status !== 400) {
      throw new Error(
        `GET / (Host: ${UNTRUSTED_HOST}): expected HTTP 400, got HTTP ${untrustedRes.status}\nBody preview: ${untrustedRes.body.slice(0, 300)}`,
      );
    }

    console.log(
      `SSR smoke test PASSED: ${CLOUD_RUN_HOST} (200/404 HTML), ${APP_HOSTING_HOST} (200 HTML), ${WWW_HOST} (single-hop 301 + Cache-Control + HSTS), and ${UNTRUSTED_HOST} (400 rejected) verified with ALLOWED_HOSTS="${allowedHosts}".`,
    );
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise((resolveExit) => {
        const timer = setTimeout(() => {
          if (child.exitCode === null) {
            child.kill('SIGKILL');
          }
          resolveExit();
        }, 3_000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolveExit();
        });
      });
    }
  }
}

main().catch((err) => {
  console.error('SSR smoke test FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
