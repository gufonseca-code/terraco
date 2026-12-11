import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { BAIRROS_BH } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { ORGANIZATION_ID, SeoService, WEBSITE_ID } from './seo.service';

interface JsonLdGraphPayload {
  '@context': string;
  '@graph': Record<string, unknown>[];
}

function collectIdRefs(node: unknown, refs: Set<string>): void {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectIdRefs(item, refs);
    }
    return;
  }
  const record = node as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 1 && keys[0] === '@id' && typeof record['@id'] === 'string') {
    refs.add(record['@id']);
    return;
  }
  for (const value of Object.values(record)) {
    collectIdRefs(value, refs);
  }
}

function assertSelfContainedGraph(payload: JsonLdGraphPayload): void {
  const definedIds = new Set<string>();
  for (const node of payload['@graph']) {
    if (typeof node['@id'] === 'string') {
      definedIds.add(node['@id']);
    }
  }
  const refs = new Set<string>();
  collectIdRefs(payload['@graph'], refs);
  const dangling = Array.from(refs).filter((ref) => !definedIds.has(ref));
  expect(dangling).toEqual([]);
}

describe('SeoService JSON-LD', () => {
  let service: SeoService;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
  });

  function readJsonLd(scriptId: string): JsonLdGraphPayload {
    const script = doc.getElementById(scriptId);
    expect(script).toBeTruthy();
    return JSON.parse(script?.textContent ?? '{}') as JsonLdGraphPayload;
  }

  it('emits self-contained @graph on home, lancamentos, and bairros pages with zero dangling @id references', () => {
    service.updateHomeMeta();
    const homeGraph = readJsonLd('terraco-home-jsonld');
    assertSelfContainedGraph(homeGraph);

    service.updateLancamentosMeta(LANCAMENTOS);
    const lancamentosGraph = readJsonLd('terraco-lancamentos-jsonld');
    assertSelfContainedGraph(lancamentosGraph);
    expect(lancamentosGraph['@graph'].some((n) => n['@id'] === ORGANIZATION_ID)).toBe(true);
    expect(lancamentosGraph['@graph'].some((n) => n['@id'] === WEBSITE_ID)).toBe(true);

    service.updateBairrosIndexMeta(BAIRROS_BH);
    const bairrosGraph = readJsonLd('terraco-bairros-jsonld');
    assertSelfContainedGraph(bairrosGraph);
    expect(bairrosGraph['@graph'].some((n) => n['@id'] === ORGANIZATION_ID)).toBe(true);
    expect(bairrosGraph['@graph'].some((n) => n['@id'] === WEBSITE_ID)).toBe(true);
  });

  it('emits FloorPlan-only floorSize and separates dateModified from datePosted on launch detail JSON-LD', () => {
    const launchWithTimestamps: Lancamento = {
      ...LANCAMENTOS[0],
      updatedAt: '2026-12-10T12:00:00.000Z',
      publishedAt: undefined,
    };

    service.updateLancamentoDetailMeta(launchWithTimestamps);
    const payload = readJsonLd('launch-jsonld');
    assertSelfContainedGraph(payload);

    const listing = payload['@graph'].find((n) => n['@type'] === 'RealEstateListing') as Record<
      string,
      unknown
    >;
    expect(listing).toBeDefined();
    expect(listing['dateModified']).toBe('2026-12-10T12:00:00.000Z');
    expect(listing['datePosted']).toBeUndefined();

    const complex = listing['mainEntity'] as Record<string, unknown>;
    expect(complex['@type']).toBe('ApartmentComplex');
    expect(complex['floorSize']).toBeUndefined();
    const floorPlans = complex['accommodationFloorPlan'] as Record<string, unknown>[];
    expect(Array.isArray(floorPlans)).toBe(true);
    expect(floorPlans.length).toBeGreaterThan(0);
    expect(floorPlans.every((fp) => fp['@type'] === 'FloorPlan')).toBe(true);

    // When publishedAt is provided, datePosted is emitted distinctly from dateModified
    service.updateLancamentoDetailMeta({
      ...launchWithTimestamps,
      publishedAt: '2026-11-01T00:00:00.000Z',
    });
    const payloadWithPublished = readJsonLd('launch-jsonld');
    const listingWithPublished = payloadWithPublished['@graph'].find(
      (n) => n['@type'] === 'RealEstateListing',
    ) as Record<string, unknown>;
    expect(listingWithPublished['datePosted']).toBe('2026-11-01T00:00:00.000Z');
    expect(listingWithPublished['dateModified']).toBe('2026-12-10T12:00:00.000Z');
  });

  it('emits a summary FloorPlan fallback when plantas is empty and metragem is valid', () => {
    const launchWithoutPlantas: Lancamento = {
      ...LANCAMENTOS[0],
      plantas: [],
      metragem: '50 a 80 m²',
    };

    service.updateLancamentoDetailMeta(launchWithoutPlantas);
    const payload = readJsonLd('launch-jsonld');
    assertSelfContainedGraph(payload);

    const listing = payload['@graph'].find((n) => n['@type'] === 'RealEstateListing') as Record<
      string,
      unknown
    >;
    const complex = listing['mainEntity'] as Record<string, unknown>;
    expect(complex['floorSize']).toBeUndefined();
    const floorPlans = complex['accommodationFloorPlan'] as Record<string, unknown>[];
    expect(floorPlans).toHaveLength(1);
    expect(floorPlans[0]['@type']).toBe('FloorPlan');
    expect(floorPlans[0]['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 50,
      maxValue: 80,
      unitCode: 'MTK',
    });
  });
});
