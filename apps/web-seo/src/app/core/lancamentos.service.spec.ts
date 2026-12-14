import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FirebaseService } from './firebase.service';
import {
  LANCAMENTOS,
  type LancamentoListSummary,
  toLancamentoListSummary,
} from './lancamentos.data';
import {
  LancamentosService,
  SERVER_LAUNCHES_READER,
  type ServerLaunchesReader,
} from './lancamentos.service';

const LAUNCHES_LIST_STATE_KEY = makeStateKey<LancamentoListSummary[]>(
  'terraco:firestore:launches:list',
);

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

describe('LancamentosService', () => {
  const fakeDb = { __type: 'firestore' };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('hydrates from browser TransferState on initialization with zero Firestore reads', async () => {
    const transferState = new TransferState();
    const ssrLaunch: LancamentoListSummary = toLancamentoListSummary({
      ...LANCAMENTOS[0],
      slug: 'ssr-launch',
      nome: 'SSR Launch',
      bairro: 'Savassi',
    });
    transferState.set(LAUNCHES_LIST_STATE_KEY, [ssrLaunch]);
    const getFirestore = vi.fn().mockResolvedValue(fakeDb);

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: transferState },
        { provide: FirebaseService, useValue: { getFirestore } },
      ],
    });

    const service = TestBed.inject(LancamentosService);
    expect(service.lancamentos()).toEqual([ssrLaunch]);
    expect(service.quickNeighborhoods()).toEqual(['Savassi']);

    const loaded = await service.loadLancamentos();
    expect(loaded).toEqual([ssrLaunch]);
    expect(getFirestore).not.toHaveBeenCalled();
  });

  it('coalesces concurrent server loadLancamentos calls and falls back from SERVER_LAUNCHES_READER to Web SDK', async () => {
    const serverReader: ServerLaunchesReader = {
      loadList: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
      loadBySlug: vi.fn().mockRejectedValue(new Error('ADC unavailable')),
    };
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'cms-fallback-launch',
          data: () => ({
            ...LANCAMENTOS[0],
            slug: 'cms-fallback-launch',
            nome: 'CMS Fallback Launch',
            published: true,
            order: 50,
          }),
        },
      ],
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: TransferState, useValue: new TransferState() },
        { provide: SERVER_LAUNCHES_READER, useValue: serverReader },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(fakeDb) },
        },
      ],
    });

    const service = TestBed.inject(LancamentosService);
    const [first, second] = await Promise.all([
      service.loadLancamentos(),
      service.loadLancamentos(),
    ]);

    expect(first).toEqual(second);
    expect(serverReader.loadList).toHaveBeenCalledTimes(1);
    expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(1);
    expect(first.some((item) => item.slug === 'cms-fallback-launch')).toBe(true);
    expect(service.isLoadingList()).toBe(false);
  });

  it('does not cache null when an unbundled launch read fails with a network error', async () => {
    firestoreMocks.getDoc
      .mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { code: 'unavailable' }))
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'transient-launch',
        data: () => ({
          ...LANCAMENTOS[0],
          slug: 'transient-launch',
          nome: 'Recovered Launch',
          published: true,
        }),
      });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: {
            getFirestore: vi.fn().mockResolvedValue(fakeDb),
            canDistinguishPermissionDenied: true,
          },
        },
      ],
    });

    const service = TestBed.inject(LancamentosService);
    await expect(service.loadBySlug('transient-launch')).resolves.toBeUndefined();
    const recovered = await service.loadBySlug('transient-launch');
    expect(recovered?.nome).toBe('Recovered Launch');
    expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
  });
});
