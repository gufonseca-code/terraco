import { PLATFORM_ID, TransferState } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LancamentosService } from './lancamentos.service';

describe('Detail loading signals (BairrosService & LancamentosService)', () => {
  it('sets BairrosService.isLoadingDetail to true synchronously before getFirestore resolves', async () => {
    let resolveFirestore!: (value: null) => void;
    const pendingFirestore = new Promise<null>((resolve) => {
      resolveFirestore = resolve;
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: () => pendingFirestore },
        },
      ],
    });

    const service = TestBed.inject(BairrosService);
    expect(service.isLoadingDetail()).toBe(false);

    const loadPromise = service.loadBySlug('firestore-only-bairro');
    // Must be true synchronously BEFORE getFirestore() resolves to prevent 404 flash.
    expect(service.isLoadingDetail()).toBe(true);

    resolveFirestore(null);
    await loadPromise;
    expect(service.isLoadingDetail()).toBe(false);
  });

  it('sets LancamentosService.isLoadingDetail to true synchronously before getFirestore resolves', async () => {
    let resolveFirestore!: (value: null) => void;
    const pendingFirestore = new Promise<null>((resolve) => {
      resolveFirestore = resolve;
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: TransferState, useValue: new TransferState() },
        {
          provide: FirebaseService,
          useValue: { getFirestore: () => pendingFirestore },
        },
      ],
    });

    const service = TestBed.inject(LancamentosService);
    expect(service.isLoadingDetail()).toBe(false);

    const loadPromise = service.loadBySlug('firestore-only-launch');
    // Must be true synchronously BEFORE getFirestore() resolves to prevent 404 flash.
    expect(service.isLoadingDetail()).toBe(true);

    resolveFirestore(null);
    await loadPromise;
    expect(service.isLoadingDetail()).toBe(false);
  });
});
