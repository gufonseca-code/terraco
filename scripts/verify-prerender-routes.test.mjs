import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import { validatePrerenderedHtml, verifyPrerenderRoutes } from './verify-prerender-routes.mjs';

const VALID_HTML = [
  '<!doctype html>',
  '<html lang="pt-BR">',
  '<head>',
  '  <meta charset="utf-8" />',
  '  <title>Terraço | Lançamentos Imobiliários em Belo Horizonte</title>',
  '  <meta name="robots" content="index, follow" />',
  '</head>',
  '<body>',
  '  <main><h1>Lançamentos em BH</h1></main>',
  '</body>',
  '</html>',
].join('\n');

describe('validatePrerenderedHtml', () => {
  it('accepts valid prerendered HTML including multiline titles', () => {
    const html = [
      '<!doctype html>',
      '<html><head>',
      '<title>\n  Savassi, Belo Horizonte | Terraço\n</title>',
      '<meta content="index, follow" name="robots">',
      '<meta name="description" content="Guia sem noindex no conteúdo">',
      '</head><body><main>Conteúdo válido</main></body></html>',
    ].join('\n');

    assert.deepEqual(validatePrerenderedHtml(html), []);
  });

  it('rejects missing <title> tag', () => {
    const html = '<!doctype html><html><head></head><body><main>Ok</main></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /missing <title>/i);
  });

  it('rejects empty or whitespace-only <title> tag', () => {
    const html = '<!doctype html><html><head><title>   \n\t </title></head><body></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /empty <title>/i);
  });

  it('rejects 404 <title> text (including multiline)', () => {
    const html = [
      '<!doctype html>',
      '<html><head>',
      '<title>\n  Página não encontrada | Terraço\n</title>',
      '</head><body></body></html>',
    ].join('\n');
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /404 <title>/i);
  });

  it('rejects robots noindex meta tag in standard attribute order', () => {
    const html =
      '<html><head><title>Ok</title><meta name="robots" content="noindex, nofollow"></head></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /noindex/i);
  });

  it('allows robots noindex, follow when allowNoindex is true', () => {
    const html =
      '<html><head><title>Comparar lançamentos | Terraço</title><meta name="robots" content="noindex, follow"></head></html>';
    assert.deepEqual(validatePrerenderedHtml(html, { allowNoindex: true }), []);
  });

  it('rejects robots noindex meta tag with reversed attributes, single quotes, extra whitespace, and uppercase', () => {
    const html = [
      '<html><head><title>Ok</title>',
      "<META  CONTENT = 'follow, NOINDEX'   NAME = 'ROBOTS' />",
      '</head></html>',
    ].join('\n');
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /noindex/i);
  });

  it('rejects <app-not-found-page> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-not-found-page></app-not-found-page></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-not-found-page>/i);
  });

  it('rejects <app-page-error-fallback> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-page-error-fallback class="block"></app-page-error-fallback></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-page-error-fallback>/i);
  });

  it('rejects <app-error-state> fallback markup', () => {
    const html =
      '<html><head><title>Ok</title></head><body><app-error-state></app-error-state></body></html>';
    const reasons = validatePrerenderedHtml(html);
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /<app-error-state>/i);
  });

  it('rejects role="alert" error markers (double and single quotes)', () => {
    const doubleQuoted =
      '<html><head><title>Ok</title></head><body><section role="alert">Erro</section></body></html>';
    const singleQuoted =
      "<html><head><title>Ok</title></head><body><section role='alert'>Erro</section></body></html>";

    assert.match(validatePrerenderedHtml(doubleQuoted)[0], /role="alert"/i);
    assert.match(validatePrerenderedHtml(singleQuoted)[0], /role="alert"/i);
  });
});

describe('verifyPrerenderRoutes', () => {
  it('validates prerendered HTML files and flags 404/error routes in a fixture directory', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'terraco-prerender-verify-'));
    try {
      const serverRoutesPath = path.join(tempDir, 'app.routes.server.ts');
      const distBrowserDir = path.join(tempDir, 'browser');

      await writeFile(
        serverRoutesPath,
        [
          'export const serverRoutes = [',
          "  { path: '', renderMode: RenderMode.Prerender },",
          "  { path: 'broken', renderMode: RenderMode.Prerender },",
          "  { path: '404', renderMode: RenderMode.Prerender },",
          '];',
        ].join('\n'),
      );

      await mkdir(path.join(distBrowserDir, 'broken'), { recursive: true });
      await mkdir(path.join(distBrowserDir, '.well-known'), { recursive: true });

      await writeFile(path.join(distBrowserDir, 'index.html'), VALID_HTML);
      await writeFile(
        path.join(distBrowserDir, 'broken', 'index.html'),
        [
          '<!doctype html>',
          '<html><head>',
          '<title>Página não encontrada | Terraço</title>',
          '<meta name="robots" content="noindex, nofollow">',
          '</head><body>',
          '<app-not-found-page><app-page-error-fallback></app-page-error-fallback></app-not-found-page>',
          '</body></html>',
        ].join('\n'),
      );

      await writeFile(path.join(distBrowserDir, '404.html'), '<html><body>404</body></html>');
      await writeFile(
        path.join(distBrowserDir, 'sitemap.xml'),
        [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset>',
          '  <url><loc>https://meuterraco.com.br</loc></url>',
          '  <url><loc>https://meuterraco.com.br/broken</loc></url>',
          '</urlset>',
        ].join('\n'),
      );
      await writeFile(path.join(distBrowserDir, 'robots.txt'), 'User-agent: *\nAllow: /\n');
      await writeFile(path.join(distBrowserDir, 'llms.txt'), '# Terraço\n');
      await writeFile(path.join(distBrowserDir, '.well-known', 'ard.json'), '{}\n');
      await writeFile(path.join(distBrowserDir, '_headers'), '/*\n  X-Frame-Options: DENY\n');

      const result = await verifyPrerenderRoutes({
        serverRoutesPath,
        distBrowserDir,
        resolvers: new Map(),
      });

      assert.equal(result.verified.length, 1);
      assert.equal(result.verified[0].route, '/');
      assert.equal(result.failures.length, 1);
      assert.equal(result.failures[0].route, '/broken');
      assert.match(result.failures[0].reason, /404 <title>/i);
      assert.match(result.failures[0].reason, /noindex/i);
      assert.match(result.failures[0].reason, /<app-not-found-page>/i);
      assert.match(result.failures[0].reason, /<app-page-error-fallback>/i);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
