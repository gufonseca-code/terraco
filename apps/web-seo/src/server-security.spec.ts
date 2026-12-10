import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BASE_ALLOWED_HOSTS,
  BASE_CSP_CONNECT_SRC,
  CONTENT_SECURITY_POLICY,
  DEV_ALLOWED_HOSTS,
  STRICT_TRANSPORT_SECURITY,
  TRUSTED_PROXY_HEADERS,
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  isHttpsRequest,
  resolveAllowedHosts,
  resolveCspConnectSrc,
} from './server-security';

interface AngularWorkspaceConfig {
  projects?: {
    'web-seo'?: {
      architect?: {
        build?: {
          options?: {
            security?: {
              allowedHosts?: string[];
            };
          };
        };
      };
    };
  };
}

function extractAppHostingEnvValue(yamlContent: string, variableName: string): string | undefined {
  const lines = yamlContent.split(/\r?\n/);
  const variablePattern = new RegExp(`^\\s*-\\s*variable:\\s*${variableName}\\s*(?:#.*)?$`);

  for (let i = 0; i < lines.length; i++) {
    if (!variablePattern.test(lines[i] ?? '')) {
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j] ?? '';
      if (/^\s*-\s*variable:/.test(line) || /^\S/.test(line)) {
        break;
      }
      const match = /^\s*value:\s*(.+?)\s*$/.exec(line);
      if (match?.[1]) {
        const raw = match[1].trim();
        if (
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"))
        ) {
          return raw.slice(1, -1);
        }
        return raw.replace(/\s+#.*$/, '').trim();
      }
    }
  }

  return undefined;
}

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

  it('matches angular.json security.allowedHosts and permits App Hosting and Cloud Run hosts from apphosting.yaml', () => {
    const angularJsonPath = resolve(import.meta.dirname, '../angular.json');
    const angularConfig = JSON.parse(
      readFileSync(angularJsonPath, 'utf-8'),
    ) as AngularWorkspaceConfig;
    const angularAllowedHosts =
      angularConfig.projects?.['web-seo']?.architect?.build?.options?.security?.allowedHosts;

    expect(angularAllowedHosts).toEqual([...BASE_ALLOWED_HOSTS]);

    const appHostingYamlPath = resolve(import.meta.dirname, '../apphosting.yaml');
    const appHostingYaml = readFileSync(appHostingYamlPath, 'utf-8');
    const appHostingAllowedHosts = extractAppHostingEnvValue(appHostingYaml, 'ALLOWED_HOSTS');

    expect(appHostingAllowedHosts).toBeDefined();

    const resolvedProdHosts = resolveAllowedHosts({
      NODE_ENV: 'production',
      ALLOWED_HOSTS: appHostingAllowedHosts,
    });

    expect(resolvedProdHosts).toContain('terraco--terraco-a5ff7.us-east4.hosted.app');
    expect(resolvedProdHosts).toContain('terraco-781209113133.us-east4.run.app');

    for (const disallowed of [
      '*.web.app',
      '*.firebaseapp.com',
      '*.hosted.app',
      '*.run.app',
      'localhost',
      '127.0.0.1',
    ]) {
      expect(resolvedProdHosts).not.toContain(disallowed);
    }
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

  it('builds a unified CSP with object-src none, frame-ancestors none, and env-aware connect-src', () => {
    const prodCsp = buildContentSecurityPolicy({ NODE_ENV: 'production' });
    expect(prodCsp).toBe(CONTENT_SECURITY_POLICY);
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("base-uri 'self'");
    expect(prodCsp).toContain("form-action 'self'");
    expect(prodCsp).toContain('https://tile.openstreetmap.org');
    expect(prodCsp).not.toContain('http://127.0.0.1:8080');

    const prodScriptSrc = prodCsp.split('; ').find((d) => d.startsWith('script-src '));
    expect(prodScriptSrc).toBeDefined();
    expect(prodScriptSrc).not.toContain("'unsafe-inline'");
    expect(prodScriptSrc).toMatch(/'sha256-[A-Za-z0-9+/]+={0,2}'/);

    const devEmulatorCsp = buildContentSecurityPolicy({
      NODE_ENV: 'development',
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
    });
    expect(devEmulatorCsp).toContain('http://127.0.0.1:8080');
    expect(devEmulatorCsp).toContain("object-src 'none'");
    expect(devEmulatorCsp).toContain("frame-ancestors 'none'");
  });

  it('detects HTTPS requests across req.secure and rightmost single, comma-separated, or array x-forwarded-proto headers', () => {
    expect(isHttpsRequest({ secure: true, headers: {} })).toBe(true);
    expect(isHttpsRequest({ secure: false, headers: {} })).toBe(false);
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'https' } })).toBe(true);
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': ' HTTPS ' } })).toBe(
      true,
    );
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'http' } })).toBe(false);
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'http, https' } })).toBe(
      true,
    );
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'https, http' } })).toBe(
      false,
    );
    expect(
      isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': 'http, https,  ' } }),
    ).toBe(true);
    expect(
      isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': ['http', 'https'] } }),
    ).toBe(true);
    expect(
      isHttpsRequest({
        secure: false,
        headers: { 'x-forwarded-proto': ['http', '  http , HTTPS '] },
      }),
    ).toBe(true);
    expect(
      isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': ['https', 'http'] } }),
    ).toBe(false);
    expect(isHttpsRequest({ secure: false, headers: { 'x-forwarded-proto': [] } })).toBe(false);
    expect(isHttpsRequest({ secure: true, headers: { 'x-forwarded-proto': 'https, http' } })).toBe(
      false,
    );
  });

  it('emits unified security headers and includes HSTS only for HTTPS requests', () => {
    const httpHeaders = buildSecurityHeaders({ isHttps: false, env: { NODE_ENV: 'production' } });
    expect(httpHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(httpHeaders['X-Frame-Options']).toBe('DENY');
    expect(httpHeaders['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(httpHeaders['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(httpHeaders['Content-Security-Policy']).toBe(CONTENT_SECURITY_POLICY);
    expect(httpHeaders['Strict-Transport-Security']).toBeUndefined();

    const httpsHeaders = buildSecurityHeaders({ isHttps: true, env: { NODE_ENV: 'production' } });
    expect(httpsHeaders['Strict-Transport-Security']).toBe(STRICT_TRANSPORT_SECURITY);
    expect(httpsHeaders['Content-Security-Policy']).toBe(CONTENT_SECURITY_POLICY);
  });
});
