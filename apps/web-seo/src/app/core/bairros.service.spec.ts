import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLATFORM_ID,
  TransferState,
  makeStateKey,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService } from './bairros.service';
import { type BairroSummary, toBairroSummary } from './bairros.types';
import { FirebaseService } from './firebase.service';

const BAIRROS_LIST_KEY = makeStateKey<BairroSummary[]>('terraco:firestore:bairros:list');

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
      expect(transferState.hasKey(BAIRROS_LIST_KEY)).toBe(true);
      expect(transferState.get(BAIRROS_LIST_KEY, [])).toEqual(items);
    });

    it('serializes only BairroSummary fields into TransferState and omits detail-only fields', async () => {
      const list = await service.loadBairros();
      expect(list.length).toBeGreaterThan(0);

      const stored = transferState.get(BAIRROS_LIST_KEY, []);
      expect(stored.length).toBe(list.length);

      for (const entry of stored) {
        const record = entry as unknown as Record<string, unknown>;
        for (const forbiddenKey of [
          'faqs',
          'servicos',
          'perfilImoveis',
          'tituloSeo',
          'descricaoSeo',
          'uf',
        ]) {
          expect(forbiddenKey in record).toBe(false);
        }
        expect(record['slug']).toBeTruthy();
        expect(record['nome']).toBeTruthy();
        expect(record['resumo']).toBeTruthy();
        expect(record['mobilidade']).toBeTruthy();
      }
    });

    it('keeps list hydration decoupled from detailCache so loadBySlug resolves full BairroGuide', async () => {
      await service.loadBairros();
      expect(service.getBySlug('estoril')).toBeUndefined();

      const detail = await service.loadBySlug('estoril');
      expect(detail?.slug).toBe('estoril');
      expect(detail?.faqs.length).toBeGreaterThan(0);
      expect(detail?.servicos).toBeTruthy();
      expect(detail?.perfilImoveis).toBeTruthy();
      expect(detail?.tituloSeo).toBeTruthy();
      expect(service.getBySlug('estoril')?.faqs.length).toBeGreaterThan(0);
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
      const expected = BAIRROS_BH.filter((b) => b.published !== false).map(toBairroSummary);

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

    it('hydrates summary list from TransferState on browser with 0 Firestore reads', async () => {
      TestBed.resetTestingModule();
      const browserTransferState = new TransferState();
      browserTransferState.set(BAIRROS_LIST_KEY, [
        {
          slug: 'estoril',
          nome: 'Estoril',
          regiao: 'Região Oeste',
          cidade: 'Belo Horizonte',
          resumo: 'Resumo',
          mobilidade: 'Mobilidade',
          matchBairros: ['Estoril'],
        },
      ]);
      const browserFirestoreMock = vi.fn().mockResolvedValue(null);

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'browser' },
          { provide: TransferState, useValue: browserTransferState },
          { provide: FirebaseService, useValue: { getFirestore: browserFirestoreMock } },
        ],
      });

      const browserService = TestBed.inject(BairrosService);
      const items = await browserService.loadBairros();

      expect(items).toHaveLength(1);
      expect(items[0].slug).toBe('estoril');
      expect(browserFirestoreMock).not.toHaveBeenCalled();
      expect(browserService.getBySlug('estoril')).toBeUndefined();
    });
  });

  it('does not statically import BAIRROS_BH in bairros.service.ts', () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(resolve(currentDir, 'bairros.service.ts'), 'utf8');
    expect(source).not.toMatch(/import\s+[\s\S]*?from\s+['"]\.\/bairros\.data['"]/);
  });
});
