import express from 'express';
import net, { type AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_REDIRECT_CACHE_CONTROL,
  createCanonicalRedirectMiddleware,
  createLegacyComparisonRedirectMiddleware,
  extractEffectiveHostname,
  isNonCanonicalHost,
  resolveCanonicalRedirect,
  resolveLegacyComparisonRedirect,
} from './server-redirects';

describe('server-redirects', () => {
  describe('extractEffectiveHostname', () => {
    it('prefers validated x-forwarded-host over host, strips ports, and accepts identical repeated entries', () => {
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'WWW.MEUTERRACO.COM.BR:443',
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('www.meuterraco.com.br');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'meuterraco.com.br, MEUTERRACO.COM.BR:443',
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('meuterraco.com.br');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': ['meuterraco.com.br', 'MEUTERRACO.COM.BR:443'],
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('meuterraco.com.br');
    });

    it('returns empty string for comma-separated or array x-forwarded-host headers with conflicting, untrusted, or empty entries', () => {
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'meuterraco.com.br, untrusted.example',
          host: 'meuterraco.com.br',
        }),
      ).toBe('');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'preview.example, meuterraco.com.br',
          host: 'meuterraco.com.br',
        }),
      ).toBe('');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'meuterraco.com.br, www.meuterraco.com.br',
          host: 'meuterraco.com.br',
        }),
      ).toBe('');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'meuterraco.com.br,   ',
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': ['meuterraco.com.br', 'untrusted.example'],
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('');
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': ['preview.example', 'MEUTERRACO.COM.BR:443'],
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('');
    });

    it('falls back to host when x-forwarded-host is absent or blank', () => {
      expect(extractEffectiveHostname({ host: 'localhost:4000' })).toBe('localhost');
      expect(
        extractEffectiveHostname({ 'x-forwarded-host': '   ', host: 'www.meuterraco.com.br' }),
      ).toBe('www.meuterraco.com.br');
    });

    it('handles IPv6 hosts with ports', () => {
      expect(extractEffectiveHostname({ host: '[::1]:4000' })).toBe('[::1]');
    });
  });

  describe('isNonCanonicalHost', () => {
    it('returns false for the canonical host, loopback hosts, and blank hosts', () => {
      expect(isNonCanonicalHost('meuterraco.com.br', 'meuterraco.com.br')).toBe(false);
      expect(isNonCanonicalHost('MEUTERRACO.COM.BR', 'meuterraco.com.br')).toBe(false);
      expect(isNonCanonicalHost('localhost', 'meuterraco.com.br')).toBe(false);
      expect(isNonCanonicalHost('127.0.0.1', 'meuterraco.com.br')).toBe(false);
      expect(isNonCanonicalHost('[::1]', 'meuterraco.com.br')).toBe(false);
      expect(isNonCanonicalHost('', 'meuterraco.com.br')).toBe(false);
    });

    it('returns true for mirror, www, and preview hostnames', () => {
      expect(isNonCanonicalHost('www.meuterraco.com.br', 'meuterraco.com.br')).toBe(true);
      expect(isNonCanonicalHost('terraco-a5ff7.web.app', 'meuterraco.com.br')).toBe(true);
      expect(isNonCanonicalHost('terraco-a5ff7.firebaseapp.com', 'meuterraco.com.br')).toBe(true);
      expect(
        isNonCanonicalHost('terraco--terraco-a5ff7.us-east4.hosted.app', 'meuterraco.com.br'),
      ).toBe(true);
    });
  });

  describe('resolveCanonicalRedirect', () => {
    it('redirects www.meuterraco.com.br root to https://meuterraco.com.br/', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'www.meuterraco.com.br' },
          originalUrl: '/',
        }),
      ).toBe('https://meuterraco.com.br/');
    });

    it('redirects www.meuterraco.com.br via x-forwarded-host and preserves path and query', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: {
            'x-forwarded-host': 'www.meuterraco.com.br',
            host: 'terraco--terraco-a5ff7.us-east4.hosted.app',
          },
          originalUrl: '/lancamentos?bairro=estoril&ordem=preco',
        }),
      ).toBe('https://meuterraco.com.br/lancamentos?bairro=estoril&ordem=preco');
    });

    it('strips trailing slashes from non-root paths while preserving query strings', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/bairros/',
        }),
      ).toBe('/bairros');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/bairros/estoril/?utm_source=google&utm_medium=cpc',
        }),
      ).toBe('/bairros/estoril?utm_source=google&utm_medium=cpc');
    });

    it('collapses multiple trailing slashes and all-slash paths safely', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/lancamentos///?ref=nav',
        }),
      ).toBe('/lancamentos?ref=nav');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '///',
        }),
      ).toBe('/');
    });

    it('combines www host redirect and trailing-slash removal into a single hop', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
          originalUrl: '/bairros/estoril///?utm_campaign=launch',
        }),
      ).toBe('https://meuterraco.com.br/bairros/estoril?utm_campaign=launch');
    });

    it('does not redirect root / or already-canonical paths on apex or localhost', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/?utm_source=direct',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'localhost:4000' },
          originalUrl: '/',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: '127.0.0.1:4000' },
          originalUrl: '/bairros',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/images/lancamentos/prime-view/cover.webp',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/.well-known/ard.json',
        }),
      ).toBeNull();
    });

    it('redirects Firebase Hosting mirror hostnames to canonical origin in a single hop', () => {
      for (const mirrorHost of ['terraco-a5ff7.web.app', 'terraco-a5ff7.firebaseapp.com']) {
        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { 'x-forwarded-host': mirrorHost },
            originalUrl: '/',
          }),
        ).toBe('https://meuterraco.com.br/');

        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { 'x-forwarded-host': mirrorHost },
            originalUrl: '/lancamentos',
          }),
        ).toBe('https://meuterraco.com.br/lancamentos');

        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { 'x-forwarded-host': mirrorHost },
            originalUrl: '/bairros/estoril///?utm_source=mirror',
          }),
        ).toBe('https://meuterraco.com.br/bairros/estoril?utm_source=mirror');

        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { host: mirrorHost },
            originalUrl: '/rota-inexistente-404',
          }),
        ).toBe('https://meuterraco.com.br/rota-inexistente-404');
      }
    });

    it('does not trigger host redirects on App Hosting preview hostname', () => {
      const previewHost = 'terraco--terraco-a5ff7.us-east4.hosted.app';
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': previewHost },
          originalUrl: '/',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': previewHost },
          originalUrl: '/lancamentos',
        }),
      ).toBeNull();
    });

    it('strips trailing slashes relatively on localhost without forcing production host', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'localhost:4000' },
          originalUrl: '/bairros/?debug=1',
        }),
      ).toBe('/bairros?debug=1');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: '127.0.0.1:4000' },
          originalUrl: '/lancamentos/',
        }),
      ).toBe('/lancamentos');
    });

    it('prevents protocol-relative open redirects when collapsing slashes', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '//evil.com/',
        }),
      ).toBe('/evil.com');
    });

    it('rejects backslash, absolute-form, and control-character request targets', () => {
      for (const target of [
        '/\\example.invalid/',
        '///\\example.invalid/',
        'https://example.invalid/',
        'http://example.invalid/bairros/',
        '/bairros/\r\n',
        '/bairros/\u0000/',
        '/bairros/?next=ok\r\nX-Injected: 1',
      ]) {
        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { host: 'meuterraco.com.br' },
            originalUrl: target,
          }),
        ).toBeNull();
      }
    });

    it('rejects malformed request targets even when host is www.meuterraco.com.br', () => {
      for (const target of [
        '/\\example.invalid/',
        '/\\example.invalid',
        '///\\example.invalid/',
        'https://example.invalid/',
      ]) {
        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { host: 'www.meuterraco.com.br' },
            originalUrl: target,
          }),
        ).toBeNull();
      }
    });

    it('preserves query strings containing // or https:// on valid redirects', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/bairros/?next=https://example.invalid//foo',
        }),
      ).toBe('/bairros?next=https://example.invalid//foo');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'www.meuterraco.com.br' },
          originalUrl: '/bairros/?next=https://example.invalid//foo',
        }),
      ).toBe('https://meuterraco.com.br/bairros?next=https://example.invalid//foo');
    });

    it('redirects HEAD requests and skips non-idempotent methods like POST', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'HEAD',
          headers: { host: 'www.meuterraco.com.br' },
          originalUrl: '/bairros/',
        }),
      ).toBe('https://meuterraco.com.br/bairros');

      expect(
        resolveCanonicalRedirect({
          method: 'HEAD',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Lancamentos/Prime-View',
        }),
      ).toBe('/lancamentos/prime-view');

      expect(
        resolveCanonicalRedirect({
          method: 'POST',
          headers: { host: 'www.meuterraco.com.br' },
          originalUrl: '/bairros/',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'POST',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Lancamentos/Prime-View',
        }),
      ).toBeNull();
    });

    it('redirects mixed-case detail and static routes to lowercase while preserving query string casing', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Lancamentos/Prime-View',
        }),
      ).toBe('/lancamentos/prime-view');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Bairros/Estoril',
        }),
      ).toBe('/bairros/estoril');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Privacidade',
        }),
      ).toBe('/privacidade');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Termos',
        }),
      ).toBe('/termos');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Lancamentos?Bairro=Estoril&UTM_Source=GoogleAds',
        }),
      ).toBe('/lancamentos?Bairro=Estoril&UTM_Source=GoogleAds');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'localhost:4000' },
          originalUrl: '/Lancamentos/Prime-View?Debug=True',
        }),
      ).toBe('/lancamentos/prime-view?Debug=True');
    });

    it('combines host, trailing-slash, and lowercase normalization into a single hop', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
          originalUrl: '/Lancamentos/Prime-View///?UTM_Campaign=LaunchBH&Ref=IG',
        }),
      ).toBe('https://meuterraco.com.br/lancamentos/prime-view?UTM_Campaign=LaunchBH&Ref=IG');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': 'terraco-a5ff7.web.app' },
          originalUrl: '/Bairros/Estoril/?Utm_Source=Mirror',
        }),
      ).toBe('https://meuterraco.com.br/bairros/estoril?Utm_Source=Mirror');
    });

    it('preserves uppercase hex digits inside percent-encoded sequences', () => {
      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/bairros/s%C3%A3o-pedro',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/bairros/pra%C3%A7a-da-liberdade',
        }),
      ).toBeNull();

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/Bairros/Pra%C3%A7a-Da-Liberdade',
        }),
      ).toBe('/bairros/pra%C3%A7a-da-liberdade');
    });

    it('skips lowercasing for static assets, /images/, and /.well-known/ paths', () => {
      for (const assetPath of [
        '/BingSiteAuth.xml',
        '/main-ZWGR6KHE.js',
        '/styles-ABCD1234.css',
        '/images/Lancamentos/Prime-View/Cover.WEBP',
        '/images/Lancamentos/Prime-View',
        '/.well-known/ARD.json',
        '/.well-known/AcmeChallenge',
      ]) {
        expect(
          resolveCanonicalRedirect({
            method: 'GET',
            headers: { host: 'meuterraco.com.br' },
            originalUrl: assetPath,
          }),
        ).toBeNull();
      }

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
          originalUrl: '/BingSiteAuth.xml',
        }),
      ).toBe('https://meuterraco.com.br/BingSiteAuth.xml');

      expect(
        resolveCanonicalRedirect({
          method: 'GET',
          headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
          originalUrl: '/main-ZWGR6KHE.js',
        }),
      ).toBe('https://meuterraco.com.br/main-ZWGR6KHE.js');
    });
  });

  describe('Express middleware HTTP integration', () => {
    let baseUrl = '';
    let serverPort = 0;
    let closeServer: () => Promise<void>;

    function sendRawRequest(
      requestTarget: string,
      host: string,
    ): Promise<{ status: number; headers: Record<string, string> }> {
      return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: '127.0.0.1', port: serverPort }, () => {
          socket.write(
            `GET ${requestTarget} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`,
          );
        });

        let rawResponse = '';
        socket.setEncoding('utf8');
        socket.on('data', (chunk) => {
          rawResponse += chunk;
        });
        socket.on('error', reject);
        socket.on('end', () => {
          const headerBlock = rawResponse.split('\r\n\r\n')[0] ?? '';
          const [statusLine = '', ...headerLines] = headerBlock.split('\r\n');
          const status = Number(statusLine.split(' ')[1] ?? 0);
          const headers: Record<string, string> = {};
          for (const line of headerLines) {
            const colonIndex = line.indexOf(':');
            if (colonIndex !== -1) {
              headers[line.slice(0, colonIndex).trim().toLowerCase()] = line
                .slice(colonIndex + 1)
                .trim();
            }
          }
          resolve({ status, headers });
        });
      });
    }

    beforeAll(async () => {
      const app = express();
      app.use(createCanonicalRedirectMiddleware());
      app.use((req, res) => {
        res.status(200).send(`OK:${req.originalUrl}`);
      });

      await new Promise<void>((resolve) => {
        const server = app.listen(0, '127.0.0.1', () => {
          const { port } = server.address() as AddressInfo;
          serverPort = port;
          baseUrl = `http://127.0.0.1:${port}`;
          closeServer = () =>
            new Promise<void>((done, reject) => {
              server.close((err) => (err ? reject(err) : done()));
            });
          resolve();
        });
      });
    });

    afterAll(async () => {
      await closeServer();
    });

    it('returns 200 for root / and canonical paths on localhost', async () => {
      const rootRes = await fetch(`${baseUrl}/`, { redirect: 'manual' });
      expect(rootRes.status).toBe(200);
      expect(await rootRes.text()).toBe('OK:/');

      const canonicalRes = await fetch(`${baseUrl}/bairros?ordem=nome`, { redirect: 'manual' });
      expect(canonicalRes.status).toBe(200);
      expect(await canonicalRes.text()).toBe('OK:/bairros?ordem=nome');
    });

    it('returns 301 with Cache-Control for www.meuterraco.com.br -> apex', async () => {
      const rootRes = await fetch(`${baseUrl}/`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
      });

      expect(rootRes.status).toBe(301);
      expect(rootRes.headers.get('location')).toBe('https://meuterraco.com.br/');
      expect(rootRes.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
      expect(rootRes.headers.get('vary')).toContain('Host');
      expect(rootRes.headers.get('vary')).toContain('X-Forwarded-Host');

      const pathRes = await fetch(`${baseUrl}/lancamentos`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
      });

      expect(pathRes.status).toBe(301);
      expect(pathRes.headers.get('location')).toBe('https://meuterraco.com.br/lancamentos');
      expect(pathRes.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
      expect(pathRes.headers.get('vary')).toContain('Host');
      expect(pathRes.headers.get('vary')).toContain('X-Forwarded-Host');
    });

    it('returns 301 with Cache-Control for all trailing-slash routes with query strings preserved', async () => {
      for (const [input, expected] of [
        ['/lancamentos/', '/lancamentos'],
        ['/bairros/', '/bairros'],
        ['/bairros/estoril/', '/bairros/estoril'],
        ['/lancamentos/prime-view/', '/lancamentos/prime-view'],
        ['/privacidade/', '/privacidade'],
        ['/termos/', '/termos'],
        ['/lancamentos/?utm_source=google', '/lancamentos?utm_source=google'],
        ['/bairros/estoril/?utm_source=test&page=2', '/bairros/estoril?utm_source=test&page=2'],
      ] as const) {
        const res = await fetch(`${baseUrl}${input}`, { redirect: 'manual' });
        expect(res.status).toBe(301);
        expect(res.headers.get('location')).toBe(expected);
        expect(res.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
      }
    });

    it('returns a single-hop 301 with Cache-Control for www.meuterraco.com.br + trailing slash + query string', async () => {
      const res = await fetch(`${baseUrl}/lancamentos/?utm_source=ads`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
      });

      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(
        'https://meuterraco.com.br/lancamentos?utm_source=ads',
      );
      expect(res.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
    });

    it('returns a single-hop 301 with Cache-Control for Firebase Hosting mirror hosts', async () => {
      for (const mirrorHost of ['terraco-a5ff7.web.app', 'terraco-a5ff7.firebaseapp.com']) {
        const res = await fetch(`${baseUrl}/lancamentos/?utm_medium=referral`, {
          redirect: 'manual',
          headers: { 'x-forwarded-host': mirrorHost },
        });

        expect(res.status).toBe(301);
        expect(res.headers.get('location')).toBe(
          'https://meuterraco.com.br/lancamentos?utm_medium=referral',
        );
        expect(res.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
      }
    });

    it('returns 301 with Cache-Control for mixed-case routes and single-hop combined redirects', async () => {
      for (const [input, expected] of [
        ['/Lancamentos/Prime-View', '/lancamentos/prime-view'],
        ['/Bairros/Estoril/', '/bairros/estoril'],
        ['/Privacidade', '/privacidade'],
        [
          '/Lancamentos?Bairro=Estoril&Utm_Source=Google',
          '/lancamentos?Bairro=Estoril&Utm_Source=Google',
        ],
        ['/Bairros/Pra%C3%A7a-Da-Liberdade', '/bairros/pra%C3%A7a-da-liberdade'],
      ] as const) {
        const res = await fetch(`${baseUrl}${input}`, { redirect: 'manual' });
        expect(res.status).toBe(301);
        expect(res.headers.get('location')).toBe(expected);
        expect(res.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
      }

      const combinedRes = await fetch(
        `${baseUrl}/Lancamentos/Prime-View/?Utm_Source=Ads&Ref=MixedCase`,
        {
          redirect: 'manual',
          headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
        },
      );
      expect(combinedRes.status).toBe(301);
      expect(combinedRes.headers.get('location')).toBe(
        'https://meuterraco.com.br/lancamentos/prime-view?Utm_Source=Ads&Ref=MixedCase',
      );
      expect(combinedRes.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
    });

    it('passes through static assets and lowercase percent-encoded paths unchanged', async () => {
      for (const path of [
        '/BingSiteAuth.xml',
        '/main-ZWGR6KHE.js',
        '/images/Lancamentos/Prime-View/Cover.WEBP',
        '/.well-known/ARD.json',
        '/bairros/pra%C3%A7a-da-liberdade',
      ]) {
        const res = await fetch(`${baseUrl}${path}`, { redirect: 'manual' });
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
        expect(await res.text()).toBe(`OK:${path}`);
      }

      const hostAssetRes = await fetch(`${baseUrl}/BingSiteAuth.xml`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
      });
      expect(hostAssetRes.status).toBe(301);
      expect(hostAssetRes.headers.get('location')).toBe(
        'https://meuterraco.com.br/BingSiteAuth.xml',
      );
      expect(hostAssetRes.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
    });

    it('does not emit redirects for malformed or absolute-form raw HTTP/1.1 request targets', async () => {
      const validRes = await sendRawRequest('/bairros/', 'meuterraco.com.br');
      expect(validRes.status).toBe(301);
      expect(validRes.headers['location']).toBe('/bairros');

      for (const host of ['meuterraco.com.br', 'www.meuterraco.com.br']) {
        for (const target of [
          '/\\example.invalid/',
          '///\\example.invalid/',
          'https://example.invalid/',
        ]) {
          const res = await sendRawRequest(target, host);
          expect(res.status).toBe(200);
          expect(res.headers['location']).toBeUndefined();
        }
      }
    });
  });

  describe('resolveLegacyComparisonRedirect', () => {
    it('redirects GET and HEAD /lancamentos?comparar=<slugs> to /comparar?comparar=<slugs>', () => {
      expect(
        resolveLegacyComparisonRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/lancamentos?comparar=prime-view,horizon',
        }),
      ).toBe('/comparar?comparar=prime-view,horizon');

      expect(
        resolveLegacyComparisonRedirect({
          method: 'HEAD',
          headers: { host: 'meuterraco.com.br' },
          originalUrl: '/lancamentos?comparar=prime-view,horizon',
        }),
      ).toBe('/comparar?comparar=prime-view,horizon');
    });

    it('deduplicates slugs, caps at 6, and preserves additional query params', () => {
      expect(
        resolveLegacyComparisonRedirect({
          method: 'GET',
          headers: { host: 'meuterraco.com.br' },
          originalUrl:
            '/lancamentos?comparar=prime-view,horizon,prime-view,a,b,c,d,e&utm_source=whatsapp',
        }),
      ).toBe('/comparar?comparar=prime-view,horizon,a,b,c,d&utm_source=whatsapp');
    });

    it('returns null for unfiltered /lancamentos, empty comparar, non-GET/HEAD, or other routes', () => {
      for (const req of [
        { method: 'GET', headers: {}, originalUrl: '/lancamentos' },
        { method: 'GET', headers: {}, originalUrl: '/lancamentos?bairro=estoril' },
        { method: 'GET', headers: {}, originalUrl: '/lancamentos?comparar=' },
        { method: 'GET', headers: {}, originalUrl: '/lancamentos?comparar=,,' },
        { method: 'POST', headers: {}, originalUrl: '/lancamentos?comparar=prime-view,horizon' },
        { method: 'GET', headers: {}, originalUrl: '/comparar?comparar=prime-view,horizon' },
        { method: 'GET', headers: {}, originalUrl: '/bairros?comparar=prime-view' },
      ]) {
        expect(resolveLegacyComparisonRedirect(req)).toBeNull();
      }
    });

    it('serves HTTP 302 via createLegacyComparisonRedirectMiddleware', async () => {
      const legacyApp = express();
      legacyApp.use(createLegacyComparisonRedirectMiddleware());
      legacyApp.use((req, res) => res.status(200).send(`OK:${req.originalUrl}`));

      let legacyBaseUrl = '';
      const server = await new Promise<ReturnType<typeof legacyApp.listen>>((resolve) => {
        const s = legacyApp.listen(0, '127.0.0.1', () => {
          const { port } = s.address() as AddressInfo;
          legacyBaseUrl = `http://127.0.0.1:${port}`;
          resolve(s);
        });
      });

      try {
        const getRes = await fetch(`${legacyBaseUrl}/lancamentos?comparar=prime-view,horizon`, {
          redirect: 'manual',
        });
        expect(getRes.status).toBe(302);
        expect(getRes.headers.get('location')).toBe('/comparar?comparar=prime-view,horizon');

        const headRes = await fetch(`${legacyBaseUrl}/lancamentos?comparar=prime-view,horizon`, {
          method: 'HEAD',
          redirect: 'manual',
        });
        expect(headRes.status).toBe(302);
        expect(headRes.headers.get('location')).toBe('/comparar?comparar=prime-view,horizon');

        const catalogRes = await fetch(`${legacyBaseUrl}/lancamentos`, { redirect: 'manual' });
        expect(catalogRes.status).toBe(200);
        expect(await catalogRes.text()).toBe('OK:/lancamentos');
      } finally {
        await new Promise<void>((done, reject) =>
          server.close((err) => (err ? reject(err) : done())),
        );
      }
    });
  });
});
