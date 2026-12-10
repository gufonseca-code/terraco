import { describe, expect, it } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { LANCAMENTOS } from './lancamentos.data';
import { LAUNCH_JOURNEY_FAQS } from './launch-journey.data';
import {
  buildBairroJsonLd,
  buildBairrosJsonLd,
  buildHomeJsonLd,
  buildLancamentosJsonLd,
  buildLaunchJsonLd,
  buildLegalJsonLd,
} from './seo-jsonld.builders';
import { SITE_NAME, SITE_URL } from './site.config';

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

  it('builds launch detail JSON-LD with LAUNCH_JOURNEY_FAQS and normalized image URL', () => {
    const graph = buildLaunchJsonLd(LANCAMENTOS[0]!)['@graph'] as Record<string, unknown>[];
    const faq = graph.find((node) => node['@type'] === 'FAQPage');
    const listing = graph.find((node) => node['@type'] === 'RealEstateListing');

    expect(faq?.['mainEntity']).toHaveLength(LAUNCH_JOURNEY_FAQS.length);
    expect(String(listing?.['image'])).toMatch(new RegExp(`^${SITE_URL}/`));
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
});
