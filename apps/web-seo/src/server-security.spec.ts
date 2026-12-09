import { describe, expect, it } from 'vitest';
import {
  BASE_ALLOWED_HOSTS,
  DEV_ALLOWED_HOSTS,
  TRUSTED_PROXY_HEADERS,
  resolveAllowedHosts,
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
});
