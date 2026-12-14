import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroGuide[]>('terraco:firestore:bairros:list');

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

describe('BairrosService', () => {
  const fakeDb = { __type: 'firestore' };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('hydrates from browser TransferState on initialization with zero Firestore reads', async () => {
    const transferState = new TransferState();
    const ssrBairro: BairroGuide = {
      ...BAIRROS_BH[0],
      slug: 'ssr-bairro',
      nome: 'SSR Bairro',
    };
    transferState.set(BAIRROS_LIST_STATE_KEY, [ssrBairro]);
    const getFirestore = vi.fn().mockResolvedValue(fakeDb);

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: transferState },
        { provide: FirebaseService, useValue: { getFirestore } },
      ],
    });

    const service = TestBed.inject(BairrosService);
    expect(service.bairros()).toEqual([ssrBairro]);

    const loaded = await service.loadBairros();
    expect(loaded).toEqual([ssrBairro]);
    expect(await service.loadBySlug('  SSR-BAIRRO  ')).toEqual(ssrBairro);
    expect(getFirestore).not.toHaveBeenCalled();
  });

  it('normalizes slug whitespace and casing in loadBySlug and getBySlug', async () => {
    const getFirestore = vi.fn().mockResolvedValue(fakeDb);

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        { provide: FirebaseService, useValue: { getFirestore } },
      ],
    });

    const service = TestBed.inject(BairrosService);
    const result = await service.loadBySlug('  ESTORIL  ');
    expect(result?.slug).toBe('estoril');
    expect(service.getBySlug(' Estoril ')?.slug).toBe('estoril');
    expect(await service.loadBySlug('   ')).toBeUndefined();
    expect(service.getBySlug('   ')).toBeUndefined();
    expect(getFirestore).not.toHaveBeenCalled();
  });

  it('does not cache null when an unbundled bairro read fails with a network error', async () => {
    firestoreMocks.getDoc
      .mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { code: 'unavailable' }))
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'transient-bairro',
        data: () => ({
          ...BAIRROS_BH[0],
          slug: 'transient-bairro',
          nome: 'Recovered Bairro',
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

    const service = TestBed.inject(BairrosService);
    await expect(service.loadBySlug('transient-bairro')).resolves.toBeUndefined();
    const recovered = await service.loadBySlug('transient-bairro');
    expect(recovered?.nome).toBe('Recovered Bairro');
    expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(2);
  });

  it('coalesces concurrent loadBySlug requests for the same unbundled slug', async () => {
    let resolveDoc!: (value: unknown) => void;
    firestoreMocks.getDoc.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDoc = resolve;
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: vi.fn().mockResolvedValue(fakeDb) },
        },
      ],
    });

    const service = TestBed.inject(BairrosService);
    const p1 = service.loadBySlug('  Unbundled-Slug ');
    const p2 = service.loadBySlug('unbundled-slug');

    await new Promise((r) => setTimeout(r, 0));
    resolveDoc({
      exists: () => true,
      id: 'unbundled-slug',
      data: () => ({
        ...BAIRROS_BH[0],
        slug: 'unbundled-slug',
        nome: 'Coalesced Bairro',
        published: true,
      }),
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1?.nome).toBe('Coalesced Bairro');
    expect(r2?.nome).toBe('Coalesced Bairro');
    expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(1);
  });
});
