import { PLATFORM_ID, TransferState, computed, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { gzipSync } from 'node:zlib';
import { vi } from 'vitest';
import { BAIRROS_BH, type BairroListSummary, toBairroListSummary } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';
import {
  LANCAMENTOS,
  type LancamentoListSummary,
  toLancamentoListSummary,
} from './lancamentos.data';
import { LancamentosService, SERVER_LAUNCHES_READER } from './lancamentos.service';
import { buildSitemapXml } from './sitemap-builder';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<LancamentoListSummary[]>(
  'terraco:firestore:launches:list',
);
const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroListSummary[]>('terraco:firestore:bairros:list');

const LAUNCH_FORBIDDEN_DETAIL_KEYS = [
  'plantas',
  'galeria',
  'pilares',
  'entorno',
  'fluxoDireto',
  'potencialLocacao',
  'comparativoMercado',
  'comparativoObservacao',
  'contextoBairro',
  'avisosLegais',
  'bookUrl',
  'plantasUrls',
  'plantasObservacao',
  'whatsappMensagem',
  'tagline',
  'endereco',
  'uf',
  'corCapa',
  'estrutura',
  'projetos',
  'registro',
  'published',
  'order',
  'updatedAt',
] as const;

const BAIRRO_FORBIDDEN_DETAIL_KEYS = [
  'faqs',
  'perfilImoveis',
  'servicos',
  'tituloSeo',
  'descricaoSeo',
  'uf',
  'published',
  'order',
  'updatedAt',
] as const;

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((_db: unknown, name: string) => ({ __type: 'collection', name })),
  doc: vi.fn((_db: unknown, name: string, slug: string) => ({ __type: 'doc', name, slug })),
  where: vi.fn((field: string, op: string, value: unknown) => ({
    __type: 'where',
    field,
    op,
    value,
  })),
  orderBy: vi.fn((field: string, direction: string) => ({ __type: 'orderBy', field, direction })),
  query: vi.fn((target: unknown, ...constraints: unknown[]) => ({
    __type: 'query',
    target,
    constraints,
  })),
  getDocs: vi.fn(),
  getDoc: vi.fn(),
}));

vi.mock('firebase/firestore', () => firestoreMocks);

describe('TransferState summary DTO projection and detail cache decoupling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  describe('Projection mappers allowlists', () => {
    it('projects Lancamento to LancamentoListSummary without any detail-only keys', () => {
      for (const launch of LANCAMENTOS) {
        const summary = toLancamentoListSummary(launch) as Record<string, unknown>;
        for (const forbiddenKey of LAUNCH_FORBIDDEN_DETAIL_KEYS) {
          expect(forbiddenKey in summary).toBe(false);
        }
        expect(summary['slug']).toBe(launch.slug);
        expect(summary['nome']).toBe(launch.nome);
        expect(summary['bairro']).toBe(launch.bairro);
        expect(summary['cidade']).toBe(launch.cidade);
        expect(summary['imagem']).toBe(launch.imagem);
      }
    });

    it('projects BairroGuide to BairroListSummary without any detail-only keys', () => {
      for (const bairro of BAIRROS_BH) {
        const summary = toBairroListSummary(bairro) as Record<string, unknown>;
        for (const forbiddenKey of BAIRRO_FORBIDDEN_DETAIL_KEYS) {
          expect(forbiddenKey in summary).toBe(false);
        }
        expect(summary['slug']).toBe(bairro.slug);
        expect(summary['nome']).toBe(bairro.nome);
        expect(summary['regiao']).toBe(bairro.regiao);
        expect(summary['cidade']).toBe(bairro.cidade);
        expect(summary['resumo']).toBe(bairro.resumo);
        expect(summary['mobilidade']).toBe(bairro.mobilidade);
        expect(summary['matchBairros']).toEqual(bairro.matchBairros);
      }
    });
  });

  describe('SSR TransferState byte budgets', () => {
    it('serializes projected launches list under 10,000 B raw and 3,500 B gzip with zero detail-only keys', async () => {
      const serverTransferState = new TransferState();
      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: serverTransferState },
          {
            provide: FirebaseService,
            useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
          },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      await service.loadLancamentos();

      expect(serverTransferState.hasKey(LAUNCHES_LIST_STATE_KEY)).toBe(true);
      const payload = serverTransferState.get(LAUNCHES_LIST_STATE_KEY, []);
      expect(payload.length).toBeGreaterThanOrEqual(4);

      for (const item of payload) {
        const record = item as Record<string, unknown>;
        for (const forbiddenKey of LAUNCH_FORBIDDEN_DETAIL_KEYS) {
          expect(forbiddenKey in record).toBe(false);
        }
      }

      const serialized = JSON.stringify(payload);
      const rawBytes = Buffer.byteLength(serialized, 'utf8');
      const gzipBytes = gzipSync(serialized).length;

      expect(rawBytes).toBeLessThan(10_000);
      expect(gzipBytes).toBeLessThan(3_500);
    });

    it('serializes projected bairros list under 4,500 B raw and 1,700 B gzip with zero detail-only keys', async () => {
      const serverTransferState = new TransferState();
      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: serverTransferState },
          {
            provide: FirebaseService,
            useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
          },
        ],
      });

      const service = TestBed.inject(BairrosService);
      await service.loadBairros();

      expect(serverTransferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
      const payload = serverTransferState.get(BAIRROS_LIST_STATE_KEY, []);
      expect(payload.length).toBeGreaterThanOrEqual(5);

      for (const item of payload) {
        const record = item as Record<string, unknown>;
        for (const forbiddenKey of BAIRRO_FORBIDDEN_DETAIL_KEYS) {
          expect(forbiddenKey in record).toBe(false);
        }
      }

      const serialized = JSON.stringify(payload);
      const rawBytes = Buffer.byteLength(serialized, 'utf8');
      const gzipBytes = gzipSync(serialized).length;

      expect(rawBytes).toBeLessThan(4_500);
      expect(gzipBytes).toBeLessThan(1_700);
    });
  });

  describe('Detail cache decoupling and reactive updates', () => {
    it('does not populate LancamentosService detailCache from list TransferState and updates computed signal when loadBySlug resolves', async () => {
      const primeView = LANCAMENTOS.find((l) => l.slug === 'prime-view')!;
      const unbundledLaunch = {
        ...primeView,
        slug: 'cms-live-launch',
        nome: 'CMS Live Launch',
      };

      const browserTransferState = new TransferState();
      browserTransferState.set(LAUNCHES_LIST_STATE_KEY, [
        ...LANCAMENTOS.filter((l) => l.published !== false).map(toLancamentoListSummary),
        toLancamentoListSummary(unbundledLaunch),
      ]);

      firestoreMocks.getDoc.mockResolvedValueOnce({
        exists: () => true,
        id: 'cms-live-launch',
        data: () => ({ ...unbundledLaunch }),
      });

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: browserTransferState },
          {
            provide: FirebaseService,
            useValue: { getFirestore: vi.fn().mockResolvedValue({ __type: 'firestore' }) },
          },
        ],
      });

      const service = TestBed.inject(LancamentosService);
      const reactiveBundledDetail = computed(() => service.getBySlug('prime-view'));
      const reactiveUnbundledDetail = computed(() => service.getBySlug('cms-live-launch'));

      // List is hydrated immediately with summaries, but detail cache is still empty.
      expect(service.lancamentos().length).toBeGreaterThan(0);
      expect(reactiveBundledDetail()).toBeUndefined();
      expect(reactiveUnbundledDetail()).toBeUndefined();

      // Bundled slug resolves full record without Firestore and updates the reactive detail signal.
      const loadedBundled = await service.loadBySlug('prime-view');
      expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
      expect(loadedBundled?.slug).toBe('prime-view');
      expect(loadedBundled?.plantas?.length).toBeGreaterThan(0);
      expect(loadedBundled?.galeria?.length).toBeGreaterThan(0);
      expect(loadedBundled?.pilares?.length).toBeGreaterThan(0);
      expect(reactiveBundledDetail()?.slug).toBe('prime-view');
      expect(reactiveBundledDetail()?.plantas?.length).toBeGreaterThan(0);

      // Unbundled slug present in list TransferState must NOT short-circuit on listLoaded;
      // it fetches full detail from Firestore and reactively updates getBySlug().
      const loadedUnbundled = await service.loadBySlug('cms-live-launch');
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(1);
      expect(loadedUnbundled?.slug).toBe('cms-live-launch');
      expect(loadedUnbundled?.plantas?.length).toBeGreaterThan(0);
      expect(reactiveUnbundledDetail()?.slug).toBe('cms-live-launch');
      expect(reactiveUnbundledDetail()?.plantas?.length).toBeGreaterThan(0);
    });

    it('falls back to static getBairroBySlug before loadBySlug resolves and reactively updates when Firestore detail loads', async () => {
      const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
      const unbundledBairro = {
        ...estoril,
        slug: 'cms-live-bairro',
        nome: 'CMS Live Bairro',
        resumo: 'Resumo atualizado via Firestore para o bairro CMS.',
      };

      const browserTransferState = new TransferState();
      browserTransferState.set(BAIRROS_LIST_STATE_KEY, [
        ...BAIRROS_BH.filter((b) => b.published !== false).map(toBairroListSummary),
        toBairroListSummary(unbundledBairro),
      ]);

      firestoreMocks.getDoc.mockResolvedValueOnce({
        exists: () => true,
        id: 'cms-live-bairro',
        data: () => ({ ...unbundledBairro }),
      });

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: browserTransferState },
          {
            provide: FirebaseService,
            useValue: { getFirestore: vi.fn().mockResolvedValue({ __type: 'firestore' }) },
          },
        ],
      });

      const service = TestBed.inject(BairrosService);
      const reactiveBundledDetail = computed(() => service.getBySlug('estoril'));
      const reactiveUnbundledDetail = computed(() => service.getBySlug('cms-live-bairro'));

      // Before loadBySlug resolves, known slug falls back to full static BairroGuide (no 404 flash).
      expect(service.bairros().length).toBeGreaterThan(0);
      expect(reactiveBundledDetail()?.slug).toBe('estoril');
      expect(reactiveBundledDetail()?.faqs.length).toBeGreaterThan(0);
      expect(reactiveBundledDetail()?.servicos).toBeTruthy();
      expect(reactiveUnbundledDetail()).toBeUndefined();

      // Unbundled slug present in list TransferState must NOT short-circuit on listLoaded
      // and must update the reactive detail signal when Firestore resolves.
      const loaded = await service.loadBySlug('cms-live-bairro');
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(1);
      expect(loaded?.resumo).toBe('Resumo atualizado via Firestore para o bairro CMS.');
      expect(reactiveUnbundledDetail()?.resumo).toBe(
        'Resumo atualizado via Firestore para o bairro CMS.',
      );
    });
  });

  describe('Sitemap full-record preservation', () => {
    it('preserves updatedAt and published fields via loadFullLancamentos and loadFullBairros without mutating list TransferState', async () => {
      const serverTransferState = new TransferState();
      const primeViewWithDate = {
        ...LANCAMENTOS[0],
        updatedAt: '2026-11-15T12:00:00.000Z',
        published: true,
      };

      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: serverTransferState },
          {
            provide: SERVER_LAUNCHES_READER,
            useValue: {
              loadList: vi.fn().mockResolvedValue([primeViewWithDate]),
              loadBySlug: vi.fn().mockResolvedValue(primeViewWithDate),
            },
          },
          {
            provide: FirebaseService,
            useValue: { getFirestore: vi.fn().mockResolvedValue(null) },
          },
        ],
      });

      const lancamentosService = TestBed.inject(LancamentosService);
      const bairrosService = TestBed.inject(BairrosService);

      const [fullLaunches, fullBairros] = await Promise.all([
        lancamentosService.loadFullLancamentos(),
        bairrosService.loadFullBairros(),
      ]);

      expect(serverTransferState.hasKey(LAUNCHES_LIST_STATE_KEY)).toBe(false);
      expect(serverTransferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(false);

      const xml = buildSitemapXml('https://meuterraco.com.br', fullLaunches, fullBairros, {
        defaultLastMod: '2026-01-01',
      });
      expect(xml).toContain('<lastmod>2026-11-15</lastmod>');
    });
  });
});
