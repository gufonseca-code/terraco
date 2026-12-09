import { describe, expect, it } from 'vitest';
import {
  BASE_ALLOWED_HOSTS,
  BASE_CSP_CONNECT_SRC,
  DEV_ALLOWED_HOSTS,
  TRUSTED_PROXY_HEADERS,
  resolveAllowedHosts,
  resolveCspConnectSrc,
} from './server-security';

describe('server-security', () => {
  it('excludes public multi-tenant PaaS wildcards and loopback hosts from BASE_ALLOWED_HOSTS', () => {
    const disallowed = [
      '*.web.app',
      '*.firebaseapp.com',
      '*.hosted.app',
      '*.run.app',
      'localhost',
      '127.0.0.1',
    ];

    for (const host of disallowed) {
      expect(BASE_ALLOWED_HOSTS).not.toContain(host);
    }

    expect(BASE_ALLOWED_HOSTS).toEqual([
      'meuterraco.com.br',
      'www.meuterraco.com.br',
      '*.meuterraco.com.br',
      'terraco-a5ff7.web.app',
      'terraco-a5ff7.firebaseapp.com',
    ]);
  });

  it('includes loopback hosts only when NODE_ENV is not production', () => {
    const devHosts = resolveAllowedHosts({ NODE_ENV: 'development' });
    const defaultHosts = resolveAllowedHosts({});
    const prodHosts = resolveAllowedHosts({ NODE_ENV: 'production' });

    for (const host of DEV_ALLOWED_HOSTS) {
      expect(devHosts).toContain(host);
      expect(defaultHosts).toContain(host);
      expect(prodHosts).not.toContain(host);
    }
  });

  it('appends normalized comma-separated hostnames from ALLOWED_HOSTS without duplicates', () => {
    const hosts = resolveAllowedHosts({
      NODE_ENV: 'production',
      ALLOWED_HOSTS:
        ' terraco--terraco-a5ff7.us-east4.hosted.app , , MEUTERRACO.COM.BR , terraco-abc.a.run.app ',
    });

    expect(hosts).toContain('terraco--terraco-a5ff7.us-east4.hosted.app');
    expect(hosts).toContain('terraco-abc.a.run.app');
    expect(hosts.filter((h) => h === 'meuterraco.com.br')).toHaveLength(1);
    expect(hosts).not.toContain('');
    expect(hosts).not.toContain('localhost');
    expect(hosts).not.toContain('127.0.0.1');
  });

  it('restricts TRUSTED_PROXY_HEADERS to x-forwarded-host and x-forwarded-proto', () => {
    expect(TRUSTED_PROXY_HEADERS).toEqual(['x-forwarded-host', 'x-forwarded-proto']);
  });

  it('keeps connect-src strict when emulator env vars are absent or NODE_ENV is production', () => {
    const baseConnectSrc = `connect-src ${BASE_CSP_CONNECT_SRC.join(' ')}`;

    expect(resolveCspConnectSrc({})).toBe(baseConnectSrc);
    expect(resolveCspConnectSrc({})).not.toMatch(/\b(?:https|wss):(?=\s|;|$)/);
    expect(
      resolveCspConnectSrc({
        NODE_ENV: 'production',
        FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      }),
    ).toBe(baseConnectSrc);
  });

  it('allows loopback Firestore emulator origin in connect-src outside production', () => {
    const baseConnectSrc = `connect-src ${BASE_CSP_CONNECT_SRC.join(' ')}`;

    expect(resolveCspConnectSrc({ FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080' })).toBe(
      `${baseConnectSrc} http://127.0.0.1:8080`,
    );
    expect(resolveCspConnectSrc({ NG_APP_FIREBASE_USE_EMULATORS: 'true' })).toBe(
      `${baseConnectSrc} http://127.0.0.1:8080`,
    );
    expect(resolveCspConnectSrc({ NG_APP_FIRESTORE_EMULATOR_HOST: 'http://localhost:8085' })).toBe(
      `${baseConnectSrc} http://localhost:8085`,
    );
  });

  it('rejects non-loopback hosts and invalid ports in resolveCspConnectSrc', () => {
    const baseConnectSrc = `connect-src ${BASE_CSP_CONNECT_SRC.join(' ')}`;

    expect(resolveCspConnectSrc({ FIRESTORE_EMULATOR_HOST: 'evil.example.com:8080' })).toBe(
      baseConnectSrc,
    );
    expect(resolveCspConnectSrc({ FIRESTORE_EMULATOR_HOST: '127.0.0.1:99999' })).toBe(
      baseConnectSrc,
    );
    expect(resolveCspConnectSrc({ FIRESTORE_EMULATOR_HOST: '127.0.0.1:0' })).toBe(baseConnectSrc);
  });
});
