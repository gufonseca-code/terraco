import { Injector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARD_SPEC_VERSION,
  buildArdManifest,
  clearAiDiscoveryCache,
  generateAiDiscovery,
  getCachedAiDiscovery,
} from './ai-discovery';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import type { ServerBairrosReader } from './bairros.service';
import { LANCAMENTOS } from './lancamentos.data';
import type { Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import { clearLlmsCache, getCachedLlmsArtifacts } from './llms';
import { WEBMCP_TOOL_REGISTRY, createTerracoWebMcpTools } from './webmcp.providers';

function makeLaunch(slug: string, overrides: Partial<Lancamento> = {}): Lancamento {
  return normalizeLancamento(slug, {
    slug,
    nome: overrides.nome ?? slug,
    bairro: overrides.bairro ?? 'Estoril',
    quartos: overrides.quartos ?? '2 quartos com suíte',
    metragem: overrides.metragem ?? '60 m²',
    vagas: overrides.vagas ?? '1 vaga',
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

describe('ai-discovery-builder', () => {
  it('builds ARD v1.0 manifest whose capabilities match the exported WebMCP tool registry and documents markdown and filter routes', () => {
    const manifest = buildArdManifest('https://meuterraco.com.br/', LANCAMENTOS, BAIRROS_BH);
    expect(manifest.specVersion).toBe(ARD_SPEC_VERSION);
    expect(manifest.specVersion).toBe('1.0');

    const advertisedCapabilities = manifest.entries.flatMap((entry) =>
      'capabilities' in entry ? [...entry.capabilities] : [],
    );
    const registeredTools = createTerracoWebMcpTools().map((tool) => tool.name);

    expect(advertisedCapabilities).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(advertisedCapabilities).toEqual(registeredTools);
    expect(advertisedCapabilities).not.toContain('filter_launches');
    expect(advertisedCapabilities).not.toContain('search_launches');

    const llmsFullEntry = manifest.entries.find(
      (entry) => entry.identifier === 'urn:air:meuterraco.com.br:web:llms-full-txt',
    );
    expect(llmsFullEntry).toBeDefined();
    expect(llmsFullEntry && 'url' in llmsFullEntry ? llmsFullEntry.url : '').toBe(
      'https://meuterraco.com.br/llms-full.txt',
    );

    const launchesEntry = manifest.entries.find(
      (entry) => entry.identifier === 'urn:air:meuterraco.com.br:web:launches-catalog',
    );
    expect(launchesEntry && 'data' in launchesEntry && 'launches' in launchesEntry.data).toBe(true);
    if (launchesEntry && 'data' in launchesEntry && 'launches' in launchesEntry.data) {
      expect(launchesEntry.data.markdownUrlTemplate).toBe(
        'https://meuterraco.com.br/lancamentos/:slug.md',
      );
      expect(launchesEntry.data.contentNegotiation.acceptHeader).toBe('text/markdown');
      expect(launchesEntry.data.queryParameters).toEqual(['q', 'bairro', 'tipologia', 'objetivo']);
      expect(launchesEntry.data.launches.map((item) => item.slug)).toEqual([
        'prime-view',
        'upside-square',
        'horizon',
        'brumadinho-165',
      ]);

      const primeView = launchesEntry.data.launches.find((item) => item.slug === 'prime-view');
      const sourcePrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
      expect(primeView).toEqual({
        slug: 'prime-view',
        name: sourcePrimeView?.nome,
        neighborhood: sourcePrimeView?.bairro,
        bedrooms: sourcePrimeView?.quartos,
        area: sourcePrimeView?.metragem,
        parking: sourcePrimeView?.vagas,
        delivery: sourcePrimeView?.entrega ?? null,
        startingPrice: sourcePrimeView?.precoAPartirDe ?? null,
        url: 'https://meuterraco.com.br/lancamentos/prime-view',
      });
    }

    const neighborhoodsEntry = manifest.entries.find(
      (entry) => entry.identifier === 'urn:air:meuterraco.com.br:web:neighborhood-guides',
    );
    expect(
      neighborhoodsEntry &&
        'data' in neighborhoodsEntry &&
        'neighborhoods' in neighborhoodsEntry.data,
    ).toBe(true);
    if (
      neighborhoodsEntry &&
      'data' in neighborhoodsEntry &&
      'neighborhoods' in neighborhoodsEntry.data
    ) {
      expect(neighborhoodsEntry.data.markdownUrlTemplate).toBe(
        'https://meuterraco.com.br/bairros/:slug.md',
      );
      expect(neighborhoodsEntry.data.contentNegotiation.acceptHeader).toBe('text/markdown');
    }
  });

  it('serializes optional delivery and startingPrice fields cleanly as null when absent', () => {
    const launchWithoutOptionals = makeLaunch('sem-opcionais', {
      nome: 'Sem Opcionais',
      bairro: 'Prado',
      quartos: '2 quartos',
      metragem: '55 m²',
      vagas: '1 vaga',
      entrega: '   ',
      precoAPartirDe: undefined,
    });

    const manifest = buildArdManifest(
      'https://meuterraco.com.br',
      [launchWithoutOptionals],
      BAIRROS_BH,
    );
    const launchesEntry = manifest.entries.find(
      (entry) => entry.identifier === 'urn:air:meuterraco.com.br:web:launches-catalog',
    );
    expect(launchesEntry && 'data' in launchesEntry && 'launches' in launchesEntry.data).toBe(true);
    if (launchesEntry && 'data' in launchesEntry && 'launches' in launchesEntry.data) {
      expect(launchesEntry.data.launches).toEqual([
        {
          slug: 'sem-opcionais',
          name: 'Sem Opcionais',
          neighborhood: 'Prado',
          bedrooms: '2 quartos',
          area: '55 m²',
          parking: '1 vaga',
          delivery: null,
          startingPrice: null,
          url: 'https://meuterraco.com.br/lancamentos/sem-opcionais',
        },
      ]);
    }
  });

  it('excludes unpublished launches and neighborhoods from ARD manifest', () => {
    const unpublishedLaunch = makeLaunch('rascunho-oculto', {
      nome: 'Rascunho Oculto',
      published: false,
    });
    const baseBairro = BAIRROS_BH[0];
    if (!baseBairro) {
      throw new Error('Expected BAIRROS_BH[0] fixture');
    }
    const unpublishedBairro: BairroGuide = {
      ...baseBairro,
      slug: 'bairro-oculto',
      nome: 'Bairro Oculto',
      published: false,
    };

    const manifest = buildArdManifest(
      'https://meuterraco.com.br',
      [...LANCAMENTOS, unpublishedLaunch],
      [...BAIRROS_BH, unpublishedBairro],
    );

    expect(JSON.stringify(manifest)).not.toContain('rascunho-oculto');
    expect(JSON.stringify(manifest)).not.toContain('bairro-oculto');
  });
});

describe('ai-discovery caching and coalescing', () => {
  beforeEach(() => {
    clearAiDiscoveryCache();
    clearLlmsCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces concurrent getCachedAiDiscovery and getCachedLlmsArtifacts calls into 0 Injector.create calls and 1 Firestore read', async () => {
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
    const bairrosReader = makeBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    const ardPromises = Array.from({ length: 5 }, () =>
      getCachedAiDiscovery('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
      }),
    );
    const llmsPromises = Array.from({ length: 5 }, () =>
      getCachedLlmsArtifacts('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
      }),
    );

    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(loadList).toHaveBeenCalledTimes(1);
    expect(bairrosReader.loadList).toHaveBeenCalledTimes(1);

    resolveList([
      makeLaunch('prime-view', {
        nome: 'Prime View',
        bairro: 'Estoril',
        updatedAt: '2026-08-15T12:00:00.000Z',
      }),
    ]);

    const [ardResults, llmsResults] = await Promise.all([
      Promise.all(ardPromises),
      Promise.all(llmsPromises),
    ]);
    expect(ardResults).toHaveLength(5);
    expect(llmsResults).toHaveLength(5);
    for (const artifact of ardResults) {
      expect(artifact.ardJson).toContain('"slug": "prime-view"');
      expect(artifact.lastModifiedHeader).toBe('Sat, 15 Aug 2026 12:00:00 GMT');
      expect(artifact).toBe(ardResults[0]);
    }
    for (const llmsArtifact of llmsResults) {
      expect(llmsArtifact.llmsTxt).toContain('[Prime View — Estoril]');
      expect(llmsArtifact.lastModifiedHeader).toBe('Sat, 15 Aug 2026 12:00:00 GMT');
      expect(llmsArtifact).toBe(llmsResults[0]);
    }

    const cached = await getCachedAiDiscovery('https://meuterraco.com.br/', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
    });
    expect(cached).toBe(ardResults[0]);
    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(loadList).toHaveBeenCalledTimes(1);
  });

  it('refreshes cached discovery artifacts after TTL expires without calling Injector.create', async () => {
    let currentTime = 10_000;
    const now = () => currentTime;
    const loadList = vi
      .fn<() => Promise<Lancamento[]>>()
      .mockResolvedValueOnce([
        makeLaunch('prime-view', { nome: 'Prime View', quartos: '1 e 2 quartos com suíte' }),
      ])
      .mockResolvedValueOnce([
        makeLaunch('prime-view', { nome: 'Prime View', quartos: '2 e 3 quartos com suíte' }),
      ]);
    const reader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    const v1 = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(v1.ardJson).toContain('1 e 2 quartos com suíte');
    expect(injectorCreateSpy).not.toHaveBeenCalled();

    currentTime = 309_999;
    const stillCached = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(stillCached).toBe(v1);
    expect(loadList).toHaveBeenCalledTimes(1);

    currentTime = 310_000;
    const v2 = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      ttlMs: 300_000,
      now,
    });
    expect(v2.ardJson).toContain('2 e 3 quartos com suíte');
    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(loadList).toHaveBeenCalledTimes(2);
  });

  it('falls back to static catalog when Firestore readers fail or return empty lists', async () => {
    const failingLaunchesReader: ServerLaunchesReader = {
      loadList: vi.fn().mockRejectedValue(new Error('Firestore unavailable')),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const emptyBairrosReader: ServerBairrosReader = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    const artifacts = await generateAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: failingLaunchesReader,
      serverBairrosReader: emptyBairrosReader,
      now: () => Date.parse('2026-09-10T10:00:00.000Z'),
    });

    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(artifacts.ardManifest.specVersion).toBe('1.0');
    expect(artifacts.ardJson).toContain('"slug": "prime-view"');
    expect(artifacts.ardJson).toContain('"slug": "brumadinho-165"');
    expect(artifacts.lastModifiedHeader).toBeTruthy();
  });

  it('keeps generateAiDiscovery uncached and avoids Injector.create when invoked directly', async () => {
    const loadList = vi.fn().mockResolvedValue([makeLaunch('prime-view', { nome: 'Prime View' })]);
    const reader: ServerLaunchesReader = {
      loadList,
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeBairrosReader();
    const injectorCreateSpy = vi.spyOn(Injector, 'create');

    await generateAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
    });
    await generateAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
    });

    expect(injectorCreateSpy).not.toHaveBeenCalled();
    expect(loadList).toHaveBeenCalledTimes(2);
  });
});
