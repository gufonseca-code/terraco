import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  buildArdJson,
  buildLlmsTxt,
  buildRobotsTxt,
  collectDistScriptHashes,
  extractExecutableInlineScriptHashes,
  generateStaticSeoFiles,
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

describe('generate-static-seo static artifact builders', () => {
  const sampleLaunches = [
    {
      slug: 'prime-view',
      nome: 'Prime View',
      bairro: 'Estoril',
      subtitulo: '1 e 2 quartos no Estoril',
      published: true,
    },
    {
      slug: 'rascunho-oculto',
      nome: 'Rascunho',
      bairro: 'Savassi',
      subtitulo: 'Não publicado',
      published: false,
    },
  ];

  const sampleBairros = [
    {
      slug: 'estoril',
      nome: 'Estoril',
      resumo: 'Bairro residencial na Região Oeste de BH.',
      published: true,
    },
    {
      slug: 'oculto',
      nome: 'Oculto',
      resumo: 'Não publicado.',
      published: false,
    },
  ];

  it('buildRobotsTxt emits Allow: / and canonical Sitemap URL without trailing slash duplication', () => {
    assert.equal(
      buildRobotsTxt('https://meuterraco.com.br///'),
      'User-Agent: *\nAllow: /\n\nSitemap: https://meuterraco.com.br/sitemap.xml\n',
    );
    assert.equal(
      buildRobotsTxt(),
      'User-Agent: *\nAllow: /\n\nSitemap: https://meuterraco.com.br/sitemap.xml\n',
    );
  });

  it('buildLlmsTxt lists only published launches and neighborhoods with canonical URLs', () => {
    const llms = buildLlmsTxt('https://meuterraco.com.br/', sampleLaunches, sampleBairros);

    assert.match(llms, /^# Terraço/m);
    assert.ok(
      llms.includes(
        '- [Prime View — Estoril](https://meuterraco.com.br/lancamentos/prime-view): 1 e 2 quartos no Estoril',
      ),
    );
    assert.ok(
      llms.includes(
        '- [Estoril](https://meuterraco.com.br/bairros/estoril): Bairro residencial na Região Oeste de BH.',
      ),
    );
    assert.ok(!llms.includes('rascunho-oculto'));
    assert.ok(!llms.includes('/bairros/oculto'));
    assert.ok(llms.includes('https://meuterraco.com.br/.well-known/ard.json'));
    assert.ok(llms.includes('https://meuterraco.com.br/sitemap.xml'));
  });

  it('buildArdJson outputs valid ARD 1.0 JSON with only published launches and neighborhoods', () => {
    const raw = buildArdJson('https://meuterraco.com.br/', sampleLaunches, sampleBairros);
    assert.ok(raw.endsWith('\n'));

    const parsed = JSON.parse(raw);
    assert.equal(parsed.specVersion, '1.0');
    assert.equal(parsed.entries.length, 3);

    const llmsEntry = parsed.entries.find(
      (e) => e.identifier === 'urn:air:meuterraco.com.br:web:llms-txt',
    );
    assert.equal(llmsEntry?.url, 'https://meuterraco.com.br/llms.txt');

    const launchesEntry = parsed.entries.find(
      (e) => e.identifier === 'urn:air:meuterraco.com.br:web:launches-catalog',
    );
    assert.deepEqual(launchesEntry?.data?.launches, [
      {
        slug: 'prime-view',
        name: 'Prime View',
        neighborhood: 'Estoril',
        url: 'https://meuterraco.com.br/lancamentos/prime-view',
      },
    ]);

    const neighborhoodsEntry = parsed.entries.find(
      (e) => e.identifier === 'urn:air:meuterraco.com.br:web:neighborhood-guides',
    );
    assert.deepEqual(neighborhoodsEntry?.data?.neighborhoods, [
      {
        slug: 'estoril',
        name: 'Estoril',
        url: 'https://meuterraco.com.br/bairros/estoril',
      },
    ]);
  });

  it('generateStaticSeoFiles writes sitemap, robots, llms, ard.json, promotes 404.html, and updates _headers', async () => {
    const fixtureDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-static-seo-'));
    try {
      const inlineScript = 'window.__terracoBoot=true;';
      const headersTemplatePath = path.join(fixtureDir, '_headers.template');

      await writeFile(
        path.join(fixtureDir, 'index.html'),
        `<!doctype html><html><head><script>${inlineScript}</script></head><body>Home</body></html>`,
        'utf8',
      );
      await mkdir(path.join(fixtureDir, '404'), { recursive: true });
      await writeFile(
        path.join(fixtureDir, '404', 'index.html'),
        '<!doctype html><html><head><title>Página não encontrada | Terraço</title><meta name="robots" content="noindex, nofollow" /></head><body>404</body></html>',
        'utf8',
      );
      await writeFile(
        headersTemplatePath,
        "/*\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'\n",
        'utf8',
      );

      const { scriptHashes } = await generateStaticSeoFiles({
        distBrowserDir: fixtureDir,
        siteUrl: 'https://meuterraco.com.br',
        sourceHeadersPath: headersTemplatePath,
      });

      assert.deepEqual(scriptHashes, [sha256Token(inlineScript)]);

      const [sitemapXml, robotsTxt, llmsTxt, ardRaw, html404, updatedHeaders] = await Promise.all([
        readFile(path.join(fixtureDir, 'sitemap.xml'), 'utf8'),
        readFile(path.join(fixtureDir, 'robots.txt'), 'utf8'),
        readFile(path.join(fixtureDir, 'llms.txt'), 'utf8'),
        readFile(path.join(fixtureDir, '.well-known', 'ard.json'), 'utf8'),
        readFile(path.join(fixtureDir, '404.html'), 'utf8'),
        readFile(path.join(fixtureDir, '_headers'), 'utf8'),
      ]);

      assert.ok(sitemapXml.includes('<loc>https://meuterraco.com.br/lancamentos/prime-view</loc>'));
      assert.ok(robotsTxt.includes('Sitemap: https://meuterraco.com.br/sitemap.xml'));
      assert.ok(llmsTxt.includes('https://meuterraco.com.br/bairros/estoril'));
      assert.equal(JSON.parse(ardRaw).specVersion, '1.0');
      assert.ok(html404.includes('noindex, nofollow'));
      assert.equal(existsSync(path.join(fixtureDir, '404')), false);
      assert.ok(updatedHeaders.includes(sha256Token(inlineScript)));
      assert.ok(!updatedHeaders.includes("'unsafe-inline'"));
    } finally {
      await rm(fixtureDir, { recursive: true, force: true });
    }
  });

  it('generateStaticSeoFiles throws a clear error when distBrowserDir does not exist', async () => {
    const missingDir = path.join(os.tmpdir(), `terraco-missing-${Date.now()}`);
    await assert.rejects(
      () => generateStaticSeoFiles({ distBrowserDir: missingDir }),
      /Browser build directory not found/,
    );
  });
});
