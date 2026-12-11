import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ALLOWED_HOSTS,
  createHostAllowlistMiddleware,
  isHostAllowed,
  isRequestHostAllowed,
  parseHostHeaderValue,
} from './server-security';

describe('server-security', () => {
  describe('parseHostHeaderValue', () => {
    it('returns absent for undefined, blank, or empty header arrays', () => {
      expect(parseHostHeaderValue(undefined)).toEqual({ status: 'absent' });
      expect(parseHostHeaderValue('')).toEqual({ status: 'absent' });
      expect(parseHostHeaderValue('   ')).toEqual({ status: 'absent' });
      expect(parseHostHeaderValue([])).toEqual({ status: 'absent' });
      expect(parseHostHeaderValue(['   '])).toEqual({ status: 'absent' });
    });

    it('normalizes valid single-host and identical repeated host entries', () => {
      expect(parseHostHeaderValue('MEUTERRACO.COM.BR:443')).toEqual({
        status: 'valid',
        hostname: 'meuterraco.com.br',
      });
      expect(parseHostHeaderValue('meuterraco.com.br, MEUTERRACO.COM.BR:443')).toEqual({
        status: 'valid',
        hostname: 'meuterraco.com.br',
      });
      expect(parseHostHeaderValue(['meuterraco.com.br', 'MEUTERRACO.COM.BR:8443'])).toEqual({
        status: 'valid',
        hostname: 'meuterraco.com.br',
      });
    });

    it('rejects malformed, empty-segment, and conflicting multi-host values', () => {
      expect(parseHostHeaderValue('meuterraco.com.br, untrusted.example')).toEqual({
        status: 'invalid',
      });
      expect(parseHostHeaderValue('meuterraco.com.br, www.meuterraco.com.br')).toEqual({
        status: 'invalid',
      });
      expect(parseHostHeaderValue(['meuterraco.com.br', 'untrusted.example'])).toEqual({
        status: 'invalid',
      });
      expect(parseHostHeaderValue(['meuterraco.com.br', '   '])).toEqual({
        status: 'invalid',
      });
      expect(parseHostHeaderValue('meuterraco.com.br, ')).toEqual({ status: 'invalid' });
      expect(parseHostHeaderValue(', meuterraco.com.br')).toEqual({ status: 'invalid' });
      expect(parseHostHeaderValue('meuterraco.com.br/evil')).toEqual({ status: 'invalid' });
    });
  });

  describe('isHostAllowed', () => {
    it('matches exact hosts, case-folded hosts, and hosts with ports', () => {
      expect(isHostAllowed('meuterraco.com.br', ALLOWED_HOSTS)).toBe(true);
      expect(isHostAllowed('MEUTERRACO.COM.BR', ALLOWED_HOSTS)).toBe(true);
      expect(isHostAllowed('meuterraco.com.br:443', ALLOWED_HOSTS)).toBe(true);
      expect(isHostAllowed('WWW.MEUTERRACO.COM.BR:8443', ALLOWED_HOSTS)).toBe(true);
      expect(isHostAllowed('terraco--terraco-a5ff7.us-east4.hosted.app', ALLOWED_HOSTS)).toBe(true);
      expect(isHostAllowed('untrusted.example', ALLOWED_HOSTS)).toBe(false);
    });

    it('matches leading wildcard subdomains without matching suffix-spoofed or malformed domains', () => {
      const wildcardOnly = ['*.meuterraco.com.br'];

      expect(isHostAllowed('staging.meuterraco.com.br', wildcardOnly)).toBe(true);
      expect(isHostAllowed('Staging.MeuTerraco.COM.BR:443', wildcardOnly)).toBe(true);
      expect(isHostAllowed('a.b.meuterraco.com.br', wildcardOnly)).toBe(true);

      expect(isHostAllowed('evilmeuterraco.com.br', wildcardOnly)).toBe(false);
      expect(isHostAllowed('meuterraco.com.br', wildcardOnly)).toBe(false);
      expect(isHostAllowed('.meuterraco.com.br', wildcardOnly)).toBe(false);
      expect(isHostAllowed('foo..meuterraco.com.br', wildcardOnly)).toBe(false);
    });

    it('rejects empty and malformed host values', () => {
      for (const invalidHost of [
        '',
        '   ',
        'meuterraco.com.br/evil',
        'meuterraco.com.br/',
        'meuterraco.com.br?next=1',
        'meuterraco.com.br#frag',
        'user@meuterraco.com.br',
        'meuterraco.com.br:99999',
        'meuterraco.com.br:abc',
        'meuterraco.com.br\\evil',
        'bad host',
      ]) {
        expect(isHostAllowed(invalidHost, ALLOWED_HOSTS), invalidHost).toBe(false);
      }
    });
  });

  describe('isRequestHostAllowed', () => {
    it('evaluates both x-forwarded-host and host so untrusted X-Forwarded-Host cannot bypass allowed Host', () => {
      expect(
        isRequestHostAllowed({
          host: 'terraco-781209113133.us-east4.run.app',
          'x-forwarded-host': 'meuterraco.com.br',
        }),
      ).toBe(true);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'untrusted.example',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'untrusted.example',
          'x-forwarded-host': 'meuterraco.com.br',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'untrusted.example, meuterraco.com.br',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'STAGING.MEUTERRACO.COM.BR:443, proxy.internal',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'meuterraco.com.br, untrusted.example',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'meuterraco.com.br, www.meuterraco.com.br',
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': ['meuterraco.com.br', 'untrusted.example'],
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': ['meuterraco.com.br', 'www.meuterraco.com.br'],
        }),
      ).toBe(false);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'meuterraco.com.br, MEUTERRACO.COM.BR:443',
        }),
      ).toBe(true);

      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': ['meuterraco.com.br', 'MEUTERRACO.COM.BR:443'],
        }),
      ).toBe(true);
    });

    it('rejects missing or malformed host headers and handles blank x-forwarded-host fallback', () => {
      expect(isRequestHostAllowed({})).toBe(false);
      expect(isRequestHostAllowed({ host: '   ' })).toBe(false);
      expect(isRequestHostAllowed({ host: 'meuterraco.com.br', 'x-forwarded-host': '   ' })).toBe(
        true,
      );
      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': ', meuterraco.com.br',
        }),
      ).toBe(false);
      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'meuterraco.com.br,   ',
        }),
      ).toBe(false);
      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': ['meuterraco.com.br', '   '],
        }),
      ).toBe(false);
      expect(
        isRequestHostAllowed({
          host: 'meuterraco.com.br',
          'x-forwarded-host': 'meuterraco.com.br/evil',
        }),
      ).toBe(false);
    });

    it('respects trustProxyHeaders option', () => {
      expect(
        isRequestHostAllowed(
          { host: 'meuterraco.com.br', 'x-forwarded-host': 'untrusted.example' },
          { trustProxyHeaders: false },
        ),
      ).toBe(true);
      expect(
        isRequestHostAllowed(
          { host: 'meuterraco.com.br', 'x-forwarded-host': 'untrusted.example' },
          { trustProxyHeaders: [] },
        ),
      ).toBe(true);
      expect(
        isRequestHostAllowed(
          { host: 'meuterraco.com.br', 'x-forwarded-host': 'untrusted.example' },
          { trustProxyHeaders: ['x-forwarded-host'] },
        ),
      ).toBe(false);
    });
  });

  describe('createHostAllowlistMiddleware', () => {
    let serverPort = 0;
    let closeServer: () => Promise<void>;

    function sendRequest(
      path: string,
      headers: Record<string, string>,
    ): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
      return new Promise((resolveResponse, rejectResponse) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: serverPort,
            path,
            method: 'GET',
            headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (chunk: Buffer) => chunks.push(chunk));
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
        req.end();
      });
    }

    beforeAll(async () => {
      const app = express();
      app.use(
        createHostAllowlistMiddleware({ allowedHosts: ALLOWED_HOSTS, trustProxyHeaders: true }),
      );
      app.get('/robots.txt', (_req, res) => {
        res.setHeader('Cache-Control', 'public, max-age=3600').type('text/plain').send('OK');
      });

      await new Promise<void>((resolveListen) => {
        const server = app.listen(0, '127.0.0.1', () => {
          const { port } = server.address() as AddressInfo;
          serverPort = port;
          closeServer = () =>
            new Promise<void>((done, reject) => {
              server.close((err) => (err ? reject(err) : done()));
            });
          resolveListen();
        });
      });
    });

    afterAll(async () => {
      await closeServer();
    });

    it('forwards requests with allowed Host and wildcard subdomains', async () => {
      const apexRes = await sendRequest('/robots.txt', { Host: 'meuterraco.com.br' });
      expect(apexRes.status).toBe(200);
      expect(apexRes.body).toBe('OK');

      const wildcardRes = await sendRequest('/robots.txt', { Host: 'staging.meuterraco.com.br' });
      expect(wildcardRes.status).toBe(200);
      expect(wildcardRes.body).toBe('OK');

      const previewRes = await sendRequest('/robots.txt', {
        Host: 'terraco--terraco-a5ff7.us-east4.hosted.app',
      });
      expect(previewRes.status).toBe(200);
      expect(previewRes.body).toBe('OK');
    });

    it('rejects disallowed Host and X-Forwarded-Host headers with HTTP 400 plain-text and no Cache-Control', async () => {
      const untrustedRes = await sendRequest('/robots.txt', { Host: 'untrusted.example' });
      expect(untrustedRes.status).toBe(400);
      expect(String(untrustedRes.headers['content-type'] ?? '')).toContain('text/plain');
      expect(untrustedRes.headers['cache-control']).toBeUndefined();
      expect(untrustedRes.body).toBe('Bad Request: Invalid Host header');

      const spoofedXfhRes = await sendRequest('/robots.txt', {
        Host: 'meuterraco.com.br',
        'X-Forwarded-Host': 'untrusted.example',
      });
      expect(spoofedXfhRes.status).toBe(400);
      expect(spoofedXfhRes.headers['cache-control']).toBeUndefined();

      const trailingUntrustedXfhRes = await sendRequest('/robots.txt', {
        Host: 'meuterraco.com.br',
        'X-Forwarded-Host': 'meuterraco.com.br, untrusted.example',
      });
      expect(trailingUntrustedXfhRes.status).toBe(400);
      expect(trailingUntrustedXfhRes.headers['cache-control']).toBeUndefined();

      const conflictingXfhRes = await sendRequest('/robots.txt', {
        Host: 'meuterraco.com.br',
        'X-Forwarded-Host': 'meuterraco.com.br, www.meuterraco.com.br',
      });
      expect(conflictingXfhRes.status).toBe(400);
      expect(conflictingXfhRes.headers['cache-control']).toBeUndefined();
    });
  });
});
