import {
  PLATFORM_ID,
  TransferState,
  makeStateKey,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { BairrosService, SERVER_BAIRROS_READER, type ServerBairrosReader } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { FIRESTORE_READ_TIMEOUT_MS } from './firestore.utils';

const BAIRROS_LIST_STATE_KEY = makeStateKey<BairroGuide[]>('terraco:firestore:bairros:list');
const ESTORIL_DETAIL_STATE_KEY = makeStateKey<BairroGuide | null>(
  'terraco:firestore:bairros:detail:estoril',
);

describe('BairrosService', () => {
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
    const remoteEstoril: BairroGuide = {
      ...BAIRROS_BH[0],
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

  it('loads bairros list via serverReader, merges with initialData, and stores in TransferState', async () => {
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
    expect(items[0].slug).toBe('savassi');
    expect(items.some((b) => b.slug === 'estoril')).toBe(true);
    expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    expect(transferState.get(BAIRROS_LIST_STATE_KEY, [])).toEqual(items);
  });

  it('falls back immediately to initialData when serverReader.loadList() rejects', async () => {
    serverReaderMock.loadList.mockRejectedValueOnce(new Error('ADC unavailable'));

    const items = await service.loadBairros();
    const expectedInitial = BAIRROS_BH.filter((b) => b.published !== false);

    expect(serverReaderMock.loadList).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(items).toEqual(expectedInitial);
    expect(transferState.hasKey(BAIRROS_LIST_STATE_KEY)).toBe(true);
    expect(transferState.get(BAIRROS_LIST_STATE_KEY, [])).toEqual(expectedInitial);
  });

  it('resolves with initialData within a single timeout budget when serverReader.loadList() times out', async () => {
    vi.useFakeTimers();
    serverReaderMock.loadList.mockReturnValueOnce(new Promise<BairroGuide[]>(() => undefined));

    const loadPromise = service.loadBairros();
    await vi.advanceTimersByTimeAsync(FIRESTORE_READ_TIMEOUT_MS);
    const items = await loadPromise;

    const expectedInitial = BAIRROS_BH.filter((b) => b.published !== false);
    expect(serverReaderMock.loadList).toHaveBeenCalledTimes(1);
    expect(getFirestoreMock).not.toHaveBeenCalled();
    expect(items).toEqual(expectedInitial);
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
});
