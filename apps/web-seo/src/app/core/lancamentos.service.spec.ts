import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PLATFORM_ID,
  TransferState,
  makeStateKey,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS } from './lancamentos.data';
import {
  type Lancamento,
  type LancamentoComparison,
  type LancamentoSummary,
  MAX_COMPARISON_HIGHLIGHTS,
  MAX_COMPARISON_SPECIAL_CONDITIONS,
  expandRegiaoKeywords,
  expandTipologiaKeywords,
  filterLancamentos,
  toLancamentoComparison,
  toLancamentoSummary,
} from './lancamentos.helpers';
import {
  LancamentosService,
  SERVER_LAUNCHES_READER,
  type ServerLaunchesReader,
  normalizeLancamento,
} from './lancamentos.service';

const LAUNCHES_LIST_KEY = makeStateKey<LancamentoSummary[]>('terraco:firestore:launches:list');

const SAMPLE_FULL_LAUNCH: Lancamento = {
  slug: 'prime-view',
  nome: 'Prime View',
  construtora: 'Novolar',
  tagline: 'Vista panorâmica no Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua Teste, 100',
  badge: 'Lançamento',
  tags: ['Estoril', '2 quartos'],
  quartos: '1 e 2 quartos',
  metragem: '49 a 103 m²',
  tipologias: 'Tipo, Garden e Cobertura',
  vagas: '1 e 2 vagas',
  precoAPartirDe: 484676,
  entrega: 'abril/2028',
  resumo: 'Resumo do lançamento',
  corCapa: 'moss',
  imagem: '/images/lancamentos/prime-view/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Prime View',
  diferenciais: ['Lazer completo entregue decorado'],
  condicoesEspeciais: ['Repasse Caixa e entrada parcelada'],
  pilares: [{ id: 'lazer', label: 'Lazer', itens: ['Piscina'] }],
  galeria: [{ url: '/images/lancamentos/prime-view/piscina.webp', alt: 'Piscina' }],
  plantas: [
    {
      id: 'tipo',
      titulo: 'Planta tipo',
      categoria: 'Tipo',
      metragem: '49 m²',
      quartos: '2 quartos',
      banhos: '2 banhos',
      imagem: '/images/lancamentos/prime-view/planta.webp',
      width: 800,
      height: 600,
      alt: 'Planta',
    },
  ],
  fluxoDireto: {
    modelo: 'Fluxo direto',
    valorPadrao: 484676,
    valorMinimo: 450000,
    valorMaximo: 700000,
    passo: 10000,
    sinalPercentual: 8,
    sinalParcelas: 1,
    prazosMeses: [36],
    planoHibridoMensalPercentual: 1,
    planoHibridoAnualPercentual: 5,
    planoHibridoAnuaisMeses: [12, 24],
    planoHibridoChavesPercentual: 20,
    inccSimuladoAnual: 5,
    observacao: 'Simulação',
  },
  potencialLocacao: {
    longaDuracao: [{ configuracao: '2 quartos', mensalBruto: 3500, anualBruto: 42000 }],
    avisoConformidade: 'Estimativa',
  },
  comparativoMercado: [
    {
      nome: 'Prime View',
      bairro: 'Estoril',
      areaReferencia: '49 m²',
      precoMetroQuadrado: 'R$ 9.800',
    },
  ],
  whatsappMensagem: 'Olá',
  published: true,
  order: 0,
};

describe('LancamentosService', () => {
  let service: LancamentosService;
  let transferState: TransferState;
  let getFirestoreMock: ReturnType<typeof vi.fn>;
  let serverReaderMock: {
    loadList: ReturnType<typeof vi.fn>;
    loadBySlug: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    getFirestoreMock = vi.fn().mockResolvedValue(null);
    serverReaderMock = {
      loadList: vi.fn().mockResolvedValue([]),
      loadBySlug: vi.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: FirebaseService, useValue: { getFirestore: getFirestoreMock } },
        {
          provide: SERVER_LAUNCHES_READER,
          useValue: serverReaderMock as unknown as ServerLaunchesReader,
        },
      ],
    });

    service = TestBed.inject(LancamentosService);
    transferState = TestBed.inject(TransferState);
  });

  it('rejects malformed slugs without querying serverReader or Firestore', async () => {
    const invalidSlugs = [
      '',
      'prime-view/internal/canary-doc',
      'prime-view%2Finternal%2Fcanary-doc',
      '.',
      '..',
      ' prime-view',
      'prime-view ',
      'prime view',
      'prime_view',
    ];

    for (const slug of invalidSlugs) {
      await expect(service.loadBySlug(slug)).resolves.toBeUndefined();
      expect(service.getBySlug(slug)).toBeUndefined();
    }

    expect(serverReaderMock.loadBySlug).not.toHaveBeenCalled();
    expect(getFirestoreMock).not.toHaveBeenCalled();
  });

  it('resolves valid slugs case-insensitively via serverReader', async () => {
    serverReaderMock.loadBySlug.mockResolvedValueOnce(SAMPLE_FULL_LAUNCH);

    const result = await service.loadBySlug('Prime-View');

    expect(serverReaderMock.loadBySlug).toHaveBeenCalledWith('prime-view');
    expect(result?.slug).toBe('prime-view');
  });

  it('serializes only summary fields into TransferState on list load and strips detail-only keys', async () => {
    serverReaderMock.loadList.mockResolvedValueOnce([SAMPLE_FULL_LAUNCH]);

    const list = await service.loadLancamentos();
    expect(list).toHaveLength(1);

    const stored = transferState.get(LAUNCHES_LIST_KEY, []);
    expect(stored).toHaveLength(1);

    const serialized = stored[0] as unknown as Record<string, unknown>;
    for (const forbiddenKey of [
      'pilares',
      'galeria',
      'plantas',
      'fluxoDireto',
      'potencialLocacao',
      'comparativoMercado',
      'diferenciais',
      'condicoesEspeciais',
    ]) {
      expect(forbiddenKey in serialized).toBe(false);
    }

    expect(serialized['slug']).toBe('prime-view');
    expect(serialized['searchTokens']).toContain('repasse caixa');
    expect(serialized['parkingPolicy']).toBe('included');
    expect(serialized['maxIncludedParkingSpots']).toBe(2);
    expect(serialized['precoMaximo']).toBe(700000);
    expect(serialized['specBands']).toEqual([{ minArea: 49, maxArea: 49 }]);
  });

  it('keeps list hydration decoupled from detailCache so loadBySlug fetches full detail records', async () => {
    serverReaderMock.loadList.mockResolvedValueOnce([SAMPLE_FULL_LAUNCH]);
    serverReaderMock.loadBySlug.mockResolvedValueOnce(SAMPLE_FULL_LAUNCH);

    await service.loadLancamentos();
    expect(service.getBySlug('prime-view')).toBeUndefined();

    const detail = await service.loadBySlug('prime-view');
    expect(serverReaderMock.loadBySlug).toHaveBeenCalledWith('prime-view');
    expect(detail?.pilares).toHaveLength(1);
    expect(detail?.galeria).toHaveLength(1);
    expect(detail?.plantas).toHaveLength(1);
    expect(detail?.fluxoDireto?.modelo).toBe('Fluxo direto');
    expect(service.getBySlug('prime-view')?.pilares).toHaveLength(1);
  });

  it('hydrates summary list from TransferState on browser with 0 Firestore reads', async () => {
    TestBed.resetTestingModule();
    const browserTransferState = new TransferState();
    browserTransferState.set(LAUNCHES_LIST_KEY, [toLancamentoSummary(SAMPLE_FULL_LAUNCH)]);
    const browserFirestoreMock = vi.fn().mockResolvedValue(null);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: browserTransferState },
        { provide: FirebaseService, useValue: { getFirestore: browserFirestoreMock } },
      ],
    });

    const browserService = TestBed.inject(LancamentosService);
    const items = await browserService.loadLancamentos();

    expect(items).toHaveLength(1);
    expect(items[0]?.slug).toBe('prime-view');
    expect(browserFirestoreMock).not.toHaveBeenCalled();
    expect(browserService.getBySlug('prime-view')).toBeUndefined();
  });

  it('resolves bundled slug on browser via static fallback with 0 calls to FirebaseService.getFirestore()', async () => {
    TestBed.resetTestingModule();
    const browserFirestoreMock = vi.fn().mockResolvedValue(null);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: FirebaseService, useValue: { getFirestore: browserFirestoreMock } },
      ],
    });

    const browserService = TestBed.inject(LancamentosService);
    const detail = await browserService.loadBySlug('prime-view');

    expect(detail?.slug).toBe('prime-view');
    expect(detail?.diferenciais.length).toBeGreaterThan(0);
    expect(browserService.getBySlug('prime-view')?.slug).toBe('prime-view');
    expect(browserFirestoreMock).not.toHaveBeenCalled();
    expect(browserService.isLoadingDetail()).toBe(false);
  });

  it('falls back to Firestore for unknown browser slug and sets isLoadingDetail() synchronously while pending', async () => {
    TestBed.resetTestingModule();
    let resolveFirestore!: (value: null) => void;
    const firestorePromise = new Promise<null>((resolve) => {
      resolveFirestore = resolve;
    });
    const browserFirestoreMock = vi.fn().mockReturnValue(firestorePromise);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: FirebaseService, useValue: { getFirestore: browserFirestoreMock } },
      ],
    });

    const browserService = TestBed.inject(LancamentosService);
    expect(browserService.isLoadingDetail()).toBe(false);

    const pending = browserService.loadBySlug('dynamic-unknown-slug');
    expect(browserService.isLoadingDetail()).toBe(true);

    // Wait a tick for static fallback import to finish and trigger getFirestore()
    await Promise.resolve();
    await vi.waitFor(() => {
      expect(browserFirestoreMock).toHaveBeenCalledTimes(1);
    });
    expect(browserService.isLoadingDetail()).toBe(true);

    resolveFirestore(null);
    await expect(pending).resolves.toBeUndefined();
    expect(browserService.isLoadingDetail()).toBe(false);
  });

  it('does not statically import LANCAMENTOS in lancamentos.service.ts', () => {
    const source = readFileSync(resolve(import.meta.dirname, 'lancamentos.service.ts'), 'utf8');
    expect(source).not.toMatch(/import\s+[\s\S]*?from\s+['"]\.\/lancamentos\.data['"]/);
  });

  describe('normalizeLancamento', () => {
    it('safely filters malformed arrays and rejects invalid nested objects', () => {
      const normalized = normalizeLancamento('prime-view', {
        slug: 'prime-view',
        nome: 'Prime View',
        tags: ['Estoril', '', null, 42, { bad: true }],
        diferenciais: ['Piscina', 123, null],
        condicoesEspeciais: ['Entrada parcelada', false],
        avisosLegais: ['Aviso 1', undefined, {}],
        pilares: [
          { id: 'lazer', label: 'Lazer', itens: ['Piscina'] },
          { id: 'invalid-id', label: 'Invalid', itens: ['X'] },
          { id: 'seguranca', label: 'Segurança', itens: [123] },
          'not-an-object',
        ],
        entorno: [
          { local: 'Parque', tempo: '5 min', modo: 'a-pe' },
          { local: 'Bad Modo', tempo: '2 min', modo: 'aviao' },
          { local: '', tempo: '2 min' },
        ],
        galeria: [
          { url: '/img/ok.webp', alt: 'OK', width: 800, height: 600 },
          { url: '', alt: 'Missing URL' },
          { url: '/img/bad-width.webp', alt: 'Bad Width', width: '800' },
        ],
        plantas: [
          {
            id: 'tipo',
            titulo: 'Tipo',
            categoria: 'Tipo',
            metragem: '50 m²',
            quartos: '2',
            banhos: '2',
            imagem: '/img/planta.webp',
            width: 800,
            height: 600,
            alt: 'Planta',
          },
          { id: 'broken', titulo: 'Broken' },
        ],
        plantasUrls: [
          { titulo: 'Book PDF', url: 'https://example.com/book.pdf' },
          { titulo: 'Broken', url: '' },
        ],
        comparativoMercado: [
          {
            nome: 'Concorrente',
            bairro: 'Estoril',
            areaReferencia: '50 m²',
            precoMetroQuadrado: 'R$ 10.000',
          },
          { nome: 'Broken' },
        ],
        fluxoDireto: { modelo: 'Incomplete' },
        potencialLocacao: { longaDuracao: [{ configuracao: 'Bad', mensalBruto: 'nan' }] },
        contextoBairro: { titulo: 'Estoril', fonte: 'Fonte', indicadores: [null] },
      });

      expect(normalized.tags).toEqual(['Estoril']);
      expect(normalized.diferenciais).toEqual(['Piscina']);
      expect(normalized.condicoesEspeciais).toEqual(['Entrada parcelada']);
      expect(normalized.avisosLegais).toEqual(['Aviso 1']);
      expect(normalized.pilares).toEqual([{ id: 'lazer', label: 'Lazer', itens: ['Piscina'] }]);
      expect(normalized.entorno).toEqual([{ local: 'Parque', tempo: '5 min', modo: 'a-pe' }]);
      expect(normalized.galeria).toEqual([
        { url: '/img/ok.webp', alt: 'OK', width: 800, height: 600 },
      ]);
      expect(normalized.plantas).toHaveLength(1);
      expect(normalized.plantasUrls).toEqual([
        { titulo: 'Book PDF', url: 'https://example.com/book.pdf' },
      ]);
      expect(normalized.comparativoMercado).toHaveLength(1);
      expect(normalized.fluxoDireto).toBeUndefined();
      expect(normalized.potencialLocacao).toBeUndefined();
      expect(normalized.contextoBairro).toBeUndefined();
    });

    it('preserves positive finite precoMaximo and omits invalid values', () => {
      const withCeiling = normalizeLancamento('horizon', {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'horizon',
        precoMaximo: 766440,
      });
      expect(withCeiling.precoMaximo).toBe(766440);
      expect(toLancamentoSummary(withCeiling).precoMaximo).toBe(766440);

      const withInvalidCeiling = normalizeLancamento('invalid-ceiling', {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'invalid-ceiling',
        precoMaximo: -100,
        fluxoDireto: undefined,
      });
      expect(withInvalidCeiling.precoMaximo).toBeUndefined();
      expect(toLancamentoSummary(withInvalidCeiling).precoMaximo).toBeUndefined();
    });

    it('preserves all valid nested objects across bundled LANCAMENTOS records', () => {
      for (const launch of LANCAMENTOS) {
        const normalized = normalizeLancamento(
          launch.slug,
          launch as unknown as Record<string, unknown>,
        );
        expect(normalized.slug).toBe(launch.slug);
        expect(normalized.parkingPolicy).toBe(launch.parkingPolicy);
        expect(normalized.maxIncludedParkingSpots).toBe(launch.maxIncludedParkingSpots);
        expect(normalized.pilares?.length ?? 0).toBe(launch.pilares?.length ?? 0);
        expect(normalized.entorno?.length ?? 0).toBe(launch.entorno?.length ?? 0);
        expect(normalized.galeria?.length ?? 0).toBe(launch.galeria?.length ?? 0);
        expect(normalized.plantas?.length ?? 0).toBe(launch.plantas?.length ?? 0);
        expect(normalized.comparativoMercado?.length ?? 0).toBe(
          launch.comparativoMercado?.length ?? 0,
        );
        expect(Boolean(normalized.fluxoDireto)).toBe(Boolean(launch.fluxoDireto));
        expect(Boolean(normalized.potencialLocacao)).toBe(Boolean(launch.potencialLocacao));
        expect(Boolean(normalized.contextoBairro)).toBe(Boolean(launch.contextoBairro));
      }
    });

    it('accepts unmigrated fluxoDireto without plan fields and validates planosDisponiveis/planoPadrao when set', () => {
      const baseFluxo = {
        modelo: 'Compra direta com a incorporadora',
        valorPadrao: 484676,
        valorMinimo: 484676,
        valorMaximo: 1114288,
        passo: 2000,
        sinalPercentual: 8,
        sinalParcelas: 1,
        prazosMeses: [19],
        planoHibridoMensalPercentual: 24,
        planoHibridoAnualPercentual: 3,
        planoHibridoAnuaisMeses: [10],
        planoHibridoChavesPercentual: 65,
        inccSimuladoAnual: 0.05,
        observacao: 'Simulação ilustrativa.',
      };

      const omitted = normalizeLancamento('omitted', { fluxoDireto: baseFluxo });
      expect(omitted.fluxoDireto).toBeDefined();
      expect(omitted.fluxoDireto?.planosDisponiveis).toBeUndefined();
      expect(omitted.fluxoDireto?.planoPadrao).toBeUndefined();

      const validDual = normalizeLancamento('dual', {
        fluxoDireto: {
          ...baseFluxo,
          planosDisponiveis: ['equal', 'hybrid'],
          planoPadrao: 'equal',
        },
      });
      expect(validDual.fluxoDireto?.planosDisponiveis).toEqual(['equal', 'hybrid']);
      expect(validDual.fluxoDireto?.planoPadrao).toBe('equal');

      const mismatchedDefault = normalizeLancamento('mismatched', {
        fluxoDireto: {
          ...baseFluxo,
          planosDisponiveis: ['hybrid'],
          planoPadrao: 'equal',
        },
      });
      expect(mismatchedDefault.fluxoDireto).toBeUndefined();

      const emptyPlans = normalizeLancamento('empty', {
        fluxoDireto: {
          ...baseFluxo,
          planosDisponiveis: [],
        },
      });
      expect(emptyPlans.fluxoDireto).toBeUndefined();

      const invalidPlan = normalizeLancamento('invalid', {
        fluxoDireto: {
          ...baseFluxo,
          planosDisponiveis: ['balloon'],
        },
      });
      expect(invalidPlan.fluxoDireto).toBeUndefined();
    });
  });

  describe('guided preset expansion & filterLancamentos', () => {
    it('expands multi-keyword typology and region presets while preserving single terms', () => {
      expect(expandTipologiaKeywords('Studio ou 1 quarto')).toEqual([
        'studio',
        '1 quarto',
        '1 suite',
      ]);
      expect(expandTipologiaKeywords('2 quartos com suíte')).toEqual(['2 quartos', '2 suites']);
      expect(expandTipologiaKeywords('Garden ou cobertura')).toEqual(['garden', 'cobertura']);
      expect(expandTipologiaKeywords('Studio')).toEqual(['studio']);
      expect(expandTipologiaKeywords('Todas')).toEqual([]);

      expect(expandRegiaoKeywords('Estoril / Buritis')).toEqual(['estoril', 'buritis']);
      expect(expandRegiaoKeywords('Serrano / Castelo')).toEqual(['serrano', 'castelo']);
      expect(expandRegiaoKeywords('Santa Efigênia')).toEqual(['santa efigenia']);
      expect(expandRegiaoKeywords('Qualquer região')).toEqual([]);
      expect(expandRegiaoKeywords('Serrano')).toEqual(['serrano']);
    });

    it('matches all 6 guided preset combinations with OR semantics across bundled launches', () => {
      const estorilStudioOu1 = filterLancamentos(
        'Estoril / Buritis',
        'Todos',
        LANCAMENTOS,
        'Studio ou 1 quarto',
      );
      expect(estorilStudioOu1.map((item) => item.slug)).toEqual(['prime-view']);

      const serranoStudioOu1 = filterLancamentos(
        'Serrano / Castelo',
        'Todos',
        LANCAMENTOS,
        'Studio ou 1 quarto',
      );
      expect(serranoStudioOu1.map((item) => item.slug)).toEqual(['horizon']);

      const santaEfigenia2QuartosSuite = filterLancamentos(
        'Santa Efigênia',
        'Todos',
        LANCAMENTOS,
        '2 quartos com suíte',
      );
      expect(santaEfigenia2QuartosSuite.map((item) => item.slug)).toEqual(['upside-square']);

      const estorilGardenOuCobertura = filterLancamentos(
        'Estoril / Buritis',
        'Todos',
        LANCAMENTOS,
        'Garden ou cobertura',
      );
      expect(estorilGardenOuCobertura.map((item) => item.slug)).toEqual(['prime-view']);

      const santaEfigeniaGardenOuCobertura = filterLancamentos(
        'Santa Efigênia',
        'Todos',
        LANCAMENTOS,
        'Garden ou cobertura',
      );
      expect(santaEfigeniaGardenOuCobertura.map((item) => item.slug)).toEqual(['upside-square']);

      const serranoGardenOuCobertura = filterLancamentos(
        'Serrano / Castelo',
        'Todos',
        LANCAMENTOS,
        'Garden ou cobertura',
      );
      expect(serranoGardenOuCobertura.map((item) => item.slug)).toEqual(['horizon']);
    });

    it('treats Qualquer região as unfiltered and preserves single-term filtering behavior', () => {
      const anyRegionStudios = filterLancamentos(
        'Qualquer região',
        'Todos',
        LANCAMENTOS,
        'Studio ou 1 quarto',
      );
      expect(anyRegionStudios).toHaveLength(LANCAMENTOS.length);

      const singleTermSerranoStudio = filterLancamentos('Serrano', 'Todos', LANCAMENTOS, 'Studio');
      expect(singleTermSerranoStudio).toEqual([]);

      const bairroPreset = filterLancamentos(
        '',
        'Todos',
        LANCAMENTOS,
        'Todas',
        null,
        'Estoril / Buritis',
      );
      expect(bairroPreset.map((item) => item.slug)).toEqual(['prime-view']);
    });
  });

  describe('launch faqs normalization and summary projection', () => {
    it('preserves valid faqs in normalizeLancamento and omits faqs from toLancamentoSummary', () => {
      const normalized = normalizeLancamento('prime-view', {
        ...SAMPLE_FULL_LAUNCH,
        faqs: [
          { pergunta: 'Qual a entrega?', resposta: 'Abril/2028.' },
          { pergunta: '', resposta: 'Inválida' },
          { pergunta: 'Sem resposta', resposta: '   ' },
        ],
      });

      expect(normalized.faqs).toEqual([{ pergunta: 'Qual a entrega?', resposta: 'Abril/2028.' }]);

      const summary = toLancamentoSummary(normalized);
      expect('faqs' in summary).toBe(false);
    });

    it('normalizes optional visita metadata and omits invalid or absent visita fields safely', () => {
      const withModelUnit = normalizeLancamento('prime-view', {
        ...SAMPLE_FULL_LAUNCH,
        visita: { decoradoDisponivel: true, localPresencial: '  Stand Estoril, 2160  ' },
      });
      expect(withModelUnit.visita).toEqual({
        decoradoDisponivel: true,
        localPresencial: 'Stand Estoril, 2160',
      });

      const withoutModelUnit = normalizeLancamento('brumadinho-165', {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'brumadinho-165',
        visita: { decoradoDisponivel: false },
      });
      expect(withoutModelUnit.visita).toEqual({ decoradoDisponivel: false });

      const legacyDoc = normalizeLancamento('legacy-launch', {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'legacy-launch',
      });
      expect(legacyDoc.visita).toBeUndefined();

      const malformedDoc = normalizeLancamento('malformed-launch', {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'malformed-launch',
        visita: { decoradoDisponivel: 'sim', localPresencial: '   ' },
      });
      expect(malformedDoc.visita).toBeUndefined();

      const summary = toLancamentoSummary(withModelUnit);
      expect('visita' in summary).toBe(false);
    });

    it('merges static faqs on SSR when Firestore omits faqs or stores an empty array', async () => {
      const staticPrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
      expect(staticPrimeView?.faqs?.length).toBeGreaterThan(0);

      serverReaderMock.loadBySlug.mockResolvedValueOnce({
        ...SAMPLE_FULL_LAUNCH,
        faqs: undefined,
      });

      const fromMissingFaqs = await service.loadBySlug('prime-view');
      expect(fromMissingFaqs?.faqs).toEqual(staticPrimeView?.faqs);

      serverReaderMock.loadBySlug.mockResolvedValueOnce({
        ...SAMPLE_FULL_LAUNCH,
        slug: 'horizon',
        faqs: [],
      });

      const staticHorizon = LANCAMENTOS.find((item) => item.slug === 'horizon');
      const fromEmptyFaqs = await service.loadBySlug('horizon');
      expect(fromEmptyFaqs?.faqs).toEqual(staticHorizon?.faqs);
    });

    it('preserves non-empty Firestore faqs over static defaults on SSR', async () => {
      const liveFaqs = [
        { pergunta: 'Pergunta atualizada no Firestore?', resposta: 'Resposta ao vivo.' },
      ];
      serverReaderMock.loadBySlug.mockResolvedValueOnce({
        ...SAMPLE_FULL_LAUNCH,
        faqs: liveFaqs,
      });

      const detail = await service.loadBySlug('prime-view');
      expect(detail?.faqs).toEqual(liveFaqs);
    });
  });

  describe('SSR static OG defaults hydration', () => {
    it('merges missing ogImage fields from LANCAMENTOS while preserving present Firestore values', async () => {
      const staticPrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const staticHorizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;

      const remoteWithoutOg: Lancamento = {
        ...SAMPLE_FULL_LAUNCH,
        slug: 'prime-view',
        nome: 'Prime View (Live)',
        ogImage: undefined,
        ogImageWidth: undefined,
        ogImageHeight: undefined,
      };
      const remoteWithCustomOg: Lancamento = {
        ...staticHorizon,
        nome: 'Horizon (Live)',
        ogImage: 'https://cdn.example.com/horizon-custom.jpg',
        ogImageWidth: 1600,
        ogImageHeight: 900,
      };

      serverReaderMock.loadBySlug
        .mockResolvedValueOnce(remoteWithoutOg)
        .mockResolvedValueOnce(remoteWithCustomOg);

      const merged = await service.loadBySlug('prime-view');
      expect(merged?.nome).toBe('Prime View (Live)');
      expect(merged?.ogImage).toBe(staticPrimeView.ogImage);
      expect(merged?.ogImageWidth).toBe(staticPrimeView.ogImageWidth);
      expect(merged?.ogImageHeight).toBe(staticPrimeView.ogImageHeight);

      const preserved = await service.loadBySlug('horizon');
      expect(preserved?.nome).toBe('Horizon (Live)');
      expect(preserved?.ogImage).toBe('https://cdn.example.com/horizon-custom.jpg');
      expect(preserved?.ogImageWidth).toBe(1600);
      expect(preserved?.ogImageHeight).toBe(900);
    });
  });

  describe('loadComparisonBySlugs & LancamentoComparison TransferState projection', () => {
    const FORBIDDEN_COMPARISON_KEYS = [
      'plantas',
      'galeria',
      'faqs',
      'pilares',
      'entorno',
      'fluxoDireto',
      'potencialLocacao',
      'comparativoMercado',
      'contextoBairro',
      'avisosLegais',
      'whatsappMensagem',
      'estrutura',
    ] as const;

    it('projects only the 24 comparison fields, slices condicoesEspeciais (2) and diferenciais (3), and meets the <= 7,620 B TransferState budget for all 4 bundled launches', async () => {
      const slugs = ['prime-view', 'upside-square', 'horizon', 'brumadinho-165'] as const;
      const bundledBySlug = new Map(LANCAMENTOS.map((item) => [item.slug, item]));
      serverReaderMock.loadBySlug.mockImplementation(async (slug: string) =>
        bundledBySlug.get(slug),
      );

      const results = await service.loadComparisonBySlugs(slugs);
      expect(results.map((item) => item.slug)).toEqual([...slugs]);

      const transferredBySlug: Record<string, LancamentoComparison | null> = {};
      for (const slug of slugs) {
        const compKey = makeStateKey<LancamentoComparison | null>(
          `terraco:firestore:launches:comparison:${slug}`,
        );
        const detailKey = makeStateKey<Lancamento | null>(
          `terraco:firestore:launches:detail:${slug}`,
        );

        expect(transferState.hasKey(compKey)).toBe(true);
        expect(transferState.hasKey(detailKey)).toBe(false);
        expect(service.getBySlug(slug)).toBeUndefined();

        const stored = transferState.get(compKey, null);
        expect(stored).not.toBeNull();
        transferredBySlug[slug] = stored;

        const record = stored as unknown as Record<string, unknown>;
        for (const forbidden of FORBIDDEN_COMPARISON_KEYS) {
          expect(forbidden in record).toBe(false);
        }

        if (stored?.condicoesEspeciais) {
          expect(stored.condicoesEspeciais.length).toBeLessThanOrEqual(
            MAX_COMPARISON_SPECIAL_CONDITIONS,
          );
        }
        expect(stored?.diferenciais.length ?? 0).toBeLessThanOrEqual(MAX_COMPARISON_HIGHLIGHTS);
      }

      const fullBaselineBytes = slugs.reduce(
        (total, slug) => total + Buffer.byteLength(JSON.stringify(bundledBySlug.get(slug)), 'utf8'),
        0,
      );
      const comparisonItemsBytes = slugs.reduce(
        (total, slug) => total + Buffer.byteLength(JSON.stringify(transferredBySlug[slug]), 'utf8'),
        0,
      );
      const comparisonTransferEntriesBytes = Buffer.byteLength(
        JSON.stringify(
          Object.fromEntries(
            slugs.map((slug) => [
              `terraco:firestore:launches:comparison:${slug}`,
              transferredBySlug[slug],
            ]),
          ),
        ),
        'utf8',
      );

      expect(fullBaselineBytes).toBeGreaterThan(50_000);
      expect(comparisonItemsBytes).toBeLessThanOrEqual(7_620);
      expect(comparisonTransferEntriesBytes).toBeLessThanOrEqual(9_145);
    });

    it('keeps detailCache unpolluted after loadComparisonBySlugs so loadBySlug fetches full detail records', async () => {
      const staticPrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      serverReaderMock.loadBySlug.mockResolvedValue(staticPrimeView);

      const comparison = await service.loadComparisonBySlugs(['prime-view']);
      expect(comparison).toHaveLength(1);
      expect(service.getBySlug('prime-view')).toBeUndefined();

      const fullDetail = await service.loadBySlug('prime-view');
      expect(fullDetail?.plantas?.length).toBeGreaterThan(0);
      expect(fullDetail?.galeria?.length).toBeGreaterThan(0);
      expect(fullDetail?.faqs?.length).toBeGreaterThan(0);
      expect(service.getBySlug('prime-view')?.plantas?.length).toBeGreaterThan(0);
    });

    it('handles missing slugs gracefully without throwing or polluting detailCache', async () => {
      const staticPrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      serverReaderMock.loadBySlug.mockImplementation(async (slug: string) =>
        slug === 'prime-view' ? staticPrimeView : undefined,
      );

      const results = await service.loadComparisonBySlugs([
        'prime-view',
        'slug-inexistente',
        'prime-view',
        'invalid/slug',
      ]);

      expect(results.map((item) => item.slug)).toEqual(['prime-view']);
      const missingKey = makeStateKey<LancamentoComparison | null>(
        'terraco:firestore:launches:comparison:slug-inexistente',
      );
      expect(transferState.hasKey(missingKey)).toBe(true);
      expect(transferState.get(missingKey, undefined)).toBeNull();
      expect(service.getBySlug('prime-view')).toBeUndefined();
      expect(service.getBySlug('slug-inexistente')).toBeUndefined();
    });

    it('hydrates comparison items from TransferState on browser with 0 Firestore reads and keeps detailCache empty for SPA navigation', async () => {
      TestBed.resetTestingModule();
      const staticPrimeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
      const staticHorizon = LANCAMENTOS.find((item) => item.slug === 'horizon')!;
      const browserTransferState = new TransferState();
      browserTransferState.set(
        makeStateKey<LancamentoComparison | null>(
          'terraco:firestore:launches:comparison:prime-view',
        ),
        toLancamentoComparison(staticPrimeView),
      );
      browserTransferState.set(
        makeStateKey<LancamentoComparison | null>('terraco:firestore:launches:comparison:horizon'),
        toLancamentoComparison(staticHorizon),
      );
      const browserFirestoreMock = vi.fn().mockResolvedValue(null);

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: browserTransferState },
          { provide: FirebaseService, useValue: { getFirestore: browserFirestoreMock } },
        ],
      });

      const browserService = TestBed.inject(LancamentosService);
      const compared = await browserService.loadComparisonBySlugs(['prime-view', 'horizon']);

      expect(compared.map((item) => item.slug)).toEqual(['prime-view', 'horizon']);
      expect(browserFirestoreMock).not.toHaveBeenCalled();
      expect(browserService.getBySlug('prime-view')).toBeUndefined();

      // Navigating from /comparar to /lancamentos/prime-view loads the full Lancamento record
      const fullDetail = await browserService.loadBySlug('prime-view');
      expect(fullDetail?.plantas?.length).toBeGreaterThan(0);
      expect(fullDetail?.galeria?.length).toBeGreaterThan(0);
      expect(fullDetail?.faqs?.length).toBeGreaterThan(0);
    });

    it('does not add comparison-only fields to terraco:firestore:launches:list', async () => {
      serverReaderMock.loadList.mockResolvedValueOnce(LANCAMENTOS);

      await service.loadLancamentos();
      const listPayload = transferState.get(LAUNCHES_LIST_KEY, []);
      expect(listPayload.length).toBe(LANCAMENTOS.length);

      for (const summary of listPayload) {
        const record = summary as unknown as Record<string, unknown>;
        for (const comparisonOnlyKey of [
          'entradaMinima',
          'precoMetroQuadrado',
          'diferenciais',
          'condicoesEspeciais',
        ]) {
          expect(comparisonOnlyKey in record).toBe(false);
        }
      }
    });
  });
});
