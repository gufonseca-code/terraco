import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirebaseService } from './firebase.service';
import {
  LancamentosService,
  SERVER_LAUNCHES_READER,
  type ServerLaunchesReader,
} from './lancamentos.service';

describe('LancamentosService', () => {
  let service: LancamentosService;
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
          provide: SERVER_LAUNCHES_READER,
          useValue: serverReaderMock as unknown as ServerLaunchesReader,
        },
      ],
    });

    service = TestBed.inject(LancamentosService);
  });

  it('rejects malformed slugs without querying serverReader or Firestore', async () => {
    const invalidSlugs = [
      '',
      'prime-view/internal/canary-doc',
      'prime-view%2Finternal%2Fcanary-doc',
      '.',
      '..',
      ' prime-view',
      'prime-view ',
      'prime view',
      'Prime-View',
    ];

    for (const slug of invalidSlugs) {
      await expect(service.loadBySlug(slug)).resolves.toBeUndefined();
      expect(service.getBySlug(slug)).toBeUndefined();
    }

    expect(serverReaderMock.loadBySlug).not.toHaveBeenCalled();
    expect(getFirestoreMock).not.toHaveBeenCalled();
  });

  it('resolves valid lowercase kebab-case slugs via serverReader', async () => {
    serverReaderMock.loadBySlug.mockResolvedValueOnce({
      slug: 'prime-view',
      nome: 'Prime View',
      tagline: '',
      bairro: 'Estoril',
      cidade: 'Belo Horizonte',
      uf: 'MG',
      endereco: '',
      badge: 'Lançamento',
      tags: [],
      quartos: '',
      metragem: '',
      tipologias: '',
      vagas: '',
      resumo: '',
      corCapa: 'moss',
      imagem: '',
      imagemWidth: 1024,
      imagemHeight: 614,
      imagemAlt: '',
      diferenciais: [],
      whatsappMensagem: '',
      published: true,
    });

    const result = await service.loadBySlug('prime-view');

    expect(serverReaderMock.loadBySlug).toHaveBeenCalledWith('prime-view');
    expect(result?.slug).toBe('prime-view');
  });
});
