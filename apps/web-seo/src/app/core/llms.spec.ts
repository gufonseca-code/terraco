import { Injector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCachedAiDiscovery } from './ai-discovery';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import type { ServerBairrosReader } from './bairros.service';
import type { Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { clearLlmsCache, generateLlmsArtifacts, getCachedLlmsArtifacts } from './llms';

function makeLaunch(slug: string, overrides: Partial<Lancamento> = {}): Lancamento {
  return normalizeLancamento(slug, {
    slug,
    nome: overrides.nome ?? slug,
    bairro: overrides.bairro ?? 'Estoril',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: overrides.endereco ?? 'Rua Exemplo, 100',
    tagline: overrides.tagline ?? 'Tagline do empreendimento.',
    quartos: overrides.quartos ?? '2 quartos com suíte',
    tipologias: overrides.tipologias ?? 'Tipo e Garden',
    metragem: overrides.metragem ?? '60 m²',
    vagas: overrides.vagas ?? '1 vaga',
    precoAPartirDe: overrides.precoAPartirDe ?? 510000,
    entrega: overrides.entrega ?? 'maio/2029',
    resumo: overrides.resumo ?? 'Resumo do lançamento.',
    imagem: '/images/test.webp',
    published: true,
    ...overrides,
  });
}

function makeBairrosReader(bairros: readonly BairroGuide[] = BAIRROS_BH): ServerBairrosReader {
  return {
    loadList: vi.fn().mockResolvedValue([...bairros]),
    loadBySlug: vi.fn().mockResolvedValue(undefined),
  };
}

describe('llms server cache & fallback', () => {
  beforeEach(() => {
    clearLlmsCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces concurrent getCachedLlmsArtifacts calls into a single read and caches per normalized origin', async () => {
    let resolveLaunches!: (items: Lancamento[]) => void;
    const loadList = vi.fn(
      () =>
        new Promise<Lancamento[]>((resolve) => {
          resolveLaunches = resolve;
        }),
    );
    const launchesReader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeBairrosReader();

    const injectorCreateSpy = vi.spyOn(Injector, 'create');
    const promises = Array.from({ length: 8 }, () =>
      getCachedLlmsArtifacts('https://meuterraco.com.br', {
        serverLaunchesReader: launchesReader,
        serverBairrosReader: bairrosReader,
      }),
    );
    const ardPromise = getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: launchesReader,
      serverBairrosReader: bairrosReader,
    });

    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(loadList).toHaveBeenCalledTimes(1);
    expect(bairrosReader.loadList).toHaveBeenCalledTimes(1);

    resolveLaunches([
      makeLaunch('prime-view', {
        nome: 'Prime View',
        updatedAt: '2026-08-15T12:00:00.000Z',
      }),
    ]);

    const [results, ardResult] = await Promise.all([Promise.all(promises), ardPromise]);
    expect(results).toHaveLength(8);
    for (const item of results) {
      expect(item).toBe(results[0]);
      expect(item.llmsTxt).toContain('[Prime View — Estoril]');
      expect(item.lastModifiedHeader).toBe('Sat, 15 Aug 2026 12:00:00 GMT');
    }
    expect(ardResult.ardJson).toContain('"slug": "prime-view"');
    expect(ardResult.lastModifiedHeader).toBe('Sat, 15 Aug 2026 12:00:00 GMT');
    expect(injectorCreateSpy).not.toHaveBeenCalled();

    const cachedTrailingSlash = await getCachedLlmsArtifacts('https://meuterraco.com.br/', {
      serverLaunchesReader: launchesReader,
      serverBairrosReader: bairrosReader,
    });
    expect(cachedTrailingSlash).toBe(results[0]);
    expect(loadList).toHaveBeenCalledTimes(1);
  });

  it('refreshes cached markdown artifacts after the 300-second TTL expires', async () => {
    let currentTime = 1_780_000_000_000;
    const now = () => currentTime;
    const loadList = vi
      .fn<() => Promise<Lancamento[]>>()
      .mockResolvedValueOnce([
        makeLaunch('upside-square', {
          nome: 'Upside Square',
          bairro: 'Santa Efigênia',
          precoAPartirDe: 596403,
        }),
      ])
      .mockResolvedValueOnce([
        makeLaunch('upside-square', {
          nome: 'Upside Square',
          bairro: 'Santa Efigênia',
          precoAPartirDe: 612000,
        }),
      ]);
    const launchesReader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeBairrosReader();

    const v1 = await getCachedLlmsArtifacts('https://meuterraco.com.br', {
      serverLaunchesReader: launchesReader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(v1.llmsTxt).toContain('R$ 596.403');
    expect(loadList).toHaveBeenCalledTimes(1);

    currentTime += 299_999;
    const stillCached = await getCachedLlmsArtifacts('https://meuterraco.com.br', {
      serverLaunchesReader: launchesReader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(stillCached).toBe(v1);
    expect(loadList).toHaveBeenCalledTimes(1);

    currentTime += 1;
    const v2 = await getCachedLlmsArtifacts('https://meuterraco.com.br', {
      serverLaunchesReader: launchesReader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(v2.llmsTxt).toContain('R$ 612.000');
    expect(loadList).toHaveBeenCalledTimes(2);
  });

  it('falls back to static LANCAMENTOS and BAIRROS_BH when Firestore fails or returns empty arrays', async () => {
    const failingLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockRejectedValue(new Error('Firestore unavailable')),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const emptyBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    const artifacts = await generateLlmsArtifacts('https://meuterraco.com.br', {
      serverLaunchesReader: failingLaunchesReader,
      serverBairrosReader: emptyBairrosReader,
      now: () => Date.parse('2026-09-10T10:00:00.000Z'),
    });

    expect(artifacts.llmsTxt).toContain('Prime View');
    expect(artifacts.llmsTxt).toContain('Upside Square');
    expect(artifacts.llmsTxt).toContain('Horizon');
    expect(artifacts.llmsTxt).toContain('Brumadinho 165');
    expect(artifacts.launchesBySlug.has('upside-square')).toBe(true);
    expect(artifacts.bairrosBySlug.has('estoril')).toBe(true);
    expect(artifacts.lastModifiedHeader).toBe('Thu, 10 Sep 2026 10:00:00 GMT');
  });
});
