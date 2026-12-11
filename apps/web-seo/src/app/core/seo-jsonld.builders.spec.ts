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

  it('emits verified AggregateOffer with per-plan offers for upside-square and single Offer without simulator bounds for unpriced launches', () => {
    const upside = LANCAMENTOS.find((l) => l.slug === 'upside-square')!;
    const upsidePageUrl = `${SITE_URL}/lancamentos/${upside.slug}`;
    const upsideGraph = buildLaunchJsonLd(upside)['@graph'] as Record<string, unknown>[];
    const upsideListing = upsideGraph.find((node) => node['@type'] === 'RealEstateListing');
    const upsideComplex = upsideListing?.['mainEntity'] as Record<string, unknown>;
    const upsideUnits = upsideComplex['containsPlace'] as Record<string, unknown>[];
    const upsideUnitIds = new Set(upsideUnits.map((unit) => unit['@id']));
    const upsideOffer = upsideListing?.['offers'] as Record<string, unknown>;
    const upsidePlanOffers = upsideOffer['offers'] as Record<string, unknown>[];

    expect(upsideOffer).toMatchObject({
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice: 596403,
      highPrice: 1979666,
      offerCount: 11,
      availability: 'https://schema.org/PreOrder',
      url: upsidePageUrl,
    });
    expect(upsidePlanOffers).toHaveLength(11);
    for (const planOffer of upsidePlanOffers) {
      expect(planOffer['@type']).toBe('Offer');
      expect(planOffer['priceCurrency']).toBe('BRL');
      expect(typeof planOffer['price']).toBe('number');
      expect(planOffer['price']).toBeGreaterThan(0);
      expect(planOffer['availability']).toBe('https://schema.org/PreOrder');
      expect(planOffer['url']).toBe(upsidePageUrl);
      const itemOffered = planOffer['itemOffered'] as Record<string, unknown> | undefined;
      expect(typeof itemOffered?.['@id']).toBe('string');
      expect(upsideUnitIds.has(itemOffered?.['@id'])).toBe(true);
    }

    // Launches without per-plan prices or precoMaximo emit a single Offer at precoAPartirDe
    // and never leak fluxoDireto.valorMaximo into JSON-LD
    for (const slug of ['prime-view', 'horizon', 'brumadinho-165']) {
      const launch = LANCAMENTOS.find((l) => l.slug === slug)!;
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
      expect(listing?.['offers']).toEqual({
        '@type': 'Offer',
        priceCurrency: 'BRL',
        price: launch.precoAPartirDe,
        availability: 'https://schema.org/PreOrder',
        url: `${SITE_URL}/lancamentos/${launch.slug}`,
      });
    }

    // Verified precoMaximo > precoAPartirDe without per-plan prices emits AggregateOffer without invented offerCount
    const baseLaunch = LANCAMENTOS[0]!;
    const rangeGraph = buildLaunchJsonLd({
      ...baseLaunch,
      precoAPartirDe: 520000,
      precoMaximo: 780000,
      plantas: undefined,
    })['@graph'] as Record<string, unknown>[];
    const rangeListing = rangeGraph.find((node) => node['@type'] === 'RealEstateListing');
    expect(rangeListing?.['offers']).toEqual({
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice: 520000,
      highPrice: 780000,
      availability: 'https://schema.org/PreOrder',
      url: `${SITE_URL}/lancamentos/${baseLaunch.slug}`,
    });

    // Multiple priced plans with the same price still emit AggregateOffer with offerCount and linked offers
    const twoSamePricePlans = baseLaunch.plantas!.slice(0, 2).map((planta) => ({
      ...planta,
      precoAPartirDe: 520000,
    }));
    const samePriceGraph = buildLaunchJsonLd({
      ...baseLaunch,
      precoAPartirDe: 520000,
      precoMaximo: undefined,
      plantas: twoSamePricePlans,
    })['@graph'] as Record<string, unknown>[];
    const samePriceOffer = samePriceGraph.find((node) => node['@type'] === 'RealEstateListing')?.[
      'offers'
    ] as Record<string, unknown>;
    expect(samePriceOffer).toMatchObject({
      '@type': 'AggregateOffer',
      priceCurrency: 'BRL',
      lowPrice: 520000,
      highPrice: 520000,
      offerCount: 2,
    });
    expect(samePriceOffer['offers']).toHaveLength(2);

    // Single priced floor plan matching precoAPartirDe emits a single Offer linked to its Apartment @id
    const singlePricedPlan = { ...baseLaunch.plantas![0]!, precoAPartirDe: 520000 };
    const singlePlanGraph = buildLaunchJsonLd({
      ...baseLaunch,
      precoAPartirDe: 520000,
      precoMaximo: undefined,
      plantas: [singlePricedPlan],
    })['@graph'] as Record<string, unknown>[];
    const singlePlanListing = singlePlanGraph.find((node) => node['@type'] === 'RealEstateListing');
    expect(singlePlanListing?.['offers']).toEqual({
      '@type': 'Offer',
      name: singlePricedPlan.titulo,
      priceCurrency: 'BRL',
      price: 520000,
      availability: 'https://schema.org/PreOrder',
      url: `${SITE_URL}/lancamentos/${baseLaunch.slug}`,
      itemOffered: {
        '@id': `${SITE_URL}/lancamentos/${baseLaunch.slug}#unit-${singlePricedPlan.id}`,
      },
    });
  });

  it('nests Apartment units inside ApartmentComplex.containsPlace with FloorPlan and omits invalid direct unit properties', () => {
    let totalUnits = 0;

    for (const launch of LANCAMENTOS) {
      const pageUrl = `${SITE_URL}/lancamentos/${launch.slug}`;
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((node) => node['@type'] === 'RealEstateListing');
      const complex = listing?.['mainEntity'] as Record<string, unknown>;

      expect(complex['floorSize']).toBeUndefined();
      expect(complex['numberOfBedrooms']).toBeUndefined();
      expect(complex['accommodationFloorPlan']).toBeUndefined();

      const units = (complex['containsPlace'] ?? []) as Record<string, unknown>[];
      expect(units).toHaveLength(launch.plantas?.length ?? 0);
      totalUnits += units.length;

      for (const [index, unit] of units.entries()) {
        const planta = launch.plantas![index]!;
        expect(unit['@type']).toBe('Apartment');
        expect(unit['@id']).toBe(`${pageUrl}#unit-${planta.id}`);
        expect(unit['name']).toBe(planta.titulo);
        expect(typeof unit['description']).toBe('string');
        expect(String(unit['image'])).toMatch(new RegExp(`^${SITE_URL}/`));
        expect(unit['floorSize']).toMatchObject({
          '@type': 'QuantitativeValue',
          unitCode: 'MTK',
        });
        expect(typeof unit['numberOfBedrooms']).toBe('number');
        expect(typeof unit['numberOfBathroomsTotal']).toBe('number');

        const floorPlan = unit['accommodationFloorPlan'] as Record<string, unknown>;
        expect(Array.isArray(floorPlan)).toBe(false);
        expect(floorPlan['@type']).toBe('FloorPlan');
        expect(floorPlan['name']).toBe(planta.titulo);
        expect(floorPlan['floorSize']).toEqual(unit['floorSize']);
        expect(floorPlan['numberOfBedrooms']).toBe(unit['numberOfBedrooms']);
        expect(floorPlan['numberOfBathroomsTotal']).toBe(unit['numberOfBathroomsTotal']);
      }
    }

    expect(totalUnits).toBe(31);

    // Brazilian decimal single area (49,38 m²), office room (1 quarto e 1 escritório), and standard 2-bed
    const primeView = LANCAMENTOS.find((l) => l.slug === 'prime-view')!;
    const primeGraph = buildLaunchJsonLd(primeView)['@graph'] as Record<string, unknown>[];
    const primeComplex = (
      primeGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const primeUnits = primeComplex['containsPlace'] as Record<string, unknown>[];

    const tipo49 = primeUnits.find((u) => u['name'] === 'Tipo 49,38 m²');
    expect(tipo49?.['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 49.38,
      unitCode: 'MTK',
    });
    expect(tipo49?.['numberOfBedrooms']).toBe(2);
    expect(tipo49?.['numberOfBathroomsTotal']).toBe(2);

    const pcd49 = primeUnits.find((u) => u['name'] === 'PCD 49,38 m²');
    expect(pcd49?.['numberOfBedrooms']).toBe(1);
    expect(pcd49?.['numberOfBathroomsTotal']).toBe(1);

    // Area ranges, Studio (0 bedrooms), and 2 banhos + lavabo (3 total bathrooms)
    const upside = LANCAMENTOS.find((l) => l.slug === 'upside-square')!;
    const upsideGraph = buildLaunchJsonLd(upside)['@graph'] as Record<string, unknown>[];
    const upsideComplex = (
      upsideGraph.find((n) => n['@type'] === 'RealEstateListing') as Record<string, unknown>
    )['mainEntity'] as Record<string, unknown>;
    const upsideUnits = upsideComplex['containsPlace'] as Record<string, unknown>[];

    const studio30 = upsideUnits.find((u) => u['name'] === 'Studio 30 m²');
    expect(studio30?.['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 30.1,
      maxValue: 35.33,
      unitCode: 'MTK',
    });
    expect(studio30?.['numberOfBedrooms']).toBe(0);
    expect(studio30?.['numberOfBathroomsTotal']).toBe(1);

    const duasSuites = upsideUnits.find((u) => u['name'] === '2 Suítes 58 m²');
    expect(duasSuites?.['numberOfBedrooms']).toBe(2);
    expect(duasSuites?.['numberOfBathroomsTotal']).toBe(3);
  });

  it('emits containedInPlace neighborhood hierarchy on ApartmentComplex for all four catalog launches', () => {
    for (const launch of LANCAMENTOS) {
      const graph = buildLaunchJsonLd(launch)['@graph'] as Record<string, unknown>[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      const complex = listing?.['mainEntity'] as Record<string, unknown>;

      expect(complex['containedInPlace']).toEqual({
        '@type': 'Place',
        name: launch.bairro,
        containedInPlace: {
          '@type': 'City',
          name: launch.cidade,
          containedInPlace: {
            '@type': 'State',
            name: 'Minas Gerais',
            containedInPlace: {
              '@type': 'Country',
              name: 'Brasil',
            },
          },
        },
      });
    }

    // Preserves non-MG state codes and defaults empty uf to Minas Gerais
    const baseLaunch = LANCAMENTOS[0]!;
    const spComplex = (
      buildLaunchJsonLd({ ...baseLaunch, uf: 'SP' })['@graph'] as Record<string, unknown>[]
    ).find((n) => n['@type'] === 'RealEstateListing')?.['mainEntity'] as Record<string, unknown>;
    expect(spComplex['containedInPlace']).toMatchObject({
      '@type': 'Place',
      name: baseLaunch.bairro,
      containedInPlace: {
        '@type': 'City',
        name: baseLaunch.cidade,
        containedInPlace: {
          '@type': 'State',
          name: 'SP',
          containedInPlace: {
            '@type': 'Country',
            name: 'Brasil',
          },
        },
      },
    });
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

  it('emits datePosted, deduplicated multi-image arrays, and fallback Apartment specs when plantas is omitted', () => {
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

      expect(complex['floorSize']).toBeUndefined();
      expect(complex['numberOfBedrooms']).toBeUndefined();
    }

    const fallbackUnitBySlug = (slug: string) => {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      const graph = buildLaunchJsonLd({ ...launch, plantas: [] })['@graph'] as Record<
        string,
        unknown
      >[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      const complex = listing?.['mainEntity'] as Record<string, unknown>;
      const units = complex['containsPlace'] as Record<string, unknown>[];
      expect(units).toHaveLength(1);
      expect(units[0]?.['@type']).toBe('Apartment');
      return units[0]!;
    };

    expect(fallbackUnitBySlug('prime-view')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 49.38,
      maxValue: 103.54,
      unitCode: 'MTK',
    });
    expect(fallbackUnitBySlug('prime-view')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: 2,
    });

    expect(fallbackUnitBySlug('upside-square')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 30.1,
      maxValue: 122.25,
      unitCode: 'MTK',
    });
    expect(fallbackUnitBySlug('upside-square')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 0,
      maxValue: 2,
    });

    expect(fallbackUnitBySlug('horizon')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 52.36,
      maxValue: 83.34,
      unitCode: 'MTK',
    });
    expect(fallbackUnitBySlug('horizon')['numberOfBedrooms']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: 2,
    });

    expect(fallbackUnitBySlug('brumadinho-165')['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      minValue: 28.11,
      maxValue: 29,
      unitCode: 'MTK',
    });
    expect(fallbackUnitBySlug('brumadinho-165')['numberOfBedrooms']).toBe(0);
  });

  it('parses studio-only, range, single-value, and unparseable metragem and quartos safely on fallback Apartment without NaN', () => {
    const baseLaunch = LANCAMENTOS[0]!;
    const extractFallbackComplex = (overrides: Partial<typeof baseLaunch>) => {
      const graph = buildLaunchJsonLd({ ...baseLaunch, plantas: undefined, ...overrides })[
        '@graph'
      ] as Record<string, unknown>[];
      const listing = graph.find((n) => n['@type'] === 'RealEstateListing');
      return listing?.['mainEntity'] as Record<string, unknown>;
    };

    // Studio-only and single-value area
    const studioSingle = (
      extractFallbackComplex({
        quartos: 'Studio compacto',
        metragem: '32,5 m²',
      })['containsPlace'] as Record<string, unknown>[]
    )[0]!;
    expect(studioSingle['@type']).toBe('Apartment');
    expect(studioSingle['numberOfBedrooms']).toBe(0);
    expect(studioSingle['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 32.5,
      unitCode: 'MTK',
    });

    // Single bedroom count with parenthetical en-suite qualifier (must not become a 1..3 range)
    const singleWithSuite = (
      extractFallbackComplex({
        quartos: '3 quartos (1 suíte)',
        metragem: '95 m²',
      })['containsPlace'] as Record<string, unknown>[]
    )[0]!;
    expect(singleWithSuite['numberOfBedrooms']).toBe(3);
    expect(singleWithSuite['floorSize']).toEqual({
      '@type': 'QuantitativeValue',
      value: 95,
      unitCode: 'MTK',
    });

    // Range bedrooms and range area
    const ranged = (
      extractFallbackComplex({
        quartos: '2 e 3 dormitórios com 1 suíte',
        metragem: '68,2 a 112,8 m²',
      })['containsPlace'] as Record<string, unknown>[]
    )[0]!;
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

    // Unparseable strings safely omit containsPlace
    const unparseable = extractFallbackComplex({
      quartos: 'Sob consulta',
      metragem: 'Plantas flexíveis',
    });
    expect(unparseable['containsPlace']).toBeUndefined();

    const blank = extractFallbackComplex({
      quartos: '   ',
      metragem: '0 m²',
    });
    expect(blank['containsPlace']).toBeUndefined();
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

  it('emits Place and WebPage nodes with GeoCoordinates and optional dateModified for all 5 bairros including buritis', () => {
    expect(BAIRROS_BH).toHaveLength(5);

    for (const bairro of BAIRROS_BH) {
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
      });
      expect(webPage?.['dateModified']).toBeUndefined();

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
        url: `${SITE_URL}/lancamentos/${item.slug}`,
        name: `${item.nome} — ${item.bairro}, ${item.cidade}`,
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
});
