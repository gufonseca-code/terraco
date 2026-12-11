import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { calculateBankFinancing } from '../components/launches/launch-bank-financing.calculations';
import {
  calculateDirectFlow,
  calculateShortStayRental,
} from '../components/launches/launch-simulator.calculations';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { BairrosService, SERVER_BAIRROS_READER } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS } from './lancamentos.data';
import {
  type Lancamento,
  buildWhatsAppUrl,
  resolveLancamentoMaxPrice,
  resolveParkingInfo,
} from './lancamentos.helpers';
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

function createTestInjector(
  launches: readonly Lancamento[] = LANCAMENTOS,
  bairros: readonly BairroGuide[] = BAIRROS_BH,
): Injector {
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
          loadList: vi.fn().mockResolvedValue([...bairros]),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) => bairros.find((item) => item.slug === slug)),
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
  it('exports a single typed registry matching all 7 imperatively registered WebMCP tools', () => {
    const tools = createTerracoWebMcpTools();
    const registeredNames = tools.map((tool) => tool.name);

    expect(registeredNames).toHaveLength(7);
    expect(registeredNames).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(registeredNames).toEqual([
      ...WEBMCP_LAUNCH_CAPABILITIES,
      ...WEBMCP_NEIGHBORHOOD_CAPABILITIES,
    ]);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.compareLaunches);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.simulateBankFinancing);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.simulatePaymentFlow);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.getNeighborhoodDetails);
    expect(registeredNames).not.toContain('filter_launches');
    expect(registeredNames).not.toContain('search_launches');
    expect(tools.every((tool) => tool.annotations.readOnlyHint === true)).toBe(true);
  });

  it('returns matching enriched launches from list_launches for all four active Belo Horizonte neighborhoods', async () => {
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
        const parsed = JSON.parse(raw) as Record<string, unknown>[];
        expect(parsed.map((item) => item['slug'])).toEqual([expectedSlug]);

        const source = LANCAMENTOS.find((item) => item.slug === expectedSlug);
        if (!source) {
          throw new Error(`Expected fixture for ${expectedSlug}`);
        }

        const first = parsed[0];
        expect(first?.['url']).toContain(`/lancamentos/${expectedSlug}`);
        expect(first?.['construtora']).toBe(source.construtora ?? null);
        expect(first?.['tipologias']).toBe(source.tipologias);
        expect(first?.['resumo']).toBe(source.resumo);
        expect(first?.['geo']).toEqual(source.geo ?? null);
        expect(first?.['parkingPolicy']).toBe(resolveParkingInfo(source).policy);
        expect(first?.['precoMaximo']).toBe(resolveLancamentoMaxPrice(source) ?? null);
        expect(first?.['imagem']).toBe(toAbsoluteUrl(source.imagem));
        expect(first?.['updatedAt']).toBe(source.updatedAt ?? null);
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

  it('returns enriched buyer specifications, faqs, geo, visita, media, and absolute URLs from get_launch_details', async () => {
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
      expect(primeView['resumo']).toBe(primeViewSource.resumo);
      expect(primeView['geo']).toEqual(primeViewSource.geo ?? null);
      expect(primeView['visita']).toEqual(primeViewSource.visita ?? null);
      expect(primeView['parkingPolicy']).toBe(resolveParkingInfo(primeViewSource).policy);
      expect(primeView['precoMaximo']).toBe(resolveLancamentoMaxPrice(primeViewSource) ?? null);
      expect(primeView['imagem']).toBe(toAbsoluteUrl(primeViewSource.imagem));
      expect(primeView['updatedAt']).toBe(primeViewSource.updatedAt ?? null);
      expect(primeView['faqs']).toEqual(primeViewSource.faqs ?? []);
      expect(primeView['estrutura']).toBe(primeViewSource.estrutura ?? null);
      expect(primeView['registro']).toBe(primeViewSource.registro ?? null);
      expect(primeView['entradaMinima']).toBe(primeViewSource.entradaMinima ?? null);
      expect(primeView['plantasObservacao']).toBe(primeViewSource.plantasObservacao ?? null);
      expect(primeView['entorno']).toEqual(primeViewSource.entorno ?? []);
      expect(primeView['pilares']).toEqual(primeViewSource.pilares ?? []);
      expect(primeView['whatsappUrl']).toBe(buildWhatsAppUrl(primeViewSource.whatsappMensagem));
      expect(primeView['url']).toBe(`${SITE_URL}/lancamentos/prime-view`);

      const primeGaleria = primeView['galeria'] as { url: string }[];
      expect(primeGaleria.length).toBeGreaterThan(0);
      expect(primeGaleria.every((media) => media.url.startsWith(SITE_URL))).toBe(true);
      expect(primeGaleria[0]?.url).toBe(toAbsoluteUrl(primeViewSource.galeria?.[0]?.url ?? ''));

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
      expect(brumadinho['precoMaximo']).toBe(brumadinhoSource.fluxoDireto?.valorMaximo ?? null);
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

  it('preserves null and empty-array defaults for optional launch fields in list_launches and get_launch_details', async () => {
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
    const [listLaunchesTool, getLaunchDetailsTool] = createTerracoWebMcpTools();

    try {
      const listRaw = await runInInjectionContext(injector, () => listLaunchesTool.execute());
      const [listed] = JSON.parse(listRaw) as Record<string, unknown>[];
      expect(listed?.['construtora']).toBeNull();
      expect(listed?.['geo']).toBeNull();
      expect(listed?.['parkingPolicy']).toBe('included');
      expect(listed?.['precoMaximo']).toBeNull();
      expect(listed?.['imagem']).toBe(`${SITE_URL}/images/minimal.webp`);
      expect(listed?.['updatedAt']).toBeNull();

      const raw = await runInInjectionContext(injector, () =>
        getLaunchDetailsTool.execute({ slug: 'minimal-test' }),
      );
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      expect(parsed['geo']).toBeNull();
      expect(parsed['visita']).toBeNull();
      expect(parsed['parkingPolicy']).toBe('included');
      expect(parsed['precoMaximo']).toBeNull();
      expect(parsed['imagem']).toBe(`${SITE_URL}/images/minimal.webp`);
      expect(parsed['galeria']).toEqual([]);
      expect(parsed['faqs']).toEqual([]);
      expect(parsed['updatedAt']).toBeNull();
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

  it('compares 2 to 4 launches via compare_launches, reports missing slugs, and rejects invalid inputs', async () => {
    const injector = createTestInjector();
    const [, , compareLaunchesTool] = createTerracoWebMcpTools();
    const lancamentosService = injector.get(LancamentosService);
    const loadBySlugsSpy = vi.spyOn(lancamentosService, 'loadBySlugs');

    try {
      const raw = await runInInjectionContext(injector, () =>
        compareLaunchesTool.execute({
          slugs: ['upside-square', 'prime-view', 'nao-existe'],
        }),
      );
      const parsed = JSON.parse(raw) as {
        requestedSlugs: string[];
        missingSlugs: string[];
        comparisonUrl: string | null;
        launches: Record<string, unknown>[];
      };

      expect(loadBySlugsSpy).toHaveBeenCalledTimes(1);
      expect(loadBySlugsSpy).toHaveBeenCalledWith(['upside-square', 'prime-view', 'nao-existe']);
      expect(parsed.requestedSlugs).toEqual(['upside-square', 'prime-view', 'nao-existe']);
      expect(parsed.missingSlugs).toEqual(['nao-existe']);
      expect(parsed.comparisonUrl).toBe(`${SITE_URL}/comparar?comparar=upside-square,prime-view`);
      expect(parsed.launches.map((item) => item['slug'])).toEqual(['upside-square', 'prime-view']);
      expect(parsed.launches[0]?.['parkingPolicy']).toBe(
        resolveParkingInfo(LANCAMENTOS.find((l) => l.slug === 'upside-square')!).policy,
      );
      expect(parsed.launches[1]?.['precoMaximo']).toBe(
        resolveLancamentoMaxPrice(LANCAMENTOS.find((l) => l.slug === 'prime-view')!) ?? null,
      );
      expect(String(parsed.launches[0]?.['imagem'])).toMatch(/^https?:\/\//);

      const invalidCases = [
        undefined,
        {},
        { slugs: [] },
        { slugs: ['prime-view'] },
        { slugs: ['prime-view', 'prime-view'] },
        { slugs: ['a', 'b', 'c', 'd', 'e'] },
        { slugs: ['prime-view', 123] },
      ];
      for (const invalidInput of invalidCases) {
        const errRaw = await runInInjectionContext(injector, () =>
          compareLaunchesTool.execute(invalidInput),
        );
        const errParsed = JSON.parse(errRaw) as { error?: string };
        expect(typeof errParsed.error).toBe('string');
        expect(errParsed.error?.length).toBeGreaterThan(0);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('simulates SAC and Price bank financing identically to calculateBankFinancing and validates inputs', async () => {
    const injector = createTestInjector();
    const [, , , simulateBankFinancingTool] = createTerracoWebMcpTools();

    try {
      const primeViewSource = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

      const sacRaw = await runInInjectionContext(injector, () =>
        simulateBankFinancingTool.execute({
          slug: 'prime-view',
          downPaymentPercent: 20,
          fgtsAmount: 30_000,
          termYears: 30,
          amortizationSystem: 'sac',
          annualInterestRate: 0.0999,
        }),
      );
      const sacParsed = JSON.parse(sacRaw) as {
        launch: { slug: string; nome: string; bairro: string; url: string } | null;
        result: ReturnType<typeof calculateBankFinancing>;
      };

      expect(sacParsed.launch).toEqual({
        slug: 'prime-view',
        nome: primeViewSource.nome,
        bairro: primeViewSource.bairro,
        url: `${SITE_URL}/lancamentos/prime-view`,
      });
      expect(sacParsed.result).toEqual(
        calculateBankFinancing({
          propertyValue: primeViewSource.precoAPartirDe!,
          downPaymentPercent: 20,
          fgtsAmount: 30_000,
          termYears: 30,
          amortizationSystem: 'sac',
          annualInterestRate: 0.0999,
        }),
      );

      const priceRaw = await runInInjectionContext(injector, () =>
        simulateBankFinancingTool.execute({
          propertyValue: 550_000,
          downPaymentPercent: 25,
          fgtsAmount: 0,
          termYears: 20,
          amortizationSystem: 'price',
          annualInterestRate: 0.1099,
        }),
      );
      const priceParsed = JSON.parse(priceRaw) as {
        launch: null;
        result: ReturnType<typeof calculateBankFinancing>;
      };

      expect(priceParsed.launch).toBeNull();
      expect(priceParsed.result).toEqual(
        calculateBankFinancing({
          propertyValue: 550_000,
          downPaymentPercent: 25,
          fgtsAmount: 0,
          termYears: 20,
          amortizationSystem: 'price',
          annualInterestRate: 0.1099,
        }),
      );

      const invalidCases = [
        undefined,
        {},
        { slug: 'nao-existe' },
        { propertyValue: -100 },
        { propertyValue: 500_000, downPaymentPercent: 120 },
        { propertyValue: 500_000, fgtsAmount: -1 },
        { propertyValue: 500_000, termYears: 0 },
        { propertyValue: 500_000, amortizationSystem: 'invalid' },
        { propertyValue: 500_000, annualInterestRate: -0.05 },
      ];
      for (const invalidInput of invalidCases) {
        const errRaw = await runInInjectionContext(injector, () =>
          simulateBankFinancingTool.execute(invalidInput),
        );
        const errParsed = JSON.parse(errRaw) as { error?: string };
        expect(typeof errParsed.error).toBe('string');
        expect(errParsed.error?.length).toBeGreaterThan(0);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('simulates direct payment flow and short-stay rental identically to launch-simulator calculations and errors when unavailable', async () => {
    const minimalLaunch: Lancamento = {
      slug: 'sem-simulador',
      nome: 'Sem Simulador',
      tagline: 'Sem fluxo direto',
      bairro: 'Estoril',
      cidade: 'Belo Horizonte',
      uf: 'MG',
      endereco: 'Rua Teste, 200',
      badge: 'Lançamento',
      tags: ['2 quartos'],
      quartos: '2 quartos',
      metragem: '55 m²',
      tipologias: '2 quartos',
      vagas: '1 vaga',
      resumo: 'Resumo.',
      corCapa: 'moss',
      diferenciais: ['Lazer'],
      whatsappMensagem: '',
      imagem: '/images/minimal.webp',
      imagemWidth: 800,
      imagemHeight: 600,
      imagemAlt: 'Minimal',
    };
    const injector = createTestInjector([...LANCAMENTOS, minimalLaunch]);
    const [, , , , simulatePaymentFlowTool] = createTerracoWebMcpTools();

    try {
      const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;

      const directRaw = await runInInjectionContext(injector, () =>
        simulatePaymentFlowTool.execute({
          slug: 'brumadinho-165',
          mode: 'direct',
          propertyValue: 300_000,
          planType: 'hybrid',
          termMonths: 36,
          inccRate: 0.06,
        }),
      );
      const directParsed = JSON.parse(directRaw) as {
        mode: string;
        result: ReturnType<typeof calculateDirectFlow>;
      };

      expect(directParsed.mode).toBe('direct');
      expect(directParsed.result).toEqual(
        calculateDirectFlow({
          propertyValue: 300_000,
          planType: 'hybrid',
          termMonths: 36,
          inccRate: 0.06,
          config: brumadinho.fluxoDireto!,
        }),
      );

      const rentalRaw = await runInInjectionContext(injector, () =>
        simulatePaymentFlowTool.execute({
          slug: 'brumadinho-165',
          mode: 'rental',
          acquisitionValue: 320_000,
          adr: 240,
          occupancyPct: 70,
          opexPct: 25,
          daysPerMonth: 30,
        }),
      );
      const rentalParsed = JSON.parse(rentalRaw) as {
        mode: string;
        longTermOptions: unknown[];
        result: ReturnType<typeof calculateShortStayRental>;
      };

      expect(rentalParsed.mode).toBe('rental');
      expect(rentalParsed.longTermOptions).toEqual(brumadinho.potencialLocacao?.longaDuracao);
      expect(rentalParsed.result).toEqual(
        calculateShortStayRental({
          acquisitionValue: 320_000,
          adr: 240,
          occupancyPct: 70,
          opexPct: 25,
          daysPerMonth: 30,
        }),
      );

      // Missing fluxoDireto
      const missingDirectRaw = await runInInjectionContext(injector, () =>
        simulatePaymentFlowTool.execute({ slug: 'sem-simulador', mode: 'direct' }),
      );
      expect(JSON.parse(missingDirectRaw)).toEqual({
        error: 'Fluxo direto não disponível para o lançamento: sem-simulador',
      });

      // Missing potencialLocacao (prime-view has no rental study)
      const missingRentalRaw = await runInInjectionContext(injector, () =>
        simulatePaymentFlowTool.execute({ slug: 'prime-view', mode: 'rental' }),
      );
      expect(JSON.parse(missingRentalRaw)).toEqual({
        error: 'Estudo de locação curta duração não disponível para o lançamento: prime-view',
      });

      // Invalid inputs
      const invalidCases = [
        undefined,
        { slug: '', mode: 'direct' },
        { slug: 'nao-existe', mode: 'direct' },
        { slug: 'brumadinho-165', mode: 'invalid' },
        { slug: 'prime-view', mode: 'direct', planType: 'equal' },
        { slug: 'brumadinho-165', mode: 'direct', propertyValue: -10 },
        { slug: 'brumadinho-165', mode: 'rental', occupancyPct: 120 },
      ];
      for (const invalidInput of invalidCases) {
        const errRaw = await runInInjectionContext(injector, () =>
          simulatePaymentFlowTool.execute(invalidInput),
        );
        const errParsed = JSON.parse(errRaw) as { error?: string };
        expect(typeof errParsed.error).toBe('string');
        expect(errParsed.error?.length).toBeGreaterThan(0);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns enriched neighborhood summaries with geo, absolute media, updatedAt, and activeLaunchSlugs from list_neighborhoods', async () => {
    const injector = createTestInjector();
    const [, , , , , listNeighborhoodsTool] = createTerracoWebMcpTools();

    try {
      const raw = await runInInjectionContext(injector, () => listNeighborhoodsTool.execute());
      const parsed = JSON.parse(raw) as Record<string, unknown>[];

      expect(parsed).toHaveLength(BAIRROS_BH.length);

      const estoril = parsed.find((b) => b['slug'] === 'estoril');
      const buritis = parsed.find((b) => b['slug'] === 'buritis');
      const estorilSource = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
      const buritisSource = BAIRROS_BH.find((b) => b.slug === 'buritis')!;

      expect(estoril).toEqual({
        slug: 'estoril',
        nome: estorilSource.nome,
        regiao: estorilSource.regiao,
        cidade: estorilSource.cidade,
        geo: estorilSource.geo ?? null,
        resumo: estorilSource.resumo,
        mobilidade: estorilSource.mobilidade,
        matchBairros: estorilSource.matchBairros,
        nearbyBairros: [],
        media: estorilSource.media
          ? {
              ...estorilSource.media,
              url: toAbsoluteUrl(estorilSource.media.url),
              ...(estorilSource.media.ogImage
                ? { ogImage: toAbsoluteUrl(estorilSource.media.ogImage) }
                : {}),
            }
          : null,
        activeLaunchSlugs: ['prime-view'],
        updatedAt: estorilSource.updatedAt ?? null,
        url: `${SITE_URL}/bairros/estoril`,
      });
      expect(buritis?.['nearbyBairros']).toEqual(buritisSource.nearbyBairros ?? []);
      expect(buritis?.['activeLaunchSlugs']).toEqual([]);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns full neighborhood guides with geo, absolute media, updatedAt, and activeLaunchSlugs from get_neighborhood_details', async () => {
    const injector = createTestInjector();
    const [, , , , , , getNeighborhoodDetailsTool] = createTerracoWebMcpTools();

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
        geo: estorilSource.geo ?? null,
        resumo: estorilSource.resumo,
        mobilidade: estorilSource.mobilidade,
        servicos: estorilSource.servicos,
        perfilImoveis: estorilSource.perfilImoveis,
        matchBairros: estorilSource.matchBairros,
        nearbyBairros: estorilSource.nearbyBairros ?? [],
        media: estorilSource.media
          ? {
              ...estorilSource.media,
              url: toAbsoluteUrl(estorilSource.media.url),
              ...(estorilSource.media.ogImage
                ? { ogImage: toAbsoluteUrl(estorilSource.media.ogImage) }
                : {}),
            }
          : null,
        activeLaunchSlugs: ['prime-view'],
        faqs: estorilSource.faqs,
        updatedAt: estorilSource.updatedAt ?? null,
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
