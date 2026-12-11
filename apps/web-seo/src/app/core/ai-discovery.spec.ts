import { Injector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARD_SPEC_VERSION,
  buildArdManifest,
  buildLlmsTxt,
  clearAiDiscoveryCache,
  generateAiDiscovery,
  getCachedAiDiscovery,
} from './ai-discovery';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import type { ServerBairrosReader } from './bairros.service';
import { LANCAMENTOS } from './lancamentos.data';
import type { Lancamento } from './lancamentos.helpers';
import { type ServerLaunchesReader, normalizeLancamento } from './lancamentos.service';
import type { FirebaseEnvironmentConfig } from './site.config';
import { WEBMCP_TOOL_REGISTRY, createTerracoWebMcpTools } from './webmcp.providers';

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
  it('builds ARD v1.0 manifest whose capabilities match the exported WebMCP tool registry exactly', () => {
    const manifest = buildArdManifest('https://meuterraco.com.br/', LANCAMENTOS, BAIRROS_BH);
    expect(manifest.specVersion).toBe(ARD_SPEC_VERSION);
    expect(manifest.specVersion).toBe('1.0');

    const advertisedCapabilities = manifest.entries.flatMap((entry) =>
      'capabilities' in entry ? [...entry.capabilities] : [],
    );
    const registeredTools = createTerracoWebMcpTools().map((tool) => tool.name);

    expect(advertisedCapabilities).toHaveLength(7);
    expect(advertisedCapabilities).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(advertisedCapabilities).toEqual(registeredTools);
    expect(advertisedCapabilities).toContain('compare_launches');
    expect(advertisedCapabilities).toContain('simulate_bank_financing');
    expect(advertisedCapabilities).toContain('simulate_payment_flow');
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

      expect(
        launchesEntry.representativeQueries.some((q) => q.toLowerCase().includes('financiamento')),
      ).toBe(true);
      expect(
        launchesEntry.representativeQueries.some(
          (q) =>
            q.toLowerCase().includes('fluxo de pagamento') || q.toLowerCase().includes('locação'),
        ),
      ).toBe(true);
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

  it('excludes unpublished launches and neighborhoods from ARD and llms.txt', () => {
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
    const llmsTxt = buildLlmsTxt(
      'https://meuterraco.com.br',
      [...LANCAMENTOS, unpublishedLaunch],
      [...BAIRROS_BH, unpublishedBairro],
    );

    expect(JSON.stringify(manifest)).not.toContain('rascunho-oculto');
    expect(JSON.stringify(manifest)).not.toContain('bairro-oculto');
    expect(llmsTxt).not.toContain('Rascunho Oculto');
    expect(llmsTxt).not.toContain('Bairro Oculto');
  });

  it('builds /llms.txt with exact typologies, Buritis reference status, and ARD v1.0', () => {
    const llmsTxt = buildLlmsTxt('https://meuterraco.com.br', LANCAMENTOS, BAIRROS_BH);

    expect(llmsTxt).toContain(
      '[Upside Square — Santa Efigênia](https://meuterraco.com.br/lancamentos/upside-square): Studios, 1 quarto, 2 quartos (1 suíte) e 2 suítes',
    );
    expect(llmsTxt).toContain(
      '[Horizon — Serrano](https://meuterraco.com.br/lancamentos/horizon): 1 e 2 quartos com suíte',
    );
    expect(llmsTxt).toContain('[Buritis](https://meuterraco.com.br/bairros/buritis):');
    expect(llmsTxt).toContain(
      'Sem lançamentos ativos no momento dentro do bairro; opções vizinhas em Estoril (Prime View).',
    );
    expect(llmsTxt).toContain('[Estoril](https://meuterraco.com.br/bairros/estoril):');
    expect(llmsTxt).toContain('Lançamento ativo: Prime View.');
    expect(llmsTxt).toContain('ARD v1.0');
    expect(llmsTxt).not.toContain('ARD v0.91');
  });
});

describe('ai-discovery caching and coalescing', () => {
  beforeEach(() => {
    clearAiDiscoveryCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces concurrent getCachedAiDiscovery calls into 1 Injector.create and 1 Firestore read', async () => {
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

    const promises = Array.from({ length: 10 }, () =>
      getCachedAiDiscovery('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
    );

    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);
    expect(loadList).toHaveBeenCalledTimes(1);

    resolveList([makeLaunch('prime-view', { nome: 'Prime View', bairro: 'Estoril' })]);

    const results = await Promise.all(promises);
    expect(results).toHaveLength(10);
    for (const artifact of results) {
      expect(artifact.ardJson).toContain('"slug": "prime-view"');
      expect(artifact.llmsTxt).toContain('[Prime View — Estoril]');
      expect(artifact).toBe(results[0]);
    }

    const cached = await getCachedAiDiscovery('https://meuterraco.com.br/', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    expect(cached).toBe(results[0]);
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);
    expect(loadList).toHaveBeenCalledTimes(1);
  });

  it('refreshes cached discovery artifacts after TTL expires', async () => {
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
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(v1.llmsTxt).toContain('1 e 2 quartos com suíte');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);

    currentTime = 309_999;
    const stillCached = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(stillCached).toBe(v1);
    expect(injectorCreateSpy).toHaveBeenCalledTimes(1);

    currentTime = 310_000;
    const v2 = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
      ttlMs: 300_000,
      now,
    });
    expect(v2.llmsTxt).toContain('2 e 3 quartos com suíte');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
    expect(loadList).toHaveBeenCalledTimes(2);
  });

  it('clears in-flight promise without caching errors when discovery generation fails', async () => {
    const reader: ServerLaunchesReader = {
      loadList: vi.fn().mockResolvedValue([makeLaunch('prime-view', { nome: 'Prime View' })]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };
    const bairrosReader = makeBairrosReader();
    const originalCreate = Injector.create.bind(Injector);
    const injectorCreateSpy = vi
      .spyOn(Injector, 'create')
      .mockImplementationOnce(() => {
        throw new Error('injector failure');
      })
      .mockImplementation(originalCreate);

    await expect(
      getCachedAiDiscovery('https://meuterraco.com.br', {
        serverLaunchesReader: reader,
        serverBairrosReader: bairrosReader,
        firebaseConfig: UNCONFIGURED_FIREBASE,
      }),
    ).rejects.toThrow('injector failure');

    const recovered = await getCachedAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    expect(recovered.ardManifest.specVersion).toBe('1.0');
    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
  });

  it('keeps generateAiDiscovery uncached when invoked directly', async () => {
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
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });
    await generateAiDiscovery('https://meuterraco.com.br', {
      serverLaunchesReader: reader,
      serverBairrosReader: bairrosReader,
      firebaseConfig: UNCONFIGURED_FIREBASE,
    });

    expect(injectorCreateSpy).toHaveBeenCalledTimes(2);
    expect(loadList).toHaveBeenCalledTimes(2);
  });
});
