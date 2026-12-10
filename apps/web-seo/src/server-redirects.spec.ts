import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_REDIRECT_CACHE_CONTROL,
  createCanonicalRedirectMiddleware,
  extractEffectiveHostname,
  isNonCanonicalHost,
  resolveCanonicalRedirect,
} from './server-redirects';

describe('server-redirects', () => {
  describe('extractEffectiveHostname', () => {
    it('prefers x-forwarded-host over host and strips ports and proxy chains', () => {
      expect(
        extractEffectiveHostname({
          'x-forwarded-host': 'WWW.MEUTERRACO.COM.BR:443, proxy.internal',
          host: 'terraco-abc.a.run.app',
        }),
      ).toBe('www.meuterraco.com.br');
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
          method: 'POST',
          headers: { host: 'www.meuterraco.com.br' },
          originalUrl: '/bairros/',
        }),
      ).toBeNull();
    });
  });

  describe('Express middleware HTTP integration', () => {
    let baseUrl = '';
    let closeServer: () => Promise<void>;

    beforeAll(async () => {
      const app = express();
      app.use(createCanonicalRedirectMiddleware());
      app.use((req, res) => {
        res.status(200).send(`OK:${req.originalUrl}`);
      });

      await new Promise<void>((resolve) => {
        const server = app.listen(0, '127.0.0.1', () => {
          const { port } = server.address() as AddressInfo;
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

      const pathRes = await fetch(`${baseUrl}/lancamentos`, {
        redirect: 'manual',
        headers: { 'x-forwarded-host': 'www.meuterraco.com.br' },
      });

      expect(pathRes.status).toBe(301);
      expect(pathRes.headers.get('location')).toBe('https://meuterraco.com.br/lancamentos');
      expect(pathRes.headers.get('cache-control')).toBe(DEFAULT_REDIRECT_CACHE_CONTROL);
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
  });
});
