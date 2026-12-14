import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FirebaseService } from './firebase.service';
import {
  DEFAULT_FIREBASE_CONFIG,
  FIREBASE_CONFIG,
  type FirebaseEnvironmentConfig,
  resolveFirebaseEnvConfig,
} from './site.config';

const firebaseAppMocks = vi.hoisted(() => ({
  getApp: vi.fn(),
  getApps: vi.fn(() => []),
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
}));

const firestoreMocks = vi.hoisted(() => ({
  connectFirestoreEmulator: vi.fn(),
  getFirestore: vi.fn(() => ({ __type: 'firestore' })),
}));

vi.mock('firebase/app', () => firebaseAppMocks);
vi.mock('firebase/firestore', () => firestoreMocks);

const FIREBASE_CONFIG_STATE_KEY =
  makeStateKey<FirebaseEnvironmentConfig>('terraco:firebase-config');

describe('FirebaseService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebaseAppMocks.getApps.mockReturnValue([]);
    firebaseAppMocks.initializeApp.mockReturnValue({ name: '[DEFAULT]' });
    firestoreMocks.getFirestore.mockImplementation(() => ({ __type: 'firestore' }));
  });

  function createService(
    config: FirebaseEnvironmentConfig,
    platformId: 'browser' | 'server' = 'server',
  ): { service: FirebaseService; transferState: TransferState } {
    const transferState = new TransferState();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: platformId },
        { provide: TransferState, useValue: transferState },
        { provide: FIREBASE_CONFIG, useValue: config },
      ],
    });

    return {
      service: TestBed.inject(FirebaseService),
      transferState,
    };
  }

  describe('SSR TransferState serialization', () => {
    it('omits authHost and storageHost from transferred emulator config', () => {
      const { transferState } = createService(DEFAULT_FIREBASE_CONFIG, 'server');

      expect(transferState.hasKey(FIREBASE_CONFIG_STATE_KEY)).toBe(true);
      const transferred = transferState.get(FIREBASE_CONFIG_STATE_KEY, null);
      expect(transferred).not.toBeNull();
      expect(transferred?.emulators).toEqual({
        firestoreHost: '127.0.0.1:8080',
      });
      expect(transferred?.emulators).not.toHaveProperty('authHost');
      expect(transferred?.emulators).not.toHaveProperty('storageHost');
    });

    it('resolves firestoreHost from env without adding authHost or storageHost', () => {
      const originalHost = process.env['FIRESTORE_EMULATOR_HOST'];
      const originalNgHost = process.env['NG_APP_FIRESTORE_EMULATOR_HOST'];

      try {
        process.env['FIRESTORE_EMULATOR_HOST'] = '127.0.0.1:8099';
        delete process.env['NG_APP_FIRESTORE_EMULATOR_HOST'];

        const resolved = resolveFirebaseEnvConfig(DEFAULT_FIREBASE_CONFIG);
        expect(resolved.useEmulators).toBe(true);
        expect(resolved.emulators).toEqual({
          firestoreHost: '127.0.0.1:8099',
        });
        expect(resolved.emulators).not.toHaveProperty('authHost');
        expect(resolved.emulators).not.toHaveProperty('storageHost');
      } finally {
        if (originalHost === undefined) {
          delete process.env['FIRESTORE_EMULATOR_HOST'];
        } else {
          process.env['FIRESTORE_EMULATOR_HOST'] = originalHost;
        }
        if (originalNgHost === undefined) {
          delete process.env['NG_APP_FIRESTORE_EMULATOR_HOST'];
        } else {
          process.env['NG_APP_FIRESTORE_EMULATOR_HOST'] = originalNgHost;
        }
      }
    });
  });

  describe('getFirestore emulator connection', () => {
    it('connects to the configured emulators.firestoreHost when useEmulators is true', async () => {
      const fakeDb = { __type: 'firestore', id: 'custom-host' };
      firestoreMocks.getFirestore.mockReturnValue(fakeDb);

      const { service } = createService(
        {
          ...DEFAULT_FIREBASE_CONFIG,
          useEmulators: true,
          emulators: {
            firestoreHost: 'localhost:9080',
          },
        },
        'server',
      );

      const db = await service.getFirestore();

      expect(db).toBe(fakeDb);
      expect(firestoreMocks.connectFirestoreEmulator).toHaveBeenCalledTimes(1);
      expect(firestoreMocks.connectFirestoreEmulator).toHaveBeenCalledWith(
        fakeDb,
        'localhost',
        9080,
      );
    });

    it('falls back to 127.0.0.1:8080 when useEmulators is true and emulators.firestoreHost is omitted', async () => {
      const fakeDb = { __type: 'firestore', id: 'default-host' };
      firestoreMocks.getFirestore.mockReturnValue(fakeDb);

      const { service } = createService(
        {
          ...DEFAULT_FIREBASE_CONFIG,
          useEmulators: true,
          emulators: undefined,
        },
        'server',
      );

      const db = await service.getFirestore();

      expect(db).toBe(fakeDb);
      expect(firestoreMocks.connectFirestoreEmulator).toHaveBeenCalledTimes(1);
      expect(firestoreMocks.connectFirestoreEmulator).toHaveBeenCalledWith(
        fakeDb,
        '127.0.0.1',
        8080,
      );
    });

    it('does not connect to the Firestore emulator when useEmulators is false', async () => {
      const fakeDb = { __type: 'firestore', id: 'prod-db' };
      firestoreMocks.getFirestore.mockReturnValue(fakeDb);

      const { service } = createService(
        {
          ...DEFAULT_FIREBASE_CONFIG,
          useEmulators: false,
        },
        'server',
      );

      const db = await service.getFirestore();

      expect(db).toBe(fakeDb);
      expect(firestoreMocks.connectFirestoreEmulator).not.toHaveBeenCalled();
    });
  });
});
