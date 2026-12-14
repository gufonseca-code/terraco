import { PLATFORM_ID, TransferState } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS } from './lancamentos.data';
import { LancamentosService } from './lancamentos.service';
import { DEFAULT_FIREBASE_CONFIG, FIREBASE_CONFIG } from './site.config';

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

describe('Firestore published-status enforcement (LancamentosService & BairrosService)', () => {
  const fakeDb = { __type: 'firestore' };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createService<T>(
    serviceClass: new () => T,
    platformId: 'browser' | 'server' = 'browser',
    canDistinguishPermissionDenied = true,
  ): T {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: platformId },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: {
            getFirestore: vi.fn().mockResolvedValue(fakeDb),
            canDistinguishPermissionDenied,
          },
        },
      ],
    });
    return TestBed.inject(serviceClass);
  }

  describe('LancamentosService', () => {
    it('returns undefined and caches null on permission-denied without leaking static initialData', async () => {
      const knownSlug = LANCAMENTOS[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Missing or insufficient permissions.'), {
          code: 'permission-denied',
        }),
      );

      const service = createService(LancamentosService, 'server');
      const result = await service.loadBySlug(knownSlug);

      expect(result).toBeUndefined();
      expect(service.getBySlug(knownSlug)).toBeUndefined();
      // Cached null prevents repeated Firestore lookups.
      await expect(service.loadBySlug(knownSlug)).resolves.toBeUndefined();
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(1);
    });

    it('falls back to static initialData on permission-denied when App Check is inactive (e.g. SSR prerender)', async () => {
      const knownSlug = LANCAMENTOS[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Missing or insufficient permissions.'), {
          code: 'permission-denied',
        }),
      );

      const service = createService(LancamentosService, 'server', false);
      const result = await service.loadBySlug(knownSlug);

      expect(result?.slug).toBe(knownSlug);
    });

    it('falls back to static initialData on non-permission errors', async () => {
      const knownSlug = LANCAMENTOS[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Service unavailable'), { code: 'unavailable' }),
      );

      const service = createService(LancamentosService, 'server');
      const result = await service.loadBySlug(knownSlug);

      expect(result?.slug).toBe(knownSlug);
    });

    it('uses where("published", "==", true) in the fallback list query and sorts by order in memory', async () => {
      firestoreMocks.getDocs
        .mockRejectedValueOnce(
          Object.assign(new Error('The query requires an index.'), { code: 'failed-precondition' }),
        )
        .mockResolvedValueOnce({
          docs: [
            {
              id: 'launch-b',
              data: () => ({
                ...LANCAMENTOS[0],
                slug: 'launch-b',
                nome: 'Launch B',
                published: true,
                order: 20,
              }),
            },
            {
              id: 'launch-a',
              data: () => ({
                ...LANCAMENTOS[0],
                slug: 'launch-a',
                nome: 'Launch A',
                published: true,
                order: 10,
              }),
            },
          ],
        });

      const service = createService(LancamentosService, 'server');
      const items = await service.loadLancamentos();

      expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(2);
      const fallbackArg = firestoreMocks.getDocs.mock.calls[1][0] as {
        __type: string;
        constraints?: { __type: string; field: string; op: string; value: unknown }[];
      };
      expect(fallbackArg.__type).toBe('query');
      expect(fallbackArg.constraints).toEqual([
        { __type: 'where', field: 'published', op: '==', value: true },
      ]);

      const idxA = items.findIndex((item) => item.slug === 'launch-a');
      const idxB = items.findIndex((item) => item.slug === 'launch-b');
      expect(idxA).toBeGreaterThanOrEqual(0);
      expect(idxB).toBeGreaterThan(idxA);
    });
  });

  describe('BairrosService', () => {
    it('returns undefined and caches null on permission-denied without leaking static initialData', async () => {
      const knownSlug = BAIRROS_BH[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Missing or insufficient permissions.'), {
          code: 'permission-denied',
        }),
      );

      const service = createService(BairrosService, 'server');
      const result = await service.loadBySlug(knownSlug);

      expect(result).toBeUndefined();
      expect(service.getBySlug(knownSlug)).toBeUndefined();
      // Cached null prevents repeated Firestore lookups.
      await expect(service.loadBySlug(knownSlug)).resolves.toBeUndefined();
      expect(firestoreMocks.getDoc).toHaveBeenCalledTimes(1);
    });

    it('falls back to static initialData on permission-denied when App Check is inactive (e.g. SSR prerender)', async () => {
      const knownSlug = BAIRROS_BH[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Missing or insufficient permissions.'), {
          code: 'permission-denied',
        }),
      );

      const service = createService(BairrosService, 'server', false);
      const result = await service.loadBySlug(knownSlug);

      expect(result?.slug).toBe(knownSlug);
    });

    it('falls back to static initialData on non-permission errors', async () => {
      const knownSlug = BAIRROS_BH[0].slug;
      firestoreMocks.getDoc.mockRejectedValueOnce(
        Object.assign(new Error('Service unavailable'), { code: 'unavailable' }),
      );

      const service = createService(BairrosService, 'server');
      const result = await service.loadBySlug(knownSlug);

      expect(result?.slug).toBe(knownSlug);
    });

    it('uses where("published", "==", true) in the fallback list query and sorts by order in memory', async () => {
      firestoreMocks.getDocs
        .mockRejectedValueOnce(
          Object.assign(new Error('The query requires an index.'), { code: 'failed-precondition' }),
        )
        .mockResolvedValueOnce({
          docs: [
            {
              id: 'bairro-b',
              data: () => ({
                ...BAIRROS_BH[0],
                slug: 'bairro-b',
                nome: 'Bairro B',
                published: true,
                order: 20,
              }),
            },
            {
              id: 'bairro-a',
              data: () => ({
                ...BAIRROS_BH[0],
                slug: 'bairro-a',
                nome: 'Bairro A',
                published: true,
                order: 10,
              }),
            },
          ],
        });

      const service = createService(BairrosService, 'server');
      const items = await service.loadBairros();

      expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(2);
      const fallbackArg = firestoreMocks.getDocs.mock.calls[1][0] as {
        __type: string;
        constraints?: { __type: string; field: string; op: string; value: unknown }[];
      };
      expect(fallbackArg.__type).toBe('query');
      expect(fallbackArg.constraints).toEqual([
        { __type: 'where', field: 'published', op: '==', value: true },
      ]);

      const idxA = items.findIndex((item) => item.slug === 'bairro-a');
      const idxB = items.findIndex((item) => item.slug === 'bairro-b');
      expect(idxA).toBeGreaterThanOrEqual(0);
      expect(idxB).toBeGreaterThan(idxA);
    });
  });

  describe('FirebaseService.canDistinguishPermissionDenied', () => {
    it('returns false on SSR without emulators when App Check site key is configured', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: new TransferState() },
          {
            provide: FIREBASE_CONFIG,
            useValue: {
              ...DEFAULT_FIREBASE_CONFIG,
              useEmulators: false,
              recaptchaEnterpriseSiteKey: 'test-site-key',
            },
          },
        ],
      });

      const firebase = TestBed.inject(FirebaseService);
      expect(firebase.canDistinguishPermissionDenied).toBe(false);
    });

    it('returns true when Firestore emulators are enabled', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: new TransferState() },
          {
            provide: FIREBASE_CONFIG,
            useValue: {
              ...DEFAULT_FIREBASE_CONFIG,
              useEmulators: true,
              recaptchaEnterpriseSiteKey: 'test-site-key',
            },
          },
        ],
      });

      const firebase = TestBed.inject(FirebaseService);
      expect(firebase.canDistinguishPermissionDenied).toBe(true);
    });

    it('returns true when App Check is not configured', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: TransferState, useValue: new TransferState() },
          {
            provide: FIREBASE_CONFIG,
            useValue: {
              ...DEFAULT_FIREBASE_CONFIG,
              useEmulators: false,
              recaptchaEnterpriseSiteKey: '',
            },
          },
        ],
      });

      const firebase = TestBed.inject(FirebaseService);
      expect(firebase.canDistinguishPermissionDenied).toBe(true);
    });
  });
});
