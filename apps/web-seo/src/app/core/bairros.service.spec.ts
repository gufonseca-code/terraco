import { TestBed } from '@angular/core/testing';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService } from './bairros.service';

describe('BairrosService', () => {
  let service: BairrosService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    service = TestBed.inject(BairrosService);
  });

  it('exposes published static bairros sorted by order', async () => {
    const expectedPublished = BAIRROS_BH.filter((item) => item.published !== false).sort(
      (a, b) => (a.order ?? 999) - (b.order ?? 999),
    );

    expect(service.bairros().map((item) => item.slug)).toEqual(
      expectedPublished.map((item) => item.slug),
    );

    const summaries = await service.loadBairros();
    expect(summaries).toEqual(service.bairros());

    const full = await service.loadFullBairros();
    expect(full.map((item) => item.slug)).toEqual(expectedPublished.map((item) => item.slug));
  });

  it('normalizes slug whitespace and casing in loadBySlug and getBySlug', async () => {
    const result = await service.loadBySlug('  ESTORIL  ');
    expect(result?.slug).toBe('estoril');
    expect(service.getBySlug(' Estoril ')?.slug).toBe('estoril');
    expect(await service.loadBySlug('   ')).toBeUndefined();
    expect(service.getBySlug('   ')).toBeUndefined();
    expect(await service.loadBySlug('non-existent-bairro')).toBeUndefined();
  });
});
