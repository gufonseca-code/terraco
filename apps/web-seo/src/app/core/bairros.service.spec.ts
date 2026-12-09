import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';

describe('BairrosService', () => {
  let service: BairrosService;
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
});
