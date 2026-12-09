import {
  PLATFORM_ID,
  TransferState,
  makeStateKey,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroGuide[]>('terraco:firestore:bairros:list');

describe('BairrosService', () => {
  describe('server platform', () => {
    let service: BairrosService;
    let transferState: TransferState;
    let getFirestoreMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      getFirestoreMock = vi.fn().mockResolvedValue(null);

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreMock } },
        ],
      });

      service = TestBed.inject(BairrosService);
      transferState = TestBed.inject(TransferState);
    });

    it('rejects malformed slugs without querying Firestore', async () => {
      const invalidSlugs = [
        '',
        'estoril/internal/canary-doc',
        'estoril%2Finternal%2Fcanary-doc',
        '.',
        '..',
        ' estoril',
        'estoril ',
        'estoril bh',
      ];

      for (const slug of invalidSlugs) {
        await expect(service.loadBySlug(slug)).resolves.toBeUndefined();
        expect(service.getBySlug(slug)).toBeUndefined();
      }

      expect(getFirestoreMock).not.toHaveBeenCalled();
    });

    it('resolves valid lowercase and uppercase neighborhood slugs', async () => {
      const lower = await service.loadBySlug('estoril');
      expect(lower?.slug).toBe('estoril');

      const upper = await service.loadBySlug('Estoril');
      expect(upper?.slug).toBe('estoril');
      expect(getFirestoreMock).toHaveBeenCalledTimes(1);
    });

    it('queries Firestore and populates TransferState on loadBairros()', async () => {
      const items = await service.loadBairros();

      expect(getFirestoreMock).toHaveBeenCalledTimes(1);
      expect(items.length).toBeGreaterThan(0);
      expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
      expect(transferState.get(BAIRROS_LIST_STATE_KEY, [])).toEqual(items);
    });
  });

  describe('browser platform', () => {
    let service: BairrosService;
    let getFirestoreMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      getFirestoreMock = vi.fn().mockResolvedValue(null);

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: FirebaseService, useValue: { getFirestore: getFirestoreMock } },
        ],
      });

      service = TestBed.inject(BairrosService);
    });

    it('resolves bundled data on loadBairros() without calling Firestore', async () => {
      const expected = BAIRROS_BH.filter((b) => b.published !== false);

      const result = await service.loadBairros();
      await Promise.resolve();

      expect(result).toEqual(expected);
      expect(service.bairros()).toEqual(expected);
      expect(getFirestoreMock).not.toHaveBeenCalled();
    });

    it('resolves bundled slug on loadBySlug() without calling Firestore and updates signal', async () => {
      const result = await service.loadBySlug('estoril');
      await Promise.resolve();

      expect(result?.slug).toBe('estoril');
      expect(service.bairros().some((item) => item.slug === 'estoril')).toBe(true);
      expect(service.getBySlug('estoril')?.slug).toBe('estoril');
      expect(getFirestoreMock).not.toHaveBeenCalled();
    });

    it('falls back to Firestore on loadBySlug() for unknown dynamic slugs', async () => {
      const result = await service.loadBySlug('unknown-dynamic-slug');

      expect(result).toBeUndefined();
      expect(getFirestoreMock).toHaveBeenCalledTimes(1);
    });
  });
});
