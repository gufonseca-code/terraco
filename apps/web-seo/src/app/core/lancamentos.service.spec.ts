import { TestBed } from '@angular/core/testing';
import { LANCAMENTOS } from './lancamentos.data';
import { LancamentosService } from './lancamentos.service';

describe('LancamentosService', () => {
  let service: LancamentosService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    service = TestBed.inject(LancamentosService);
  });

  it('exposes published static launches sorted by order', async () => {
    const expectedPublished = LANCAMENTOS.filter((item) => item.published !== false).sort(
      (a, b) => (a.order ?? 999) - (b.order ?? 999),
    );

    expect(service.lancamentos().map((item) => item.slug)).toEqual(
      expectedPublished.map((item) => item.slug),
    );

    const summaries = await service.loadLancamentos();
    expect(summaries).toEqual(service.lancamentos());

    const full = await service.loadFullLancamentos();
    expect(full.map((item) => item.slug)).toEqual(expectedPublished.map((item) => item.slug));
  });

  it('resolves known launch by slug and returns undefined for unknown or blank slugs', async () => {
    const primeView = await service.loadBySlug('prime-view');
    expect(primeView?.slug).toBe('prime-view');
    expect(service.getBySlug('  prime-view  ')?.slug).toBe('prime-view');

    expect(await service.loadBySlug('   ')).toBeUndefined();
    expect(service.getBySlug('   ')).toBeUndefined();
    expect(await service.loadBySlug('non-existent-launch')).toBeUndefined();
  });

  it('keeps Brumadinho 165 at R$ 10.456/m² without precoAPartirDe', async () => {
    const brumadinho = await service.loadBySlug('brumadinho-165');
    expect(brumadinho).toBeDefined();
    expect(brumadinho?.precoMetroQuadrado).toBe('R$ 10.456/m²');
    expect(brumadinho?.precoObservacao).toBe('Valor de referência do book. Sujeito a alteração');
    expect(brumadinho?.precoAPartirDe).toBeUndefined();
  });

  it('derives quickNeighborhoods from published launches sorted in pt-BR', () => {
    const neighborhoods = service.quickNeighborhoods();
    expect(neighborhoods.length).toBeGreaterThan(0);
    const sorted = [...neighborhoods].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    expect(neighborhoods).toEqual(sorted);
  });
});
