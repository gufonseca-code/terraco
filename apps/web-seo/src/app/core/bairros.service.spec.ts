import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PLATFORM_ID,
  TransferState,
  makeStateKey,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import {
  BairrosService,
  SERVER_BAIRROS_READER,
  type ServerBairrosReader,
  normalizeBairro,
} from './bairros.service';
import { type BairroGuide, type BairroSummary, toBairroSummary } from './bairros.types';
import { FirebaseService } from './firebase.service';
import { FIRESTORE_READ_TIMEOUT_MS } from './firestore.utils';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroSummary[]>('terraco:firestore:bairros:list');
const ESTORIL_DETAIL_STATE_KEY = makeStateKey<BairroGuide | null>(
  'terraco:firestore:bairros:detail:estoril',
);

describe('BairrosService', () => {
  describe('server platform', () => {
    let service: BairrosService;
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
            provide: SERVER_BAIRROS_READER,
            useValue: serverReaderMock as unknown as ServerBairrosReader,
          },
        ],
      });

      service = TestBed.inject(BairrosService);
      transferState = TestBed.inject(TransferState);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('rejects malformed slugs without querying serverReader or Firestore', async () => {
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

      expect(serverReaderMock.loadBySlug).not.toHaveBeenCalled();
      expect(getFirestoreMock).not.toHaveBeenCalled();
    });

    it('resolves valid lowercase and uppercase neighborhood slugs via serverReader without Client SDK calls', async () => {
      const baseBairro = BAIRROS_BH[0];
      if (!baseBairro) {
        throw new Error('Expected BAIRROS_BH[0] fixture');
      }
      const remoteEstoril: BairroGuide = {
        ...baseBairro,
        slug: 'estoril',
        nome: 'Estoril (Admin)',
      };
      serverReaderMock.loadBySlug.mockResolvedValueOnce(remoteEstoril);

      const lower = await service.loadBySlug('estoril');
      expect(lower?.slug).toBe('estoril');
      expect(lower?.nome).toBe('Estoril (Admin)');

      const upper = await service.loadBySlug('Estoril');
      expect(upper?.slug).toBe('estoril');
      expect(upper?.nome).toBe('Estoril (Admin)');

      expect(serverReaderMock.loadBySlug).toHaveBeenCalledTimes(1);
      expect(serverReaderMock.loadBySlug).toHaveBeenCalledWith('estoril');
      expect(getFirestoreMock).not.toHaveBeenCalled();
      expect(transferState.hasKey(ESTORIL_DETAIL_STATE_KEY)).toBe(true);
      expect(transferState.get(ESTORIL_DETAIL_STATE_KEY, null)?.nome).toBe('Estoril (Admin)');
    });

    it('merges missing media.ogImage fields from BAIRROS_BH on SSR while preserving present Firestore values', async () => {
      const staticEstoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
      const staticPrado = BAIRROS_BH.find((b) => b.slug === 'prado')!;

      const remoteEstorilWithoutOg: BairroGuide = {
        ...staticEstoril,
        nome: 'Estoril (Live)',
        media: {
          url: staticEstoril.media!.url,
          alt: staticEstoril.media!.alt,
          width: staticEstoril.media!.width,
          height: staticEstoril.media!.height,
          caption: staticEstoril.media!.caption,
        },
      };

      const remotePradoWithCustomOg: BairroGuide = {
        ...staticPrado,
        nome: 'Prado (Live)',
        media: {
          ...staticPrado.media!,
          ogImage: 'https://cdn.example.com/prado-custom.jpg',
          ogImageWidth: 1600,
          ogImageHeight: 900,
        },
      };

      serverReaderMock.loadBySlug
        .mockResolvedValueOnce(remoteEstorilWithoutOg)
        .mockResolvedValueOnce(remotePradoWithCustomOg);

      const merged = await service.loadBySlug('estoril');
      expect(merged?.nome).toBe('Estoril (Live)');
      expect(merged?.media?.ogImage).toBe(staticEstoril.media?.ogImage);
      expect(merged?.media?.ogImageWidth).toBe(staticEstoril.media?.ogImageWidth);
      expect(merged?.media?.ogImageHeight).toBe(staticEstoril.media?.ogImageHeight);

      const transferred = transferState.get(ESTORIL_DETAIL_STATE_KEY, null) as unknown as Record<
        string,
        unknown
      > | null;
      expect(transferred).not.toBeNull();
      expect('tituloSeo' in transferred!).toBe(false);
      expect('descricaoSeo' in transferred!).toBe(false);
      expect('published' in transferred!).toBe(false);
      expect('order' in transferred!).toBe(false);
      expect('updatedAt' in transferred!).toBe(false);
      const transferredMedia = transferred!['media'] as Record<string, unknown> | undefined;
      expect(transferredMedia?.['url']).toBe(staticEstoril.media?.url);
      expect('ogImage' in (transferredMedia ?? {})).toBe(false);
      expect('ogImageWidth' in (transferredMedia ?? {})).toBe(false);
      expect('ogImageHeight' in (transferredMedia ?? {})).toBe(false);

      const preserved = await service.loadBySlug('prado');
      expect(preserved?.nome).toBe('Prado (Live)');
      expect(preserved?.media?.ogImage).toBe('https://cdn.example.com/prado-custom.jpg');
      expect(preserved?.media?.ogImageWidth).toBe(1600);
      expect(preserved?.media?.ogImageHeight).toBe(900);
    });

    it('loads bairros list via serverReader, projects to BairroSummary, and stores in TransferState', async () => {
      const remoteBairro: BairroGuide = {
        slug: 'savassi',
        nome: 'Savassi',
        regiao: 'Região Centro-Sul',
        cidade: 'Belo Horizonte',
        uf: 'MG',
        tituloSeo: 'Lançamentos na Savassi | Terraço',
        descricaoSeo: 'Guia da Savassi.',
        resumo: 'Resumo Savassi.',
        mobilidade: 'Mobilidade Savassi.',
        servicos: 'Serviços Savassi.',
        perfilImoveis: 'Perfil Savassi.',
        matchBairros: ['Savassi'],
        faqs: [],
        published: true,
        order: -1,
      };
      serverReaderMock.loadList.mockResolvedValueOnce([remoteBairro]);

      const items = await service.loadBairros();

      expect(serverReaderMock.loadList).toHaveBeenCalledTimes(1);
      expect(getFirestoreMock).not.toHaveBeenCalled();
      expect(items).toEqual([toBairroSummary(remoteBairro)]);
      expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
      expect(transferState.get(BAIRROS_LIST_STATE_KEY, [])).toEqual(items);
    });

    it('falls back immediately to static catalog when serverReader.loadList() rejects', async () => {
      serverReaderMock.loadList.mockRejectedValueOnce(new Error('ADC unavailable'));

      const items = await service.loadBairros();
      const expectedFallback = BAIRROS_BH.filter((b) => b.published !== false).map(toBairroSummary);

      expect(serverReaderMock.loadList).toHaveBeenCalledTimes(1);
      expect(getFirestoreMock).not.toHaveBeenCalled();
      expect(items).toEqual(expectedFallback);
      expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
      expect(transferState.get(BAIRROS_LIST_STATE_KEY, [])).toEqual(expectedFallback);
    });

    it('resolves with static catalog within a single timeout budget when serverReader.loadList() times out', async () => {
      vi.useFakeTimers();
      serverReaderMock.loadList.mockReturnValueOnce(new Promise<BairroGuide[]>(() => undefined));

      const loadPromise = service.loadBairros();
      await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS);
      const items = await loadPromise;

      const expectedFallback = BAIRROS_BH.filter((b) => b.published !== false).map(toBairroSummary);
      expect(serverReaderMock.loadList).toHaveBeenCalledTimes(1);
      expect(getFirestoreMock).not.toHaveBeenCalled();
      expect(items).toEqual(expectedFallback);
      expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    });

    it('falls back to static initialData in a single timeout budget when serverReader.loadBySlug() times out', async () => {
      vi.useFakeTimers();
      serverReaderMock.loadBySlug.mockReturnValueOnce(
        new Promise<BairroGuide | undefined>(() => undefined),
      );

      const detailPromise = service.loadBySlug('estoril');
      await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS);
      const item = await detailPromise;

      expect(serverReaderMock.loadBySlug).toHaveBeenCalledTimes(1);
      expect(getFirestoreMock).not.toHaveBeenCalled();
      expect(item?.slug).toBe('estoril');
      expect(transferState.hasKey(ESTORIL_DETAIL_STATE_KEY)).toBe(true);
    });

    it('does not poison detailCache or TransferState with null when serverReader.loadBySlug() fails for an unknown slug', async () => {
      const unknownKey = makeStateKey<BairroGuide | null>(
        'terraco:firestore:bairros:detail:novo-bairro',
      );
      const baseBairro = BAIRROS_BH[0];
      if (!baseBairro) {
        throw new Error('Expected BAIRROS_BH[0] fixture');
      }
      const recoveredBairro: BairroGuide = {
        ...baseBairro,
        slug: 'novo-bairro',
        nome: 'Novo Bairro',
      };
      serverReaderMock.loadBySlug
        .mockRejectedValueOnce(new Error('transient network timeout'))
        .mockResolvedValueOnce(recoveredBairro);

      await expect(service.loadBySlug('novo-bairro')).resolves.toBeUndefined();
      expect(service.getBySlug('novo-bairro')).toBeUndefined();
      expect(transferState.hasKey(unknownKey)).toBe(false);

      const retried = await service.loadBySlug('novo-bairro');
      expect(retried?.nome).toBe('Novo Bairro');
      expect(serverReaderMock.loadBySlug).toHaveBeenCalledTimes(2);
      expect(transferState.get(unknownKey, null)?.nome).toBe('Novo Bairro');
    });

    it('serializes only BairroSummary fields into TransferState and omits detail-only fields', async () => {
      const list = await service.loadBairros();
      expect(list.length).toBeGreaterThan(0);

      const stored = transferState.get(BAIRROS_LIST_STATE_KEY, []);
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
      browserTransferState.set(BAIRROS_LIST_STATE_KEY, [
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
      expect(items[0]?.slug).toBe('estoril');
      expect(browserFirestoreMock).not.toHaveBeenCalled();
      expect(browserService.getBySlug('estoril')).toBeUndefined();
    });
  });

  it('does not statically import BAIRROS_BH in bairros.service.ts', () => {
    const source = readFileSync(resolve(import.meta.dirname, 'bairros.service.ts'), 'utf8');
    expect(source).not.toMatch(/import\s+[\s\S]*?from\s+['"]\.\/bairros\.data['"]/);
  });

  describe('normalizeBairro', () => {
    it('safely filters malformed arrays and invalid nested media/faq objects', () => {
      const normalized = normalizeBairro('savassi', {
        slug: 'savassi',
        nome: 'Savassi',
        matchBairros: ['Savassi', '', null, 42],
        nearbyBairros: ['Funcionários', {}, 99],
        media: {
          url: '/images/savassi.webp',
          alt: 123,
          width: 'invalid',
          height: -10,
          caption: null,
          ogImage: '/images/og/savassi.jpg',
          ogImageWidth: 1200,
          ogImageHeight: 'bad',
        },
        faqs: [
          { pergunta: 'Como é morar na Savassi?', resposta: 'Excelente.' },
          { pergunta: '', resposta: 'Sem pergunta' },
          { pergunta: 'Sem resposta', resposta: 123 },
          null,
        ],
      });

      expect(normalized.matchBairros).toEqual(['Savassi']);
      expect(normalized.nearbyBairros).toEqual(['Funcionários']);
      expect(normalized.media).toEqual({
        url: '/images/savassi.webp',
        alt: '',
        width: 800,
        height: 480,
        caption: '',
        ogImage: '/images/og/savassi.jpg',
        ogImageWidth: 1200,
      });
      expect(normalized.faqs).toEqual([
        { pergunta: 'Como é morar na Savassi?', resposta: 'Excelente.' },
      ]);

      const withoutMedia = normalizeBairro('savassi', {
        slug: 'savassi',
        nome: 'Savassi',
        media: { url: '   ' },
      });
      expect(withoutMedia.media).toBeUndefined();
    });

    it('preserves all valid nested objects across bundled BAIRROS_BH records', () => {
      for (const bairro of BAIRROS_BH) {
        const normalized = normalizeBairro(
          bairro.slug,
          bairro as unknown as Record<string, unknown>,
        );
        expect(normalized.slug).toBe(bairro.slug);
        expect(normalized.matchBairros).toEqual(bairro.matchBairros);
        expect(normalized.nearbyBairros).toEqual(bairro.nearbyBairros);
        expect(normalized.media).toEqual(bairro.media);
        expect(normalized.faqs).toEqual(bairro.faqs);
      }
    });
  });
});
