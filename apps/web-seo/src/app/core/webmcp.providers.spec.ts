import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService, SERVER_BAIRROS_READER } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS } from './lancamentos.data';
import { type Lancamento, buildWhatsAppUrl, filterLancamentos } from './lancamentos.helpers';
import { LancamentosService, SERVER_LAUNCHES_READER } from './lancamentos.service';
import { FIREBASE_CONFIG, type FirebaseEnvironmentConfig, SITE_URL } from './site.config';
import { toAbsoluteUrl } from './url.utils';
import {
  WEBMCP_LAUNCH_CAPABILITIES,
  WEBMCP_NEIGHBORHOOD_CAPABILITIES,
  WEBMCP_TOOL_NAMES,
  WEBMCP_TOOL_REGISTRY,
  createTerracoWebMcpTools,
} from './webmcp.providers';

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

function createTestInjector(launches: readonly Lancamento[] = LANCAMENTOS): Injector {
  const injector = Injector.create({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: TransferState, useFactory: () => new TransferState() },
      { provide: FIREBASE_CONFIG, useValue: UNCONFIGURED_FIREBASE },
      {
        provide: SERVER_LAUNCHES_READER,
        useValue: {
          loadList: vi.fn().mockResolvedValue([...launches]),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) =>
              launches.find((item) => item.slug === slug),
            ),
        },
      },
      {
        provide: SERVER_BAIRROS_READER,
        useValue: {
          loadList: vi.fn().mockResolvedValue([...BAIRROS_BH]),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) =>
              BAIRROS_BH.find((item) => item.slug === slug),
            ),
        },
      },
      {
        provide: FirebaseService,
        useFactory: () => runInInjectionContext(injector, () => new FirebaseService()),
      },
      {
        provide: LancamentosService,
        useFactory: () => runInInjectionContext(injector, () => new LancamentosService()),
      },
      {
        provide: BairrosService,
        useFactory: () => runInInjectionContext(injector, () => new BairrosService()),
      },
    ],
  });
  return injector;
}

describe('webmcp.providers', () => {
  it('exports a single typed registry matching all imperatively registered WebMCP tools', () => {
    const tools = createTerracoWebMcpTools();
    const registeredNames = tools.map((tool) => tool.name);

    expect(registeredNames).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(registeredNames).toEqual([
      ...WEBMCP_LAUNCH_CAPABILITIES,
      ...WEBMCP_NEIGHBORHOOD_CAPABILITIES,
    ]);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.getNeighborhoodDetails);
    expect(registeredNames).not.toContain('filter_launches');
    expect(registeredNames).not.toContain('search_launches');
    expect(tools.every((tool) => tool.annotations.readOnlyHint === true)).toBe(true);
  });

  it('returns matching launches from list_launches for all four active Belo Horizonte neighborhoods', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    try {
      const cases: readonly { bairro: string; expectedSlug: string }[] = [
        { bairro: 'Estoril', expectedSlug: 'prime-view' },
        { bairro: 'estoril', expectedSlug: 'prime-view' },
        { bairro: 'Santa Efigênia', expectedSlug: 'upside-square' },
        { bairro: 'Santa Efigenia', expectedSlug: 'upside-square' },
        { bairro: 'Serrano', expectedSlug: 'horizon' },
        { bairro: 'Prado', expectedSlug: 'brumadinho-165' },
      ];

      for (const { bairro, expectedSlug } of cases) {
        const raw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro }),
        );
        const parsed = JSON.parse(raw) as { slug: string; bairro: string; url: string }[];
        expect(parsed.map((item) => item.slug)).toEqual([expectedSlug]);
        expect(parsed[0]?.url).toContain(`/lancamentos/${expectedSlug}`);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('treats lowercase todos, Todos, Qualquer região, blank, and omitted bairro as unfiltered', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();
    const expectedSlugs = LANCAMENTOS.map((item) => item.slug);

    try {
      const inputs: readonly ({ bairro?: string } | undefined)[] = [
        undefined,
        {},
        { bairro: '' },
        { bairro: '   ' },
        { bairro: 'Todos' },
        { bairro: 'todos' },
        { bairro: 'Qualquer região' },
      ];

      for (const input of inputs) {
        const raw = await runInInjectionContext(injector, () => listLaunchesTool.execute(input));
        const parsed = JSON.parse(raw) as { slug: string }[];
        expect(parsed.map((item) => item.slug)).toEqual(expectedSlugs);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('combines query and bairro filters accurately in list_launches', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    try {
      const matchedRaw = await runInInjectionContext(injector, () =>
        listLaunchesTool.execute({ query: 'Prime View', bairro: 'Estoril' }),
      );
      const matched = JSON.parse(matchedRaw) as { slug: string }[];
      expect(matched.map((item) => item.slug)).toEqual(['prime-view']);

      const mismatchedRaw = await runInInjectionContext(injector, () =>
        listLaunchesTool.execute({ query: 'Prime View', bairro: 'Serrano' }),
      );
      const mismatched = JSON.parse(mismatchedRaw) as { slug: string }[];
      expect(mismatched).toEqual([]);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('supports hyphenated neighborhood slugs from list_neighborhoods as bairro inputs in list_launches', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool, , listNeighborhoodsTool] = createTerracoWebMcpTools();

    try {
      const neighborhoodsRaw = await runInInjectionContext(injector, () =>
        listNeighborhoodsTool.execute(),
      );
      const neighborhoods = JSON.parse(neighborhoodsRaw) as {
        slug: string;
        nome: string;
      }[];

      for (const neighborhood of neighborhoods) {
        const bySlugRaw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro: neighborhood.slug }),
        );
        const byNameRaw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro: neighborhood.nome }),
        );
        expect(JSON.parse(bySlugRaw)).toEqual(JSON.parse(byNameRaw));
      }

      const santaRaw = await runInInjectionContext(injector, () =>
        listLaunchesTool.execute({ bairro: 'santa-efigenia' }),
      );
      const santa = JSON.parse(santaRaw) as { slug: string }[];
      expect(santa.map((item) => item.slug)).toEqual(['upside-square']);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns matching launches for multi-term and advertised AI discovery representative queries', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    try {
      const cases: readonly { query: string; expectedSlugs: readonly string[] }[] = [
        { query: '2 quartos Estoril', expectedSlugs: ['prime-view'] },
        {
          query: 'Buscar apartamentos de 2 quartos na planta no Estoril em BH',
          expectedSlugs: ['prime-view'],
        },
        {
          query: 'Detalhes de metragem, plantas e vagas do Prime View',
          expectedSlugs: ['prime-view'],
        },
        {
          query: 'Comparar lançamentos imobiliários em Santa Efigênia e Serrano',
          expectedSlugs: ['upside-square', 'horizon'],
        },
      ];

      for (const { query, expectedSlugs } of cases) {
        const raw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ query }),
        );
        const parsed = JSON.parse(raw) as { slug: string }[];
        expect(parsed.map((item) => item.slug)).toEqual(expectedSlugs);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('exposes all catalog filter and sort parameters on list_launches schema with additionalProperties false and matches filterLancamentos', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    expect(listLaunchesTool.inputSchema.additionalProperties).toBe(false);
    expect(Object.keys(listLaunchesTool.inputSchema.properties).sort()).toEqual([
      'bairro',
      'deliveryYear',
      'maxPrice',
      'minArea',
      'objetivo',
      'parking',
      'query',
      'sortBy',
      'tipologia',
    ]);

    try {
      const scenarios = [
        { tipologia: 'Studio' as const },
        { objetivo: 'Investir' as const },
        { maxPrice: 500_000 },
        { minArea: 70 },
        { parking: 'com-vaga' as const },
        { parking: '2-ou-mais' as const },
        { deliveryYear: 2028 },
        { sortBy: 'menor-preco' as const },
        { sortBy: 'maior-metragem' as const },
        { sortBy: 'entrega-proxima' as const },
        {
          tipologia: '2 quartos' as const,
          maxPrice: 500_000,
          minArea: 50,
          parking: 'com-vaga' as const,
          deliveryYear: 2028,
          sortBy: 'menor-preco' as const,
        },
      ];

      for (const input of scenarios) {
        const raw = await runInInjectionContext(injector, () => listLaunchesTool.execute(input));
        const parsed = JSON.parse(raw) as { slug: string }[];
        const expected = filterLancamentos(
          '',
          'Todos',
          LANCAMENTOS,
          input.tipologia ?? 'Todas',
          input.objetivo ?? null,
          '',
          {
            maxPrice: input.maxPrice ?? null,
            minArea: input.minArea ?? null,
            parking: input.parking ?? 'todas',
            deliveryYear: input.deliveryYear ?? null,
            sortBy: input.sortBy ?? 'relevancia',
          },
        );
        expect(parsed.map((item) => item.slug)).toEqual(expected.map((item) => item.slug));
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns enriched buyer specifications and absolute URLs from get_launch_details', async () => {
    const injector = createTestInjector();
    const [, getLaunchDetailsTool] = createTerracoWebMcpTools();

    try {
      const primeViewSource = LANCAMENTOS.find((item) => item.slug === 'prime-view');
      const brumadinhoSource = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165');
      if (!primeViewSource || !brumadinhoSource) {
        throw new Error('Expected prime-view and brumadinho-165 fixtures');
      }

      const primeViewRaw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: 'prime-view' }),
      );
      const primeView = JSON.parse(primeViewRaw) as Record<string, unknown>;

      expect(primeView['slug']).toBe('prime-view');
      expect(primeView['estrutura']).toBe(primeViewSource.estrutura ?? null);
      expect(primeView['registro']).toBe(primeViewSource.registro ?? null);
      expect(primeView['entradaMinima']).toBe(primeViewSource.entradaMinima ?? null);
      expect(primeView['plantasObservacao']).toBe(primeViewSource.plantasObservacao ?? null);
      expect(primeView['entorno']).toEqual(primeViewSource.entorno ?? []);
      expect(primeView['pilares']).toEqual(primeViewSource.pilares ?? []);
      expect(primeView['whatsappUrl']).toBe(buildWhatsAppUrl(primeViewSource.whatsappMensagem));
      expect(primeView['url']).toBe(`${SITE_URL}/lancamentos/prime-view`);

      const primePlantas = primeView['plantas'] as { imagem: string }[];
      expect(primePlantas.length).toBeGreaterThan(0);
      expect(primePlantas.every((planta) => planta.imagem.startsWith(SITE_URL))).toBe(true);
      expect(primePlantas[0]?.imagem).toBe(
        toAbsoluteUrl(primeViewSource.plantas?.[0]?.imagem ?? ''),
      );

      if (primeViewSource.bookUrl) {
        expect(primeView['bookUrl']).toBe(toAbsoluteUrl(primeViewSource.bookUrl));
      }
      const primeDocs = primeView['plantasUrls'] as { url: string }[];
      if (primeViewSource.plantasUrls && primeViewSource.plantasUrls.length > 0) {
        expect(primeDocs[0]?.url).toBe(toAbsoluteUrl(primeViewSource.plantasUrls[0]?.url ?? ''));
      }

      const brumadinhoRaw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: 'brumadinho-165' }),
      );
      const brumadinho = JSON.parse(brumadinhoRaw) as Record<string, unknown>;

      expect(brumadinho['fluxoDireto']).toEqual(brumadinhoSource.fluxoDireto ?? null);
      expect(brumadinho['potencialLocacao']).toEqual(brumadinhoSource.potencialLocacao ?? null);
      expect(brumadinho['comparativoMercado']).toEqual(brumadinhoSource.comparativoMercado ?? []);
      expect(brumadinho['comparativoObservacao']).toBe(
        brumadinhoSource.comparativoObservacao ?? null,
      );
      expect(brumadinho['contextoBairro']).toEqual(brumadinhoSource.contextoBairro ?? null);
      expect(brumadinho['avisosLegais']).toEqual(brumadinhoSource.avisosLegais ?? []);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('preserves null and empty-array defaults for optional launch fields and errors on unknown slugs', async () => {
    const minimalLaunch: Lancamento = {
      slug: 'minimal-test',
      nome: 'Minimal Test',
      tagline: 'Empreendimento enxuto',
      bairro: 'Estoril',
      cidade: 'Belo Horizonte',
      uf: 'MG',
      endereco: 'Rua Teste, 100',
      badge: 'Lançamento',
      tags: ['2 quartos'],
      quartos: '2 quartos',
      metragem: '55 m²',
      tipologias: '2 quartos',
      vagas: '1 vaga',
      resumo: 'Resumo enxuto.',
      corCapa: 'moss',
      diferenciais: ['Lazer completo'],
      whatsappMensagem: '',
      imagem: '/images/minimal.webp',
      imagemWidth: 800,
      imagemHeight: 600,
      imagemAlt: 'Minimal',
    };
    const injector = createTestInjector([minimalLaunch]);
    const [, getLaunchDetailsTool] = createTerracoWebMcpTools();

    try {
      const raw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: 'minimal-test' }),
      );
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      expect(parsed['estrutura']).toBeNull();
      expect(parsed['registro']).toBeNull();
      expect(parsed['entradaMinima']).toBeNull();
      expect(parsed['plantas']).toEqual([]);
      expect(parsed['plantasObservacao']).toBeNull();
      expect(parsed['fluxoDireto']).toBeNull();
      expect(parsed['entorno']).toEqual([]);
      expect(parsed['pilares']).toEqual([]);
      expect(parsed['potencialLocacao']).toBeNull();
      expect(parsed['comparativoMercado']).toEqual([]);
      expect(parsed['comparativoObservacao']).toBeNull();
      expect(parsed['contextoBairro']).toBeNull();
      expect(parsed['avisosLegais']).toEqual([]);
      expect(parsed['bookUrl']).toBeNull();
      expect(parsed['plantasUrls']).toEqual([]);
      expect(parsed['whatsappUrl']).toBeNull();

      const unknownRaw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: 'nao-existe' }),
      );
      expect(JSON.parse(unknownRaw)).toEqual({ error: 'Lançamento não encontrado: nao-existe' });

      const blankRaw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: '   ' }),
      );
      expect(JSON.parse(blankRaw)).toEqual({ error: 'Lançamento não encontrado: ' });
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns enriched neighborhood summaries from list_neighborhoods', async () => {
    const injector = createTestInjector();
    const [, , listNeighborhoodsTool] = createTerracoWebMcpTools();

    try {
      const raw = await runInInjectionContext(injector, () => listNeighborhoodsTool.execute());
      const parsed = JSON.parse(raw) as {
        slug: string;
        nome: string;
        regiao: string;
        cidade: string;
        resumo: string;
        mobilidade: string;
        matchBairros: string[];
        nearbyBairros: string[];
        url: string;
      }[];

      expect(parsed).toHaveLength(BAIRROS_BH.length);

      const estoril = parsed.find((b) => b.slug === 'estoril');
      const buritis = parsed.find((b) => b.slug === 'buritis');
      const estorilSource = BAIRROS_BH.find((b) => b.slug === 'estoril');
      const buritisSource = BAIRROS_BH.find((b) => b.slug === 'buritis');

      expect(estoril).toEqual({
        slug: 'estoril',
        nome: estorilSource?.nome,
        regiao: estorilSource?.regiao,
        cidade: estorilSource?.cidade,
        resumo: estorilSource?.resumo,
        mobilidade: estorilSource?.mobilidade,
        matchBairros: estorilSource?.matchBairros,
        nearbyBairros: [],
        url: `${SITE_URL}/bairros/estoril`,
      });
      expect(buritis?.nearbyBairros).toEqual(buritisSource?.nearbyBairros ?? []);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns full neighborhood guides from get_neighborhood_details and errors on unknown slugs', async () => {
    const injector = createTestInjector();
    const [, , , getNeighborhoodDetailsTool] = createTerracoWebMcpTools();

    try {
      const estorilSource = BAIRROS_BH.find((b) => b.slug === 'estoril');
      if (!estorilSource) {
        throw new Error('Expected estoril fixture');
      }

      const raw = await runInInjectionContext(injector, () =>
        getNeighborhoodDetailsTool.execute({ slug: 'estoril' }),
      );
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      expect(parsed).toEqual({
        slug: estorilSource.slug,
        nome: estorilSource.nome,
        regiao: estorilSource.regiao,
        cidade: estorilSource.cidade,
        uf: estorilSource.uf,
        resumo: estorilSource.resumo,
        mobilidade: estorilSource.mobilidade,
        servicos: estorilSource.servicos,
        perfilImoveis: estorilSource.perfilImoveis,
        matchBairros: estorilSource.matchBairros,
        nearbyBairros: estorilSource.nearbyBairros ?? [],
        faqs: estorilSource.faqs,
        url: `${SITE_URL}/bairros/estoril`,
      });

      const unknownRaw = await runInInjectionContext(injector, () =>
        getNeighborhoodDetailsTool.execute({ slug: 'bairro-inexistente' }),
      );
      expect(JSON.parse(unknownRaw)).toEqual({
        error: 'Bairro não encontrado: bairro-inexistente',
      });

      const blankRaw = await runInInjectionContext(injector, () =>
        getNeighborhoodDetailsTool.execute({ slug: '' }),
      );
      expect(JSON.parse(blankRaw)).toEqual({ error: 'Bairro não encontrado: ' });
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });
});
