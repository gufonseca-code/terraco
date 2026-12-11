import { describe, expect, it } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { LANCAMENTOS } from './lancamentos.data';
import {
  buildBairroJsonLd,
  buildBairrosJsonLd,
  buildComparisonJsonLd,
  buildHomeJsonLd,
  buildLancamentosJsonLd,
  buildLaunchJsonLd,
  buildLegalJsonLd,
  resolveLaunchOfferAvailability,
} from './seo-jsonld.builders';
import {
  ORGANIZATION_ID,
  SITE_LOGO_URL,
  SITE_NAME,
  SITE_TELEPHONE,
  SITE_URL,
  WEBSITE_ID,
} from './site.config';

describe('seo-jsonld.builders', () => {
  it('builds home JSON-LD with RealEstateAgent and WebSite', () => {
    const payload = buildHomeJsonLd('Descrição teste');
    const graph = payload['@graph'] as Record<string, unknown>[];

    expect(payload['@context']).toBe('https://schema.org');
    expect(graph).toHaveLength(2);
    expect(graph[0]?.['@type']).toBe('RealEstateAgent');
    expect(graph[1]?.['@type']).toBe('WebSite');
  });

  it('builds launches and bairros collection JSON-LD using canonical URLs', () => {
    const launchesGraph = buildLancamentosJsonLd('Descrição lançamentos', LANCAMENTOS)[
      '@graph'
    ] as Record<string, unknown>[];
    expect(launchesGraph[0]?.['url']).toBe(`${SITE_URL}/lancamentos`);

    const bairrosGraph = buildBairrosJsonLd('Descrição bairros', BAIRROS_BH)['@graph'] as Record<
      string,
      unknown
    >[];
    expect(bairrosGraph[0]?.['url']).toBe(`${SITE_URL}/bairros`);
  });

  it('builds bairro JSON-LD with absolute launch image URLs and omits ItemList when launches is empty', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const firstLaunch = LANCAMENTOS[0]!;
    const externalLaunch = {
      ...firstLaunch,
      imagem: 'https://cdn.example.com/launches/custom.webp',
    };

    const withLaunches = buildBairroJsonLd(estoril, [externalLaunch])['@graph'] as Record<
      string,
      unknown
    >[];
    const itemList = withLaunches.find((node) => node['@type'] === 'ItemList');
    const firstListItem = (itemList?.['itemListElement'] as Record<string, unknown>[])[0];
    const listing = firstListItem?.['item'] as Record<string, unknown> | undefined;

    expect(listing?.['image']).toBe('https://cdn.example.com/launches/custom.webp');

    const withoutLaunches = buildBairroJsonLd(estoril)['@graph'] as Record<string, unknown>[];
    expect(withoutLaunches.find((node) => node['@type'] === 'ItemList')).toBeUndefined();
    expect(withoutLaunches.find((node) => node['@type'] === 'BreadcrumbList')).toBeDefined();
    expect(withoutLaunches.find((node) => node['@type'] === 'FAQPage')).toBeDefined();
  });

  it('builds launch detail JSON-LD with property-specific FAQs and unique FAQPage payloads across launches', () => {
    const questionSignatures = new Set<string>();

    for (const launch of LANCAMENTOS) {
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const faq = graph.find((node) => node['@type'] === 'FAQPage');
      const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
      const mainEntity = (faq?.['mainEntity'] ?? []) as {
        name?: string;
        acceptedAnswer?: { text?: string };
      }[];

      expect(launch.faqs?.length).toBeGreaterThanOrEqual(3);
      expect(mainEntity).toHaveLength(launch.faqs!.length);
      expect(mainEntity.map((entry) => entry.name)).toEqual(launch.faqs!.map((f) => f.pergunta));
      expect(mainEntity.map((entry) => entry.acceptedAnswer?.text)).toEqual(
        launch.faqs!.map((f) => f.resposta),
      );
      expect(String(listing?.['image'])).toMatch(new RegExp(`^${SITE_URL}/`));

      const signature = JSON.stringify(mainEntity.map((entry) => entry.name));
      expect(questionSignatures.has(signature)).toBe(false);
      questionSignatures.add(signature);
    }
  });

  it('omits FAQPage node from launch detail JSON-LD when item.faqs is empty or undefined', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const withoutFaqs = buildLaunchJsonLd({ ...baseLaunch, faqs: undefined })['@graph'] as Record<
      string,
      unknown
    >[];
    const withEmptyFaqs = buildLaunchJsonLd({ ...baseLaunch, faqs: [] })['@graph'] as Record<
      string,
      unknown
    >[];

    expect(withoutFaqs.find((node) => node['@type'] === 'FAQPage')).toBeUndefined();
    expect(withEmptyFaqs.find((node) => node['@type'] === 'FAQPage')).toBeUndefined();
  });

  it('builds legal JSON-LD with WebPage and BreadcrumbList', () => {
    const graph = buildLegalJsonLd(
      '/privacidade',
      `Política de Privacidade | ${SITE_NAME}`,
      'Política de Privacidade',
      'Descrição privacidade',
    )['@graph'] as Record<string, unknown>[];

    expect(graph[0]?.['@type']).toBe('WebPage');
    expect(graph[0]?.['url']).toBe(`${SITE_URL}/privacidade`);
    expect(graph[1]?.['@type']).toBe('BreadcrumbList');
  });

  it('derives PreOrder availability for all catalog launches in launch detail and bairro JSON-LD', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;

    expect(LANCAMENTOS).toHaveLength(4);

    for (const launch of LANCAMENTOS) {
      expect(resolveLaunchOfferAvailability(launch)).toBe('https://schema.org/PreOrder');

      const launchGraph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = launchGraph.find((node) => node['@type'] === 'RealEstateListing');
      const offer = listing?.['offers'] as Record<string, unknown> | undefined;
      expect(offer?.['availability']).toBe('https://schema.org/PreOrder');
    }

    const bairroGraph = buildBairroJsonLd(estoril, LANCAMENTOS)['@graph'] as Record<
      string,
      unknown
    >[];
    const itemList = bairroGraph.find((node) => node['@type'] === 'ItemList');
    const items = (itemList?.['itemListElement'] ?? []) as Record<string, unknown>[];

    expect(items).toHaveLength(LANCAMENTOS.length);
    for (const listItem of items) {
      const listing = listItem['item'] as Record<string, unknown> | undefined;
      const offer = listing?.['offers'] as Record<string, unknown> | undefined;
      expect(offer?.['availability']).toBe('https://schema.org/PreOrder');
    }
  });

  it('derives InStock availability for ready-to-move fixtures in both builders', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const baseLaunch = LANCAMENTOS[0]!;
    const readyFixtures = [
      { ...baseLaunch, badge: 'Pronto para morar', entrega: undefined },
      { ...baseLaunch, badge: 'Pronta entrega', entrega: undefined },
      { ...baseLaunch, badge: 'Oportunidade', entrega: 'Entrega imediata' },
      { ...baseLaunch, badge: 'Oportunidade', entrega: 'Imediata' },
      { ...baseLaunch, badge: 'Já entregue', entrega: '2026' },
      { ...baseLaunch, badge: 'PRÔNTÓ', entrega: undefined },
    ];

    for (const fixture of readyFixtures) {
      expect(resolveLaunchOfferAvailability(fixture)).toBe('https://schema.org/InStock');

      const launchGraph = buildLaunchJsonLd(fixture)['@graph'] as Record<string, unknown>[];
      const launchListing = launchGraph.find((node) => node['@type'] === 'RealEstateListing');
      const launchOffer = launchListing?.['offers'] as Record<string, unknown> | undefined;
      expect(launchOffer?.['availability']).toBe('https://schema.org/InStock');

      const bairroGraph = buildBairroJsonLd(estoril, [fixture])['@graph'] as Record<
        string,
        unknown
      >[];
      const itemList = bairroGraph.find((node) => node['@type'] === 'ItemList');
      const firstItem = (itemList?.['itemListElement'] as Record<string, unknown>[])[0];
      const bairroListing = firstItem?.['item'] as Record<string, unknown> | undefined;
      const bairroOffer = bairroListing?.['offers'] as Record<string, unknown> | undefined;
      expect(bairroOffer?.['availability']).toBe('https://schema.org/InStock');
    }
  });

  it('defaults to PreOrder for empty, accented, or unrecognized status fields', () => {
    expect(resolveLaunchOfferAvailability({ badge: '', entrega: undefined })).toBe(
      'https://schema.org/PreOrder',
    );
    expect(resolveLaunchOfferAvailability({ badge: '   ', entrega: '   ' })).toBe(
      'https://schema.org/PreOrder',
    );
    expect(resolveLaunchOfferAvailability({ badge: 'Pré-lançamento', entrega: 'Março/2030' })).toBe(
      'https://schema.org/PreOrder',
    );
    expect(resolveLaunchOfferAvailability({ badge: 'Em obras', entrega: 'Previsão 2029' })).toBe(
      'https://schema.org/PreOrder',
    );
  });

  it('omits offers in both builders when precoAPartirDe is undefined', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const unpricedLaunch = {
      ...LANCAMENTOS[0]!,
      badge: 'Pronto para morar',
      precoAPartirDe: undefined,
    };

    const launchGraph = buildLaunchJsonLd(unpricedLaunch)['@graph'] as Record<string, unknown>[];
    const launchListing = launchGraph.find((node) => node['@type'] === 'RealEstateListing');
    expect(launchListing?.['offers']).toBeUndefined();

    const bairroGraph = buildBairroJsonLd(estoril, [unpricedLaunch])['@graph'] as Record<
      string,
      unknown
    >[];
    const itemList = bairroGraph.find((node) => node['@type'] === 'ItemList');
    const firstItem = (itemList?.['itemListElement'] as Record<string, unknown>[])[0];
    const bairroListing = firstItem?.['item'] as Record<string, unknown> | undefined;
    expect(bairroListing?.['offers']).toBeUndefined();
  });

  it('exposes logo, WhatsApp telephone, contactPoint, and sameAs on home RealEstateAgent and links WebSite publisher', () => {
    const graph = buildHomeJsonLd('Descrição teste')['@graph'] as Record<string, unknown>[];
    const agent = graph.find((node) => node['@type'] === 'RealEstateAgent');
    const website = graph.find((node) => node['@type'] === 'WebSite');

    expect(ORGANIZATION_ID).toBe(`${SITE_URL}/#organization`);
    expect(WEBSITE_ID).toBe(`${SITE_URL}/#website`);
    expect(SITE_LOGO_URL).toBe(`${SITE_URL}/apple-touch-icon.png`);
    expect(SITE_TELEPHONE).toBe('+5531995519487');

    expect(agent?.['@id']).toBe(ORGANIZATION_ID);
    expect(agent?.['logo']).toBe(SITE_LOGO_URL);
    expect(agent?.['telephone']).toBe(SITE_TELEPHONE);
    expect(agent?.['sameAs']).toEqual(['https://wa.me/5531995519487']);
    expect(agent?.['contactPoint']).toEqual({
      '@type': 'ContactPoint',
      telephone: SITE_TELEPHONE,
      contactType: 'sales',
      availableLanguage: ['Portuguese'],
      areaServed: 'BR',
      url: 'https://wa.me/5531995519487',
    });
    expect(website?.['@id']).toBe(WEBSITE_ID);
    expect(website?.['publisher']).toEqual({ '@id': ORGANIZATION_ID });
  });

  it('references #organization by @id for provider in launch, bairro, and comparison JSON-LD', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;

    for (const launch of LANCAMENTOS) {
      const launchGraph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = launchGraph.find((node) => node['@type'] === 'RealEstateListing');
      expect(listing?.['provider']).toEqual({ '@id': ORGANIZATION_ID });
    }

    const bairroGraph = buildBairroJsonLd(estoril, LANCAMENTOS)['@graph'] as Record<
      string,
      unknown
    >[];
    const itemList = bairroGraph.find((node) => node['@type'] === 'ItemList');
    const items = (itemList?.['itemListElement'] ?? []) as Record<string, unknown>[];
    expect(items.length).toBeGreaterThan(0);

    for (const listItem of items) {
      const listing = listItem['item'] as Record<string, unknown> | undefined;
      expect(listing?.['provider']).toEqual({ '@id': ORGANIZATION_ID });
    }

    const comparisonGraph = buildComparisonJsonLd(
      LANCAMENTOS.slice(0, 2),
      `${SITE_URL}/comparar?comparar=prime-view,upside-square`,
    )['@graph'] as Record<string, unknown>[];
    const comparisonList = comparisonGraph.find((node) => node['@type'] === 'ItemList');
    const comparisonItems = (comparisonList?.['itemListElement'] ?? []) as Record<
      string,
      unknown
    >[];
    expect(comparisonItems).toHaveLength(2);
    for (const listItem of comparisonItems) {
      const listing = listItem['item'] as Record<string, unknown> | undefined;
      expect(listing?.['provider']).toEqual({ '@id': ORGANIZATION_ID });
    }
  });

  it('emits AggregateOffer when price bounds exist and falls back to Offer when only precoAPartirDe is set', () => {
    for (const launch of LANCAMENTOS) {
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
      const offer = listing?.['offers'] as Record<string, unknown>;

      expect(offer['@type']).toBe('AggregateOffer');
      expect(offer['priceCurrency']).toBe('BRL');
      expect(offer['lowPrice']).toBe(launch.precoAPartirDe);
      expect(offer['highPrice']).toBe(launch.fluxoDireto?.valorMaximo);
      expect(offer['offerCount']).toBe(launch.plantas?.length);
      expect(offer['availability']).toBe('https://schema.org/PreOrder');
    }

    // Price bounds sourced only from plantas (without fluxoDireto)
    const upside = LANCAMENTOS.find((l) => l.slug === 'upside-square')!;
    const fromPlantasGraph = buildLaunchJsonLd({
      ...upside,
      fluxoDireto: undefined,
      precoMaximo: undefined,
    })['@graph'] as Record<string, unknown>[];
    const fromPlantasListing = fromPlantasGraph.find(
      (node) => node['@type'] === 'RealEstateListing',
    );
    expect(fromPlantasListing?.['offers']).toMatchObject({
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice: 596403,
      highPrice: 1979666,
      offerCount: upside.plantas?.length,
    });

    // Single Offer fallback when only precoAPartirDe is present
    const baseLaunch = LANCAMENTOS[0]!;
    const singlePriceGraph = buildLaunchJsonLd({
      ...baseLaunch,
      fluxoDireto: undefined,
      precoMaximo: undefined,
      plantas: undefined,
      precoAPartirDe: 520000,
    })['@graph'] as Record<string, unknown>[];
    const singlePriceListing = singlePriceGraph.find(
      (node) => node['@type'] === 'RealEstateListing',
    );
    expect(singlePriceListing?.['offers']).toEqual({
      '@type': 'Offer',
      priceCurrency: 'BRL',
      price: 520000,
      availability: 'https://schema.org/PreOrder',
      url: `${SITE_URL}/lancamentos/${baseLaunch.slug}`,
    });
  });

  it('maps all catalog floor plans to FloorPlan nodes with QuantitativeValue areas and parsed rooms', () => {
    let totalFloorPlans = 0;

    for (const launch of LANCAMENTOS) {
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
      const complex = listing?.['mainEntity'] as Record<string, unknown>;
      const floorPlans = (complex['accommodationFloorPlan'] ?? []) as Record<string, unknown>[];

      expect(floorPlans).toHaveLength(launch.plantas?.length ?? 0);
      totalFloorPlans += floorPlans.length;

      for (const plan of floorPlans) {
        expect(plan['@type']).toBe('FloorPlan');
        expect(typeof plan['name']).toBe('string');
        expect(typeof plan['description']).toBe('string');
        expect(String(plan['image'])).toMatch(new RegExp(`^${SITE_URL}/`));
        expect(plan['floorSize']).toMatchObject({
          '@type': 'QuantitativeValue',
          unitCode: 'MTK',
        });
        expect(typeof plan['numberOfBedrooms']).toBe('number');
        expect(typeof plan['numberOfBathroomsTotal']).toBe('number');
      }
    }

    expect(totalFloorPlans).toBeGreaterThanOrEqual(30);

    // Brazilian decimal single area (49,38 m²), office room (1 quarto e 1 escritório), and standard 2-bed
    const primeView = LANCAMENTOS.find((l) => l.slug === 'prime-view')!;
    const primeGraph = buildLaunchJsonLd(primeView)['@graph'] as Record<string, unknown>[];
    const primeComplex = (
      primeGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const primePlans = primeComplex['accommodationFloorPlan'] as Record<string, unknown>[];

    const tipo49 = primePlans.find((p) => p['name'] === 'Tipo 49,38 m²');
    expect(tipo49?.['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 49.38,
      unitCode: 'MTK',
    });
    expect(tipo49?.['numberOfBedrooms']).toBe(2);
    expect(tipo49?.['numberOfBathroomsTotal']).toBe(2);

    const pcd49 = primePlans.find((p) => p['name'] === 'PCD 49,38 m²');
    expect(pcd49?.['numberOfBedrooms']).toBe(1);
    expect(pcd49?.['numberOfBathroomsTotal']).toBe(1);

    // Area ranges, Studio (0 bedrooms), and 2 banhos + lavabo (3 total bathrooms)
    const upside = LANCAMENTOS.find((l) => l.slug === 'upside-square')!;
    const upsideGraph = buildLaunchJsonLd(upside)['@graph'] as Record<string, unknown>[];
    const upsideComplex = (
      upsideGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const upsidePlans = upsideComplex['accommodationFloorPlan'] as Record<string, unknown>[];

    const studio30 = upsidePlans.find((p) => p['name'] === 'Studio 30 m²');
    expect(studio30?.['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 30.1,
      maxValue: 35.33,
      unitCode: 'MTK',
    });
    expect(studio30?.['numberOfBedrooms']).toBe(0);
    expect(studio30?.['numberOfBathroomsTotal']).toBe(1);

    const duasSuites = upsidePlans.find((p) => p['name'] === '2 Suítes 58 m²');
    expect(duasSuites?.['numberOfBedrooms']).toBe(2);
    expect(duasSuites?.['numberOfBathroomsTotal']).toBe(3);

    // Omits accommodationFloorPlan when plantas is empty or undefined
    const noPlansGraph = buildLaunchJsonLd({ ...primeView, plantas: undefined })[
      '@graph'
    ] as Record<string, unknown>[];
    const noPlansComplex = (
      noPlansGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    expect(noPlansComplex['accommodationFloorPlan']).toBeUndefined();
  });

  it('flattens atomic amenities from pilares and falls back to diferenciais only when pilares is empty', () => {
    const primeView = LANCAMENTOS.find((l) => l.slug === 'prime-view')!;
    const primeGraph = buildLaunchJsonLd(primeView)['@graph'] as Record<string, unknown>[];
    const primeComplex = (
      primeGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const features = primeComplex['amenityFeature'] as { name: string; value: boolean }[];

    expect(features.length).toBeGreaterThan(primeView.diferenciais.length);
    const firstPilarItem = primeView.pilares?.[0]?.itens[0];
    const firstSubgroupItem = primeView.pilares
      ?.flatMap((p) => p.subgrupos ?? [])
      .flatMap((s) => s.itens)[0];
    expect(features.some((f) => f.name === firstPilarItem)).toBe(true);
    if (firstSubgroupItem) {
      expect(features.some((f) => f.name === firstSubgroupItem)).toBe(true);
    }
    expect(features.some((f) => f.name === primeView.diferenciais[0])).toBe(false);

    // Fallback to diferenciais when pilares is undefined or empty
    const fallbackGraph = buildLaunchJsonLd({ ...primeView, pilares: [] })['@graph'] as Record<
      string,
      unknown
    >[];
    const fallbackComplex = (
      fallbackGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const fallbackFeatures = fallbackComplex['amenityFeature'] as { name: string }[];
    expect(fallbackFeatures.map((f) => f.name)).toEqual(primeView.diferenciais);
  });

  it('emits GeoCoordinates and dateModified on launch detail when present and omits them when absent', () => {
    const primeView = LANCAMENTOS.find((l) => l.slug === 'prime-view')!;
    const timestamp = '2026-11-15T12:00:00.000Z';

    const enrichedGraph = buildLaunchJsonLd({ ...primeView, updatedAt: timestamp })[
      '@graph'
    ] as Record<string, unknown>[];
    const enrichedListing = enrichedGraph.find((n) => n['@type'] === 'RealEstateListing');
    const enrichedComplex = enrichedListing?.['mainEntity'] as Record<string, unknown>;

    expect(enrichedListing?.['datePosted']).toBe(timestamp);
    expect(enrichedListing?.['dateModified']).toBe(timestamp);
    expect(enrichedComplex['geo']).toEqual({
      '@type': 'GeoCoordinates',
      latitude: primeView.geo!.lat,
      longitude: primeView.geo!.lng,
    });

    const minimalGraph = buildLaunchJsonLd({
      ...primeView,
      geo: undefined,
      updatedAt: null,
    })['@graph'] as Record<string, unknown>[];
    const minimalListing = minimalGraph.find((n) => n['@type'] === 'RealEstateListing');
    const minimalComplex = minimalListing?.['mainEntity'] as Record<string, unknown>;

    expect(minimalListing?.['datePosted']).toBeUndefined();
    expect(minimalListing?.['dateModified']).toBeUndefined();
    expect(minimalComplex['geo']).toBeUndefined();

    const invalidDateGraph = buildLaunchJsonLd({
      ...primeView,
      updatedAt: 'not-a-valid-date',
    })['@graph'] as Record<string, unknown>[];
    const invalidDateListing = invalidDateGraph.find((n) => n['@type'] === 'RealEstateListing');
    expect(invalidDateListing?.['datePosted']).toBeUndefined();
    expect(invalidDateListing?.['dateModified']).toBeUndefined();
  });

  it('emits datePosted, deduplicated multi-image arrays, floorSize in MTK, and numberOfBedrooms for all four catalog launches', () => {
    expect(LANCAMENTOS).toHaveLength(4);

    for (const launch of LANCAMENTOS) {
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      const complex = listing?.['mainEntity'] as Record<string, unknown>;

      expect(typeof listing?.['datePosted']).toBe('string');
      expect(listing?.['datePosted']).toBe(launch.updatedAt);

      const listingImages = listing?.['image'] as string[];
      const complexImages = complex['image'] as string[];
      expect(Array.isArray(listingImages)).toBe(true);
      expect(listingImages.length).toBeGreaterThanOrEqual(2);
      expect(listingImages.length).toBeLessThanOrEqual(12);
      expect(new Set(listingImages).size).toBe(listingImages.length);
      expect(complexImages).toEqual(listingImages);
      for (const imgUrl of listingImages) {
        expect(imgUrl).toMatch(/^https:\/\//);
      }

      expect(complex['floorSize']).toMatchObject({
        '@type': 'QuantitativeValue',
        unitCode: 'MTK',
      });
      expect(complex['numberOfBedrooms']).toBeDefined();
    }

    const bySlug = (slug: string) => {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      return listing?.['mainEntity'] as Record<string, unknown>;
    };

    expect(bySlug('prime-view')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 49.38,
      maxValue: 103.54,
      unitCode: 'MTK',
    });
    expect(bySlug('prime-view')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: 2,
    });

    expect(bySlug('upside-square')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 30.1,
      maxValue: 122.25,
      unitCode: 'MTK',
    });
    expect(bySlug('upside-square')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 0,
      maxValue: 2,
    });

    expect(bySlug('horizon')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 52.36,
      maxValue: 83.34,
      unitCode: 'MTK',
    });
    expect(bySlug('horizon')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: 2,
    });

    expect(bySlug('brumadinho-165')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 28.11,
      maxValue: 29,
      unitCode: 'MTK',
    });
    expect(bySlug('brumadinho-165')['numberOfBedrooms']).toBe(0);
  });

  it('parses studio-only, range, single-value, and unparseable metragem and quartos safely without NaN', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const extractComplex = (overrides: Partial<typeof baseLaunch>) => {
      const graph = buildLaunchJsonLd({ ...baseLaunch, ...overrides })['@graph'] as Record<
        string,
        unknown
      >[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      return listing?.['mainEntity'] as Record<string, unknown>;
    };

    // Studio-only and single-value area
    const studioSingle = extractComplex({
      quartos: 'Studio compacto',
      metragem: '32,5 m²',
    });
    expect(studioSingle['numberOfBedrooms']).toBe(0);
    expect(studioSingle['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 32.5,
      unitCode: 'MTK',
    });

    // Single bedroom count with parenthetical en-suite qualifier (must not become a 1..3 range)
    const singleWithSuite = extractComplex({
      quartos: '3 quartos (1 suíte)',
      metragem: '95 m²',
    });
    expect(singleWithSuite['numberOfBedrooms']).toBe(3);
    expect(singleWithSuite['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 95,
      unitCode: 'MTK',
    });

    // Range bedrooms and range area
    const ranged = extractComplex({
      quartos: '2 e 3 dormitórios com 1 suíte',
      metragem: '68,2 a 112,8 m²',
    });
    expect(ranged['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 2,
      maxValue: 3,
    });
    expect(ranged['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 68.2,
      maxValue: 112.8,
      unitCode: 'MTK',
    });

    // Unparseable strings safely omitted
    const unparseable = extractComplex({
      quartos: 'Sob consulta',
      metragem: 'Plantas flexíveis',
    });
    expect(unparseable['numberOfBedrooms']).toBeUndefined();
    expect(unparseable['floorSize']).toBeUndefined();

    const blank = extractComplex({
      quartos: '   ',
      metragem: '0 m²',
    });
    expect(blank['numberOfBedrooms']).toBeUndefined();
    expect(blank['floorSize']).toBeUndefined();
  });

  it('deduplicates launch JSON-LD images and caps the array at 12 entries', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const manyGallery = Array.from({ length: 15 }, (_, idx) => ({
      url: idx === 0 ? baseLaunch.imagem : `/images/lancamentos/prime-view/extra-${idx}.webp`,
      alt: `Foto ${idx}`,
    }));

    const graph = buildLaunchJsonLd({
      ...baseLaunch,
      ogImage: baseLaunch.imagem,
      galeria: manyGallery,
    })['@graph'] as Record<string, unknown>[];
    const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
    const complex = listing?.['mainEntity'] as Record<string, unknown>;
    const images = listing?.['image'] as string[];

    expect(images).toHaveLength(12);
    expect(new Set(images).size).toBe(12);
    expect(images[0]).toBe(`${SITE_URL}${baseLaunch.imagem}`);
    expect(complex['image']).toEqual(images);

    // Omits image property rather than emitting an empty array
    const noImageGraph = buildLaunchJsonLd({
      ...baseLaunch,
      imagem: '',
      ogImage: undefined,
      galeria: [],
    })['@graph'] as Record<string, unknown>[];
    const noImageListing = noImageGraph.find((n) => n['@type'] === 'RealEstateListing');
    const noImageComplex = noImageListing?.['mainEntity'] as Record<string, unknown>;
    expect(noImageListing?.['image']).toBeUndefined();
    expect(noImageComplex['image']).toBeUndefined();
  });

  it('emits Place and WebPage nodes with GeoCoordinates and dateModified for all 5 bairros including buritis', () => {
    expect(BAIRROS_BH).toHaveLength(5);

    for (const bairro of BAIRROS_BH) {
      expect(typeof bairro.updatedAt).toBe('string');
      expect(Number.isNaN(Date.parse(bairro.updatedAt!))).toBe(false);

      const graph = buildBairroJsonLd(bairro, [])['@graph'] as Record<string, unknown>[];
      const pageUrl = `${SITE_URL}/bairros/${bairro.slug}`;
      const webPage = graph.find((node) => node['@type'] === 'WebPage');
      const place = graph.find((node) => node['@type'] === 'Place');

      expect(webPage).toMatchObject({
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        inLanguage: 'pt-BR',
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${pageUrl}#place` },
        dateModified: bairro.updatedAt,
      });

      expect(place).toMatchObject({
        '@type': 'Place',
        '@id': `${pageUrl}#place`,
        name: `${bairro.nome}, ${bairro.cidade}`,
        description: bairro.resumo,
        url: pageUrl,
        geo: {
          '@type': 'GeoCoordinates',
          latitude: bairro.geo!.lat,
          longitude: bairro.geo!.lng,
        },
      });
    }

    const buritis = BAIRROS_BH.find((b) => b.slug === 'buritis')!;
    const updatedTimestamp = '2026-12-01T10:30:00.000Z';
    const buritisGraph = buildBairroJsonLd(
      { ...buritis, updatedAt: updatedTimestamp, geo: undefined },
      [],
    )['@graph'] as Record<string, unknown>[];
    const buritisWebPage = buritisGraph.find((node) => node['@type'] === 'WebPage');
    const buritisPlace = buritisGraph.find((node) => node['@type'] === 'Place');

    expect(buritisWebPage?.['dateModified']).toBe(updatedTimestamp);
    expect(buritisPlace?.['geo']).toBeUndefined();
    expect(buritisGraph.find((node) => node['@type'] === 'ItemList')).toBeUndefined();

    const undatedBuritisGraph = buildBairroJsonLd({ ...buritis, updatedAt: undefined }, [])[
      '@graph'
    ] as Record<string, unknown>[];
    const undatedWebPage = undatedBuritisGraph.find((node) => node['@type'] === 'WebPage');
    expect(undatedWebPage?.['dateModified']).toBeUndefined();
  });

  it('builds numbered BreadcrumbList items starting with Início across all breadcrumb-emitting builders', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const firstLaunch = LANCAMENTOS[0]!;
    const comparisonUrl = `${SITE_URL}/comparar?comparar=${firstLaunch.slug}`;

    const getBreadcrumbItems = (payload: Record<string, unknown>) => {
      const graph = payload['@graph'] as Record<string, unknown>[];
      const breadcrumb = graph.find((node) => node['@type'] === 'BreadcrumbList');
      return breadcrumb?.['itemListElement'] as Record<string, unknown>[];
    };

    expect(getBreadcrumbItems(buildLancamentosJsonLd('Descrição', []))).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Lançamentos', item: `${SITE_URL}/lancamentos` },
    ]);

    expect(getBreadcrumbItems(buildBairrosJsonLd('Descrição', []))).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Bairros', item: `${SITE_URL}/bairros` },
    ]);

    expect(getBreadcrumbItems(buildBairroJsonLd(estoril, []))).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Bairros', item: `${SITE_URL}/bairros` },
      {
        '@type': 'ListItem',
        position: 3,
        name: estoril.nome,
        item: `${SITE_URL}/bairros/${estoril.slug}`,
      },
    ]);

    expect(
      getBreadcrumbItems(
        buildLegalJsonLd(
          '/privacidade',
          `Política de Privacidade | ${SITE_NAME}`,
          'Política de Privacidade',
          'Descrição privacidade',
        ),
      ),
    ).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Política de Privacidade',
        item: `${SITE_URL}/privacidade`,
      },
    ]);

    expect(getBreadcrumbItems(buildLaunchJsonLd(firstLaunch))).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Lançamentos', item: `${SITE_URL}/lancamentos` },
      {
        '@type': 'ListItem',
        position: 3,
        name: firstLaunch.nome,
        item: `${SITE_URL}/lancamentos/${firstLaunch.slug}`,
      },
    ]);

    expect(getBreadcrumbItems(buildComparisonJsonLd([firstLaunch], comparisonUrl))).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Lançamentos', item: `${SITE_URL}/lancamentos` },
      { '@type': 'ListItem', position: 3, name: 'Comparativo', item: comparisonUrl },
    ]);
  });

  it('omits CollectionPage mainEntity ItemList when collections are empty and populates items when non-empty', () => {
    const emptyLaunchesGraph = buildLancamentosJsonLd('Descrição vazia', [])['@graph'] as Record<
      string,
      unknown
    >[];
    expect(emptyLaunchesGraph[0]?.['@type']).toBe('CollectionPage');
    expect(emptyLaunchesGraph[0]?.['mainEntity']).toBeUndefined();

    const emptyBairrosGraph = buildBairrosJsonLd('Descrição vazia', [])['@graph'] as Record<
      string,
      unknown
    >[];
    expect(emptyBairrosGraph[0]?.['@type']).toBe('CollectionPage');
    expect(emptyBairrosGraph[0]?.['mainEntity']).toBeUndefined();

    const populatedLaunchesGraph = buildLancamentosJsonLd('Descrição', LANCAMENTOS.slice(0, 2))[
      '@graph'
    ] as Record<string, unknown>[];
    expect(populatedLaunchesGraph[0]?.['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 2,
      itemListElement: LANCAMENTOS.slice(0, 2).map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.nome,
        url: `${SITE_URL}/lancamentos/${item.slug}`,
        item: {
          '@type': 'RealEstateListing',
          name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
          description: item.resumo,
          url: `${SITE_URL}/lancamentos/${item.slug}`,
          image: `${SITE_URL}${item.imagem}`,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'BRL',
            price: item.precoAPartirDe,
            availability: resolveLaunchOfferAvailability(item),
            url: `${SITE_URL}/lancamentos/${item.slug}`,
          },
          provider: { '@id': ORGANIZATION_ID },
        },
      })),
    });

    const populatedBairrosGraph = buildBairrosJsonLd('Descrição', BAIRROS_BH.slice(0, 2))[
      '@graph'
    ] as Record<string, unknown>[];
    expect(populatedBairrosGraph[0]?.['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 2,
      itemListElement: BAIRROS_BH.slice(0, 2).map((bairro, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_URL}/bairros/${bairro.slug}`,
        name: `${bairro.nome} (${bairro.regiao}) — ${bairro.cidade}`,
      })),
    });
  });

  it('maps bairro FAQPage Question and Answer text from bairro.faqs', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const graph = buildBairroJsonLd(estoril, [])['@graph'] as Record<string, unknown>[];
    const faq = graph.find((node) => node['@type'] === 'FAQPage');
    const mainEntity = (faq?.['mainEntity'] ?? []) as {
      '@type'?: string;
      name?: string;
      acceptedAnswer?: { '@type'?: string; text?: string };
    }[];

    expect(estoril.faqs.length).toBeGreaterThan(0);
    expect(mainEntity).toEqual(
      estoril.faqs.map((entry) => ({
        '@type': 'Question',
        name: entry.pergunta,
        acceptedAnswer: {
          '@type': 'Answer',
          text: entry.resposta,
        },
      })),
    );
  });

  it('emits BRL Offer for numeric prices including 0 and omits offers when undefined in bairro and comparison builders', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const baseLaunch = LANCAMENTOS[0]!;
    const zeroPriceLaunch = { ...baseLaunch, precoAPartirDe: 0 };
    const unpricedLaunch = { ...baseLaunch, precoAPartirDe: undefined };
    const comparisonUrl = `${SITE_URL}/comparar?comparar=${baseLaunch.slug}`;

    const bairroGraph = buildBairroJsonLd(estoril, [zeroPriceLaunch, unpricedLaunch])[
      '@graph'
    ] as Record<string, unknown>[];
    const bairroItems = (bairroGraph.find((node) => node['@type'] === 'ItemList')?.[
      'itemListElement'
    ] ?? []) as Record<string, unknown>[];
    const bairroZeroListing = bairroItems[0]?.['item'] as Record<string, unknown>;
    const bairroUnpricedListing = bairroItems[1]?.['item'] as Record<string, unknown>;

    expect(bairroZeroListing['offers']).toEqual({
      '@type': 'Offer',
      priceCurrency: 'BRL',
      price: 0,
      availability: 'https://schema.org/PreOrder',
      url: `${SITE_URL}/lancamentos/${baseLaunch.slug}`,
    });
    expect(bairroUnpricedListing['offers']).toBeUndefined();

    const comparisonGraph = buildComparisonJsonLd([zeroPriceLaunch, unpricedLaunch], comparisonUrl)[
      '@graph'
    ] as Record<string, unknown>[];
    const comparisonItems = (comparisonGraph.find((node) => node['@type'] === 'ItemList')?.[
      'itemListElement'
    ] ?? []) as Record<string, unknown>[];
    const comparisonZeroListing = comparisonItems[0]?.['item'] as Record<string, unknown>;
    const comparisonUnpricedListing = comparisonItems[1]?.['item'] as Record<string, unknown>;

    expect(comparisonZeroListing['offers']).toEqual({
      '@type': 'Offer',
      priceCurrency: 'BRL',
      price: 0,
      availability: 'https://schema.org/PreOrder',
      url: `${SITE_URL}/lancamentos/${baseLaunch.slug}`,
    });
    expect(comparisonUnpricedListing['offers']).toBeUndefined();
  });

  it('defines #organization and #website nodes inline with zero unresolved @id references across all builders', () => {
    const estoril = BAIRROS_BH.find((b) => b.slug === 'estoril')!;
    const firstLaunch = LANCAMENTOS[0]!;
    const comparisonUrl = `${SITE_URL}/comparar?comparar=${firstLaunch.slug}`;

    const payloads: readonly [string, Record<string, unknown>][] = [
      ['home', buildHomeJsonLd('Descrição home')],
      ['lancamentos', buildLancamentosJsonLd('Descrição lançamentos', LANCAMENTOS)],
      [
        'lancamentos-filtered',
        buildLancamentosJsonLd('Descrição lançamentos', [firstLaunch], { isFiltered: true }),
      ],
      ['bairros', buildBairrosJsonLd('Descrição bairros', BAIRROS_BH)],
      ['bairro-detail', buildBairroJsonLd(estoril, LANCAMENTOS)],
      [
        'legal',
        buildLegalJsonLd(
          '/privacidade',
          `Política de Privacidade | ${SITE_NAME}`,
          'Política de Privacidade',
          'Descrição privacidade',
        ),
      ],
      ['launch-detail', buildLaunchJsonLd(firstLaunch)],
      ['comparison', buildComparisonJsonLd(LANCAMENTOS.slice(0, 2), comparisonUrl)],
    ];

    const collectIdReferences = (value: unknown, refs: Set<string>): void => {
      if (Array.isArray(value)) {
        for (const item of value) {
          collectIdReferences(item, refs);
        }
        return;
      }
      if (!value || typeof value !== 'object') {
        return;
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record);
      if (keys.length === 1 && keys[0] === '@id' && typeof record['@id'] === 'string') {
        refs.add(record['@id']);
        return;
      }
      for (const nested of Object.values(record)) {
        collectIdReferences(nested, refs);
      }
    };

    for (const [label, payload] of payloads) {
      const graph = payload['@graph'] as Record<string, unknown>[];
      const definedIds = new Set(
        graph
          .map((node) => node['@id'])
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      );
      const referencedIds = new Set<string>();
      collectIdReferences(graph, referencedIds);

      const agent = graph.find(
        (node) => node['@type'] === 'RealEstateAgent' && node['@id'] === ORGANIZATION_ID,
      );
      const website = graph.find(
        (node) => node['@type'] === 'WebSite' && node['@id'] === WEBSITE_ID,
      );

      expect(agent, `${label}: missing #organization RealEstateAgent node`).toBeDefined();
      expect(website, `${label}: missing #website WebSite node`).toBeDefined();
      expect(website?.['publisher']).toEqual({ '@id': ORGANIZATION_ID });

      for (const ref of referencedIds) {
        expect(definedIds.has(ref), `${label}: unresolved @id reference "${ref}"`).toBe(true);
      }
    }
  });

  it('emits SearchResultsPage with filtered metadata and rich RealEstateListing items when buildLancamentosJsonLd is filtered', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const unpricedExternalLaunch = {
      ...baseLaunch,
      imagem: 'https://cdn.example.com/launches/custom.webp',
      precoAPartirDe: undefined,
    };
    const unfilteredDescription = 'Descrição completa do catálogo';

    const filteredGraph = buildLancamentosJsonLd(
      unfilteredDescription,
      [baseLaunch, unpricedExternalLaunch],
      { isFiltered: true },
    )['@graph'] as Record<string, unknown>[];
    const searchPage = filteredGraph.find((node) => node['@type'] === 'SearchResultsPage');

    expect(searchPage).toBeDefined();
    expect(filteredGraph.find((node) => node['@type'] === 'CollectionPage')).toBeUndefined();
    expect(searchPage?.['url']).toBe(`${SITE_URL}/lancamentos`);
    expect(searchPage?.['name']).toBe(
      `Resultados de busca: Lançamentos em Belo Horizonte | ${SITE_NAME}`,
    );
    expect(searchPage?.['description']).not.toBe(unfilteredDescription);
    expect(searchPage?.['description']).toContain('2 empreendimentos encontrados');

    const mainEntity = searchPage?.['mainEntity'] as Record<string, unknown>;
    const items = (mainEntity?.['itemListElement'] ?? []) as Record<string, unknown>[];
    expect(items).toHaveLength(2);

    const firstListing = items[0]?.['item'] as Record<string, unknown>;
    expect(firstListing['@type']).toBe('RealEstateListing');
    expect(firstListing['image']).toBe(`${SITE_URL}${baseLaunch.imagem}`);
    expect(firstListing['offers']).toMatchObject({
      '@type': 'Offer',
      priceCurrency: 'BRL',
      price: baseLaunch.precoAPartirDe,
    });
    expect(firstListing['provider']).toEqual({ '@id': ORGANIZATION_ID });

    const secondListing = items[1]?.['item'] as Record<string, unknown>;
    expect(secondListing['image']).toBe('https://cdn.example.com/launches/custom.webp');
    expect(secondListing['offers']).toBeUndefined();

    const emptyFilteredGraph = buildLancamentosJsonLd(unfilteredDescription, [], {
      isFiltered: true,
    })['@graph'] as Record<string, unknown>[];
    const emptySearchPage = emptyFilteredGraph.find(
      (node) => node['@type'] === 'SearchResultsPage',
    );
    expect(emptySearchPage?.['mainEntity']).toBeUndefined();
    expect(emptySearchPage?.['description']).toContain('nenhum empreendimento encontrado');
  });
});
