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

  it('exposes Brumadinho 165 updated BMO price table, areas, parking, and availability', async () => {
    const brumadinho = await service.loadBySlug('brumadinho-165');
    expect(brumadinho).toBeDefined();
    expect(brumadinho?.precoAPartirDe).toBe(312000);
    expect(brumadinho?.precoMetroQuadrado).toBeUndefined();
    expect(brumadinho?.precoObservacao).toBe('Tabela BMO Participações, sujeita a alteração');
    expect(brumadinho?.metragem).toBe('28,11 a 43,20 m²');
    expect(brumadinho?.vagas).toBe('15 carro (1 PNE) e 16 moto (opcionais)');
    expect(brumadinho?.disponibilidade?.disponiveis).toBe(12);
    expect(brumadinho?.disponibilidade?.total).toBe(31);
    expect(brumadinho?.entrega).toBeUndefined();
  });

  it('derives quickNeighborhoods from published launches sorted in pt-BR', () => {
    const neighborhoods = service.quickNeighborhoods();
    expect(neighborhoods.length).toBeGreaterThan(0);
    const sorted = [...neighborhoods].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    expect(neighborhoods).toEqual(sorted);
  });
});
