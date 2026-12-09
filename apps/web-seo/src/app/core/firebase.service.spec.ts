import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FirebaseService } from './firebase.service';
import { FIREBASE_CONFIG, type FirebaseEnvironmentConfig } from './site.config';

const {
  getAppMock,
  getAppsMock,
  initializeAppMock,
  initializeAppCheckMock,
  ReCaptchaEnterpriseProviderMock,
  getFirestoreMock,
  connectFirestoreEmulatorMock,
} = vi.hoisted(() => ({
  getAppMock: vi.fn(),
  getAppsMock: vi.fn(),
  initializeAppMock: vi.fn(),
  initializeAppCheckMock: vi.fn(),
  ReCaptchaEnterpriseProviderMock: vi.fn(),
  getFirestoreMock: vi.fn(),
  connectFirestoreEmulatorMock: vi.fn(),
}));

vi.mock('firebase/app', () => ({
  getApp: getAppMock,
  getApps: getAppsMock,
  initializeApp: initializeAppMock,
}));

vi.mock('firebase/app-check', () => ({
  initializeAppCheck: initializeAppCheckMock,
  ReCaptchaEnterpriseProvider: ReCaptchaEnterpriseProviderMock,
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: getFirestoreMock,
  connectFirestoreEmulator: connectFirestoreEmulatorMock,
}));

const TEST_FIREBASE_CONFIG: FirebaseEnvironmentConfig = {
  apiKey: 'test-api-key',
  authDomain: 'test-project.firebaseapp.com',
  projectId: 'test-project',
  storageBucket: 'test-project.firebasestorage.app',
  messagingSenderId: '123456789',
  appId: '1:123456789:web:abcdef',
  firestoreDatabaseId: '(default)',
  recaptchaEnterpriseSiteKey: 'test-recaptcha-site-key',
  appCheckDebugToken: true,
  useEmulators: false,
};

describe('FirebaseService', () => {
  let service: FirebaseService;

  beforeEach(() => {
    vi.clearAllMocks();

    const fakeApp = { name: '[DEFAULT]' };
    const fakeAppCheck = { app: fakeApp };
    const fakeDb = { app: fakeApp, type: 'firestore' };

    getAppsMock.mockReturnValue([]);
    getAppMock.mockReturnValue(fakeApp);
    initializeAppMock.mockReturnValue(fakeApp);
    ReCaptchaEnterpriseProviderMock.mockImplementation(function (
      this: { siteKey?: string },
      siteKey: string,
    ) {
      this.siteKey = siteKey;
    });
    initializeAppCheckMock.mockReturnValue(fakeAppCheck);
    getFirestoreMock.mockReturnValue(fakeDb);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: FIREBASE_CONFIG, useValue: TEST_FIREBASE_CONFIG },
      ],
    });

    service = TestBed.inject(FirebaseService);
  });

  afterEach(() => {
    delete (globalThis as Record<string, unknown>)['FIREBASE_APPCHECK_DEBUG_TOKEN'];
  });

  it('deduplicates concurrent getFirestore() calls into a single initializeApp, initializeAppCheck, and getFirestore invocation', async () => {
    const callOrder: string[] = [];
    initializeAppMock.mockImplementation(() => {
      callOrder.push('initializeApp');
      return { name: '[DEFAULT]' };
    });
    initializeAppCheckMock.mockImplementation((app: unknown) => {
      callOrder.push('initializeAppCheck');
      return { app };
    });
    getFirestoreMock.mockImplementation((app: unknown) => {
      callOrder.push('getFirestore');
      return { app, type: 'firestore' };
    });

    const [first, second] = await Promise.all([service.getFirestore(), service.getFirestore()]);

    expect(first).toBeTruthy();
    expect(first).toBe(second);
    expect(initializeAppMock).toHaveBeenCalledTimes(1);
    expect(initializeAppCheckMock).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['initializeApp', 'initializeAppCheck', 'getFirestore']);
  });

  it('clears in-flight promise on rejection so a subsequent retry succeeds', async () => {
    initializeAppMock.mockImplementationOnce(() => {
      throw new Error('transient app init failure');
    });

    await expect(service.getFirestore()).rejects.toThrow('transient app init failure');

    const db = await service.getFirestore();
    expect(db).toBeTruthy();
    expect(initializeAppMock).toHaveBeenCalledTimes(2);
    expect(initializeAppCheckMock).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).toHaveBeenCalledTimes(1);
  });

  it('clears in-flight app check promise on rejection so a subsequent retry succeeds', async () => {
    initializeAppCheckMock.mockImplementationOnce(() => {
      throw new Error('transient app check failure');
    });

    await expect(service.getFirestore()).rejects.toThrow('transient app check failure');

    const db = await service.getFirestore();
    expect(db).toBeTruthy();
    expect(initializeAppMock).toHaveBeenCalledTimes(1);
    expect(initializeAppCheckMock).toHaveBeenCalledTimes(2);
    expect(getFirestoreMock).toHaveBeenCalledTimes(1);
  });
});
