import { Injector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { type ServerBairrosReader } from './bairros.service';
import type { Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { LEGAL_REVISIONS } from './legal.data';
import type { FirebaseEnvironmentConfig } from './site.config';
import { clearSitemapCache, generateSitemapXml, getCachedSitemapXml } from './sitemap';

const UNCONFIGURED_FIREBASE: FirebaseEnvironmentConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
  measurementId: '',
  metaPixelId: '',
  firestoreDatabaseId: '(default)',
  recaptchaEnterpriseSiteKey: '',
  useEmulators: false,
  emulators: {
    firestoreHost: '127.0.0.1:8080',
    storageHost: '127.0.0.1:9199',
  },
};

function makeLaunch(slug: string, updatedAt = '2026-12-01'): Lancamento {
  return normalizeLancamento(slug, {
    slug,
    nome: slug,
    imagem: '/images/test.webp',
    published: true,
    updatedAt,
  });
}

function makeEmptyBairrosReader(): ServerBairrosReader {
  return {
    loadList: vi.fn().mockResolvedValue([]),
    loadBySlug: vi.fn().mockResolvedValue(undefined),
  };
}

describe('sitemap caching and coalescing', () => {
  beforeEach(() => {
    clearSitemapCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces 10 concurrent getCachedSitemapXml calls into 1 Injector.create and 1 Firestore read', async () => {
    let resolveList!: (items: Lancamento[]) => void;
    const loadList = vi.fn(
      () =>
        new Promise<Lancamento[]>((resolve) => {
          resolveList = resolve;
        }),
    );
    const reader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeEmptyBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    const promises = Array.from({ length: 10 }, () =>
      getCachedSitemapXml('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
    );

    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);
    expect(loadList).toHaveBeenCalledTimes(1);

    resolveList([makeLaunch('prime-view')]);

    const results = await Promise.all(promises);
    expect(results).toHaveLength(10);
    for (const xml of results) {
      expect(xml).toContain('<loc>https://meuterraco.com.br/lancamentos/prime-view</loc>');
      expect(xml).toBe(results[0]);
    }

    // Subsequent call within TTL reuses cached XML without creating a new Injector.
    const cachedXml = await getCachedSitemapXml('https://meuterraco.com.br/', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    expect(cachedXml).toBe(results[0]);
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);
    expect(loadList).toHaveBeenCalledTimes(1);
  });

  it('refreshes cached sitemap XML after TTL expires', async () => {
    let currentTime = 10_000;
    const now = () => currentTime;
    const loadList = vi
      .fn<() => Promise<Lancamento[]>>()
      .mockResolvedValueOnce([makeLaunch('prime-view', '2026-12-01')])
      .mockResolvedValueOnce([makeLaunch('prime-view', '2026-12-09')]);
    const reader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeEmptyBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    const xmlV1 = await getCachedSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(xmlV1).toContain('<lastmod>2026-12-01</lastmod>');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);

    currentTime = 309_999;
    const xmlStillCached = await getCachedSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(xmlStillCached).toBe(xmlV1);
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);

    currentTime = 310_000;
    const xmlV2 = await getCachedSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(xmlV2).toContain('<lastmod>2026-12-09</lastmod>');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
    expect(loadList).toHaveBeenCalledTimes(2);
  });

  it('clears in-flight promise without caching errors when sitemap generation fails', async () => {
    const reader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([makeLaunch('prime-view')]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeEmptyBairrosReader();
    const originalCreate = Injector.create.bind(Injector);
    const injectorCreateSpy = vi
      .spyOn(Injector, 'create')
      .mockImplementationOnce(() => {
        throw new Error('injector failure');
      })
      .mockImplementation(originalCreate);

    await expect(
      getCachedSitemapXml('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
    ).rejects.toThrow('injector failure');

    // Retry immediately after failure must not return cached error and must succeed.
    const xml = await getCachedSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    expect(xml).toContain('<loc>https://meuterraco.com.br/lancamentos/prime-view</loc>');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
  });

  it('keeps generateSitemapXml uncached when invoked directly', async () => {
    const loadList = vi.fn().mockResolvedValue([makeLaunch('prime-view')]);
    const reader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeEmptyBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });

    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
    expect(loadList).toHaveBeenCalledTimes(2);
  });
});

describe('generateSitemapXml', () => {
  it('uses serverLaunchesReader and serverBairrosReader to build sitemap XML', async () => {
    const baseBairro = BAIRROS_BH[0];
    if (!baseBairro) {
      throw new Error('Expected BAIRROS_BH[0] fixture');
    }
    const remoteBairro: BairroGuide = {
      ...baseBairro,
      slug: 'savassi',
      nome: 'Savassi',
      published: true,
      order: 99,
      updatedAt: '2026-12-01T12:00:00.000Z',
    };

    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([remoteBairro]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
    });

    expect(serverLaunchesReader.loadList).toHaveBeenCalledTimes(1);
    expect(serverBairrosReader.loadList).toHaveBeenCalledTimes(1);
    // Empty launches fall back to static LANCAMENTOS (updatedAt 2026-12-10), which
    // outrank the remote bairro date for the home and /lancamentos hubs.
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros</loc>\n    <lastmod>2026-12-01</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros/savassi</loc>\n    <lastmod>2026-12-01</lastmod>',
    );
  });

  it('forwards explicit defaultLastMod when provided by the caller', async () => {
    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
      defaultLastMod: '2026-12-05',
    });

    // Content-derived dates outrank the explicit default: empty readers fall back
    // to static LANCAMENTOS (updatedAt 2026-12-10) for the home and /lancamentos
    // hubs, while the default still applies where no content date exists.
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/bairros</loc>\n    <lastmod>2026-12-05</lastmod>',
    );
  });

  it('falls back to static initialData bairros when serverBairrosReader rejects', async () => {
    const serverLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const serverBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
      loadBySlug: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
    };

    const xml = await generateSitemapXml('https://meuterraco.com.br', {
      serverLaunchesReader,
      serverBairrosReader,
    });

    expect(serverBairrosReader.loadList).toHaveBeenCalledTimes(1);
    // Empty launches fall back to static LANCAMENTOS (updatedAt 2026-12-10), so
    // the home, /lancamentos and launch detail routes carry that date; undated
    // static bairros still omit <lastmod>.
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain(
      '<loc>https://meuterraco.com.br/lancamentos</loc>\n    <lastmod>2026-12-10</lastmod>',
    );
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros</loc>\n  </url>');
    expect(xml).toContain('<loc>https://meuterraco.com.br/bairros/estoril</loc>\n  </url>');
    expect(xml).toContain(
      `<loc>https://meuterraco.com.br/privacidade</loc>\n    <lastmod>${LEGAL_REVISIONS.privacidade.lastMod}</lastmod>`,
    );
    expect(xml).toContain(
      `<loc>https://meuterraco.com.br/termos</loc>\n    <lastmod>${LEGAL_REVISIONS.termos.lastMod}</lastmod>`,
    );
    const lastmods = Array.from(xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)).map((m) => m[1]);
    expect(lastmods).toEqual([
      '2026-12-10',
      '2026-12-10',
      '2026-12-10',
      '2026-12-10',
      '2026-12-10',
      '2026-12-10',
      LEGAL_REVISIONS.privacidade.lastMod,
      LEGAL_REVISIONS.termos.lastMod,
    ]);
  });
});
