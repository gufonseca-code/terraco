import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  collectDistScriptHashes,
  extractExecutableInlineScriptHashes,
  injectScriptHashesIntoHeaders,
  isExecutableScriptType,
} from '../apps/web-seo/scripts/generate-static-seo.mjs';

function sha256Token(body) {
  return `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
}

describe('generate-static-seo CSP SHA-256 script hashing', () => {
  it('classifies executable script types vs non-executable data blocks', () => {
    assert.equal(isExecutableScriptType(''), true);
    assert.equal(isExecutableScriptType(undefined), true);
    assert.equal(isExecutableScriptType('text/javascript'), true);
    assert.equal(isExecutableScriptType('text/javascript; charset=utf-8'), true);
    assert.equal(isExecutableScriptType('application/javascript'), true);
    assert.equal(isExecutableScriptType('module'), true);

    assert.equal(isExecutableScriptType('application/json'), false);
    assert.equal(isExecutableScriptType('application/ld+json'), false);
    assert.equal(isExecutableScriptType('importmap'), false);
    assert.equal(isExecutableScriptType('text/plain'), false);
  });

  it('extracts SHA-256 hashes only for executable inline scripts without src', () => {
    const inlineOne = 'window.__jsaction_bootstrap(document.body,"ng",["click"],[]);';
    const inlineTwo = 'document.querySelectorAll("link").forEach(()=>{});';
    const inlineModule = 'console.info("module");';

    const html = `<!doctype html>
<html>
  <head>
    <script type="application/ld+json">{"@context":"https://schema.org"}</script>
    <script src="/main-123.js" type="module"></script>
    <script type="text/javascript" id="ng-event-dispatch-contract">${inlineOne}</script>
    <script data-src="/not-a-src.js">${inlineTwo}</script>
    <script type="module">${inlineModule}</script>
    <script id="ng-state" type="application/json">{"foo":"bar"}</script>
    <script></script>
  </head>
</html>`;

    const hashes = extractExecutableInlineScriptHashes(html);
    assert.deepEqual(
      hashes,
      [sha256Token(inlineOne), sha256Token(inlineTwo), sha256Token(inlineModule)].sort(),
    );
  });

  it('collects deduplicated hashes recursively across nested HTML files and 404.html', async () => {
    const fixtureDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-csp-hashes-'));
    try {
      const sharedScript = 'window.__shared=1;';
      const homeScript = 'window.__home=2;';
      const notFoundScript = 'window.__notFound=3;';

      await writeFile(
        path.join(fixtureDir, 'index.html'),
        `<script>${sharedScript}</script><script>${homeScript}</script>`,
        'utf8',
      );
      await writeFile(
        path.join(fixtureDir, '404.html'),
        `<script>${sharedScript}</script><script>${notFoundScript}</script>`,
        'utf8',
      );
      await mkdir(path.join(fixtureDir, 'lancamentos'), { recursive: true });
      await writeFile(
        path.join(fixtureDir, 'lancamentos', 'index.html'),
        `<script>${sharedScript}</script><script type="application/json">{"ignored":true}</script>`,
        'utf8',
      );

      const hashes = await collectDistScriptHashes(fixtureDir);
      assert.deepEqual(
        hashes,
        [sha256Token(sharedScript), sha256Token(homeScript), sha256Token(notFoundScript)].sort(),
      );
    } finally {
      await rm(fixtureDir, { recursive: true, force: true });
    }
  });

  it('injects SHA-256 hashes into script-src, strips unsafe-inline, and preserves other headers', () => {
    const template = `/*
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; object-src 'none'
  Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=60

/*.js
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`;
    const hashes = ["'sha256-aaa='", "'sha256-bbb='"];
    const updated = injectScriptHashesIntoHeaders(template, hashes);

    assert.ok(
      updated.includes(
        "  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-aaa=' 'sha256-bbb=' https://www.googletagmanager.com https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; object-src 'none'",
      ),
    );
    assert.ok(
      updated.includes('Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=60'),
    );
    assert.ok(updated.includes('Cache-Control: public, max-age=31536000, immutable'));

    // Idempotent when re-run on already-hashed headers
    const updatedAgain = injectScriptHashesIntoHeaders(updated, hashes);
    assert.equal(updatedAgain, updated);
  });

  it('throws when generated Content-Security-Policy header exceeds maxLineLength', () => {
    const template = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' https://www.googletagmanager.com
`;
    const manyHashes = Array.from({ length: 40 }, (_, i) => `'sha256-${'A'.repeat(40)}${i}='`);
    assert.throws(
      () => injectScriptHashesIntoHeaders(template, manyHashes, { maxLineLength: 1800 }),
      /exceeding the safe Cloudflare limit of 1800 characters/,
    );
  });
});
