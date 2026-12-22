import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import worker from '../apps/web-seo/worker.mjs';

describe('Cloudflare Worker 404 X-Robots-Tag handler', () => {
  it('attaches X-Robots-Tag: noindex, nofollow to 404 responses while preserving status, body, and headers', async () => {
    const html =
      '<!doctype html><html><head><meta name="robots" content="noindex, nofollow"></head></html>';
    const env = {
      ASSETS: {
        async fetch() {
          return new Response(html, {
            status: 404,
            statusText: 'Not Found',
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'X-Frame-Options': 'DENY',
              'Cache-Control': 'public, max-age=60, s-maxage=300',
            },
          });
        },
      },
    };

    const request = new Request('https://meuterraco.com.br/rota-inexistente-404');
    const response = await worker.fetch(request, env);

    assert.equal(response.status, 404);
    assert.equal(response.statusText, 'Not Found');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=60, s-maxage=300');
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
    assert.equal(await response.text(), html);
  });

  it('replaces any existing X-Robots-Tag header on 404 responses without duplication', async () => {
    const env = {
      ASSETS: {
        async fetch() {
          return new Response('Not Found', {
            status: 404,
            headers: {
              'X-Robots-Tag': 'index, follow',
            },
          });
        },
      },
    };

    const request = new Request('https://meuterraco.com.br/lancamentos/nao-existe-404');
    const response = await worker.fetch(request, env);

    assert.equal(response.status, 404);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  });

  it('passes through non-404 responses unchanged without adding X-Robots-Tag', async () => {
    const upstream = new Response('<h1>Home</h1>', {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    });
    const env = {
      ASSETS: {
        async fetch() {
          return upstream;
        },
      },
    };

    const request = new Request('https://meuterraco.com.br/');
    const response = await worker.fetch(request, env);

    assert.equal(response, upstream);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Robots-Tag'), null);
  });

  it('handles HEAD 404 requests with null body and attaches X-Robots-Tag', async () => {
    const env = {
      ASSETS: {
        async fetch() {
          return new Response(null, {
            status: 404,
            statusText: 'Not Found',
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
            },
          });
        },
      },
    };

    const request = new Request('https://meuterraco.com.br/llms-full.txt', { method: 'HEAD' });
    const response = await worker.fetch(request, env);

    assert.equal(response.status, 404);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(await response.text(), '');
  });
});
