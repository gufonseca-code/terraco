import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  validateHeadersContent,
  validateRedirectsContent,
  verifyWorkersAssets,
} from './verify-workers-assets.mjs';

describe('validateHeadersContent', () => {
  it('accepts valid _headers rules including comments and detach directives', () => {
    const content = [
      '# Global security headers',
      '/*',
      '  X-Frame-Options: DENY',
      '  Cache-Control: public, max-age=0',
      '',
      '/*.js',
      '  ! Cache-Control',
      '  Cache-Control: public, max-age=31536000, immutable',
    ].join('\n');

    const result = validateHeadersContent(content);
    assert.equal(result.invalid.length, 0);
    assert.equal(result.rules.length, 2);
    assert.deepEqual(result.rules[1].unsetHeaders, ['Cache-Control']);
  });

  it('rejects malformed header lines, invalid paths, and multiple wildcards', () => {
    const malformed = [
      'http://insecure.example.com/*',
      '  X-Test: 1',
      '/*/*',
      '  X-Test: 2',
      '/valid',
      '  X-Ok: 1',
      '  BadHeaderWithoutColon',
      '  Bad Name: value',
      '  Empty-Value:',
    ].join('\n');

    const result = validateHeadersContent(malformed);
    assert.equal(result.invalid.length, 5);
  });

  it('rejects a path block with no headers specified', () => {
    const result = validateHeadersContent('/empty-rule\n/next\n  X-Ok: 1\n');
    assert.equal(result.invalid.length, 1);
    assert.match(result.invalid[0].message, /No headers specified/);
  });
});

describe('validateRedirectsContent', () => {
  it('accepts valid relative redirects and external targets', () => {
    const content = ['/old-path /new-path 301', '/docs/* https://docs.example.com/:splat 302'].join(
      '\n',
    );

    const result = validateRedirectsContent(content, { htmlHandling: 'drop-trailing-slash' });
    assert.equal(result.invalid.length, 0);
    assert.equal(result.rules.length, 2);
  });

  it('rejects absolute source URLs (Cloudflare code 100324 regression)', () => {
    const content = 'https://old.example.com/* https://new.example.com/:splat 301\n';
    const result = validateRedirectsContent(content);
    assert.equal(result.invalid.length, 1);
    assert.match(result.invalid[0].message, /Only relative URLs are allowed/);
  });

  it('rejects invalid status codes, external 200 proxies, and duplicate source paths', () => {
    const content = [
      '/a /b 418',
      '/proxy https://external.example.com/path 200',
      '/dup /one 301',
      '/dup /two 301',
    ].join('\n');

    const result = validateRedirectsContent(content);
    assert.equal(result.invalid.length, 3);
  });
});

describe('verifyWorkersAssets', () => {
  it('validates a temporary wrangler.jsonc and assets directory end-to-end', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-workers-verify-'));
    try {
      const distDir = path.join(tempDir, 'dist');
      await mkdir(distDir, { recursive: true });
      await writeFile(path.join(distDir, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n');
      const configPath = path.join(tempDir, 'wrangler.jsonc');
      await writeFile(
        configPath,
        '{\n  "name": "test-worker",\n  "assets": {\n    "directory": "./dist",\n  },\n}\n',
      );

      const summary = await verifyWorkersAssets(configPath);
      assert.equal(summary.headerRuleCount, 1);
      assert.equal(summary.redirectRuleCount, 0);

      await writeFile(path.join(distDir, '_headers'), '/broken\n  MissingColonHeader\n');
      await assert.rejects(
        () => verifyWorkersAssets(configPath),
        /Cloudflare Workers static asset validation failed/,
      );
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
