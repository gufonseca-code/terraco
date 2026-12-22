import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { BAIRROS_BH, type BairroGuide } from './bairros.data';
import { LANCAMENTOS, type Lancamento } from './lancamentos.data';
import { SeoService } from './seo.service';
import { DEFAULT_LAUNCH_OG_IMAGE_URL, SITE_NAME, SITE_URL } from './site.config';

const ALL_JSONLD_IDS = [
  'terraco-home-jsonld',
  'terraco-lancamentos-jsonld',
  'terraco-bairros-jsonld',
  'bairro-jsonld',
  'launch-jsonld',
] as const;

describe('SeoService', () => {
  let service: SeoService;
  let doc: Document;
  let title: Title;
  let meta: Meta;

  function getMetaContent(attr: 'name' | 'property', value: string): string | null {
    return meta.getTag(`${attr}="${value}"`)?.content ?? null;
  }

  function getCanonicalHref(): string | null {
    return (
      doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute('href') ?? null
    );
  }

  function getJsonLd<T = Record<string, unknown>>(id: string): T | null {
    const raw = doc.getElementById(id)?.textContent;
    return raw ? (JSON.parse(raw) as T) : null;
  }

  function presentJsonLdIds(): string[] {
    return ALL_JSONLD_IDS.filter((id) => doc.getElementById(id) !== null);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(SeoService);
    doc = TestBed.inject(DOCUMENT);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
  });

  afterEach(() => {
    for (const id of ALL_JSONLD_IDS) {
      doc.getElementById(id)?.remove();
    }
    doc.head.querySelectorAll('link[rel="canonical"]').forEach((el) => el.remove());
    doc.head.querySelectorAll('meta').forEach((el) => el.remove());
  });

  it('sets distinct meta, OG, and Twitter descriptions and home JSON-LD on updateHomeMeta', () => {
    service.updateBairroMeta(BAIRROS_BH[0], [LANCAMENTOS[0]]);
    service.updateHomeMeta();

    expect(title.getTitle()).toBe(`${SITE_NAME} — Seu próximo canto, sem burocracia`);
    expect(getMetaContent('name', 'description')).toBe(
      'Curadoria de lançamentos imobiliários residenciais, com informações claras e atendimento direto no WhatsApp.',
    );
    expect(getMetaContent('property', 'og:description')).toBe(
      'Curadoria de lançamentos imobiliários selecionados, com plantas claras e visita marcada no WhatsApp.',
    );
    expect(getMetaContent('name', 'twitter:description')).toBe(
      'Curadoria de lançamentos imobiliários selecionados, com preço claro e zero enrolação.',
    );
    expect(getMetaContent('name', 'robots')).toBe('index, follow');
    expect(getMetaContent('property', 'og:url')).toBe(SITE_URL);
    expect(getMetaContent('property', 'og:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    expect(getMetaContent('property', 'og:image:width')).toBe('1024');
    expect(getMetaContent('property', 'og:image:height')).toBe('614');
    expect(getCanonicalHref()).toBe(SITE_URL);

    expect(presentJsonLdIds()).toEqual(['terraco-home-jsonld']);
    const jsonLd = getJsonLd<{ '@graph': Record<string, unknown>[] }>('terraco-home-jsonld');
    expect(jsonLd?.['@graph'].map((node) => node['@type'])).toEqual(['RealEstateAgent', 'WebSite']);
  });

  it('sets collection JSON-LD and meta tags on updateLancamentosMeta', () => {
    const sample = LANCAMENTOS.slice(0, 2);
    service.updateHomeMeta();
    service.updateLancamentosMeta(sample);

    expect(title.getTitle()).toBe(`Lançamentos | ${SITE_NAME}`);
    expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos`);
    expect(getMetaContent('property', 'og:url')).toBe(`${SITE_URL}/lancamentos`);
    expect(presentJsonLdIds()).toEqual(['terraco-lancamentos-jsonld']);

    const jsonLd = getJsonLd<{
      '@graph': [
        {
          '@type': string;
          '@id': string;
          url: string;
          name: string;
          mainEntity: {
            numberOfItems: number;
            itemListElement: { position: number; url: string; name: string }[];
          };
        },
        { '@type': string; itemListElement: { position: number; name: string; item: string }[] },
      ];
    }>('terraco-lancamentos-jsonld');

    expect(jsonLd?.['@graph'][0]['@id']).toBe(`${SITE_URL}/lancamentos#collection`);
    expect(jsonLd?.['@graph'][0].mainEntity.numberOfItems).toBe(2);
    expect(jsonLd?.['@graph'][0].mainEntity.itemListElement[0]).toEqual({
      '@type': 'ListItem',
      position: 1,
      url: `${SITE_URL}/lancamentos/${sample[0].slug}`,
      name: `${sample[0].nome} — ${sample[0].bairro}, ${sample[0].cidade}`,
    });
    expect(jsonLd?.['@graph'][1].itemListElement[1]).toEqual({
      '@type': 'ListItem',
      position: 2,
      name: 'Lançamentos',
      item: `${SITE_URL}/lancamentos`,
    });
  });

  it('sets collection JSON-LD and meta tags on updateBairrosIndexMeta', () => {
    const sample = BAIRROS_BH.slice(0, 2);
    service.updateLancamentosMeta(LANCAMENTOS);
    service.updateBairrosIndexMeta(sample);

    expect(title.getTitle()).toBe(`Bairros em Belo Horizonte | ${SITE_NAME}`);
    expect(getCanonicalHref()).toBe(`${SITE_URL}/bairros`);
    expect(getMetaContent('property', 'og:image:alt')).toBe(
      `Guias de bairros em Belo Horizonte — ${SITE_NAME}`,
    );
    expect(presentJsonLdIds()).toEqual(['terraco-bairros-jsonld']);

    const jsonLd = getJsonLd<{
      '@graph': [
        {
          '@id': string;
          mainEntity: {
            numberOfItems: number;
            itemListElement: { position: number; url: string; name: string }[];
          };
        },
        { itemListElement: { position: number; name: string; item: string }[] },
      ];
    }>('terraco-bairros-jsonld');

    expect(jsonLd?.['@graph'][0]['@id']).toBe(`${SITE_URL}/bairros#collection`);
    expect(jsonLd?.['@graph'][0].mainEntity.numberOfItems).toBe(2);
    expect(jsonLd?.['@graph'][0].mainEntity.itemListElement[0]).toEqual({
      '@type': 'ListItem',
      position: 1,
      url: `${SITE_URL}/bairros/${sample[0].slug}`,
      name: `${sample[0].nome} (${sample[0].regiao}) — ${sample[0].cidade}`,
    });
    expect(jsonLd?.['@graph'][1].itemListElement[1]).toEqual({
      '@type': 'ListItem',
      position: 2,
      name: 'Bairros',
      item: `${SITE_URL}/bairros`,
    });
  });

  it('sets bairro meta and bairro-jsonld with launches and cleans up via clearBairroJsonLd', () => {
    const bairroWithoutSiteName: BairroGuide = {
      ...BAIRROS_BH[0],
      tituloSeo: 'Morar no Estoril, Belo Horizonte',
    };
    const relativeLaunch: Lancamento = {
      ...LANCAMENTOS[0],
      imagem: '/assets/estoril.webp',
      precoAPartirDe: 550000,
    };

    service.updateHomeMeta();
    service.updateBairroMeta(bairroWithoutSiteName, [relativeLaunch]);

    expect(title.getTitle()).toBe(`Morar no Estoril, Belo Horizonte | ${SITE_NAME}`);
    expect(getCanonicalHref()).toBe(`${SITE_URL}/bairros/${bairroWithoutSiteName.slug}`);
    expect(presentJsonLdIds()).toEqual(['bairro-jsonld']);

    const jsonLd = getJsonLd<{
      '@graph': [
        { '@type': string; itemListElement: unknown[] },
        { '@type': string; mainEntity: unknown[] },
        {
          '@type': string;
          numberOfItems: number;
          itemListElement: { item: { image: string; offers?: { price: number } } }[];
        },
      ];
    }>('bairro-jsonld');

    expect(jsonLd?.['@graph'].map((node) => node['@type'])).toEqual([
      'BreadcrumbList',
      'FAQPage',
      'ItemList',
    ]);
    expect(jsonLd?.['@graph'][2].numberOfItems).toBe(1);
    expect(jsonLd?.['@graph'][2].itemListElement[0].item.image).toBe(
      `${SITE_URL}/assets/estoril.webp`,
    );
    expect(jsonLd?.['@graph'][2].itemListElement[0].item.offers?.price).toBe(550000);

    // Preserves title without duplicating SITE_NAME when already present
    const bairroWithSiteName: BairroGuide = {
      ...BAIRROS_BH[0],
      tituloSeo: `Guia do Estoril | ${SITE_NAME}`,
    };
    service.updateBairroMeta(bairroWithSiteName);
    expect(title.getTitle()).toBe(`Guia do Estoril | ${SITE_NAME}`);
    expect(
      getJsonLd<{ '@graph': [unknown, unknown, { numberOfItems: number }] }>('bairro-jsonld')?.[
        '@graph'
      ][2].numberOfItems,
    ).toBe(0);

    service.clearBairroJsonLd();
    expect(presentJsonLdIds()).toEqual([]);
  });

  it('sets distinct social title, image dimensions, empty-image fallback, and launch-jsonld on updateLancamentoDetailMeta', () => {
    const launch: Lancamento = {
      ...LANCAMENTOS[0],
      imagem: '   ',
      imagemWidth: 1200,
      imagemHeight: 800,
      imagemAlt: 'Fachada do residencial',
    };

    service.updateBairroMeta(BAIRROS_BH[0], [LANCAMENTOS[0]]);
    service.updateLancamentoDetailMeta(launch);

    expect(title.getTitle()).toBe(
      `${launch.nome}, ${launch.bairro}, ${launch.cidade} | ${SITE_NAME}`,
    );
    expect(getMetaContent('property', 'og:title')).toBe(
      `${launch.nome}, ${launch.bairro} | ${SITE_NAME}`,
    );
    expect(getMetaContent('name', 'twitter:title')).toBe(
      `${launch.nome}, ${launch.bairro} | ${SITE_NAME}`,
    );
    expect(getMetaContent('property', 'og:image')).toBe(`${SITE_URL}/`);
    expect(getMetaContent('name', 'twitter:image')).toBe(`${SITE_URL}/`);
    expect(getMetaContent('property', 'og:image:width')).toBe('1200');
    expect(getMetaContent('property', 'og:image:height')).toBe('800');
    expect(getMetaContent('property', 'og:image:alt')).toBe('Fachada do residencial');
    expect(getMetaContent('name', 'description')).toMatch(
      /Veja plantas, valores de referência e atendimento direto no WhatsApp\.$/,
    );
    expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos/${launch.slug}`);
    expect(presentJsonLdIds()).toEqual(['launch-jsonld']);
  });

  it('clears all JSON-LD scripts and sets noindex on updateNotFoundMeta', () => {
    service.updateBairroMeta(BAIRROS_BH[0], [LANCAMENTOS[0]]);
    service.updateNotFoundMeta();

    expect(title.getTitle()).toBe(`Página não encontrada | ${SITE_NAME}`);
    expect(getMetaContent('name', 'robots')).toBe('noindex, nofollow');
    expect(presentJsonLdIds()).toEqual([]);
  });

  it('clears all JSON-LD scripts and keeps legal meta tag set on updateLegalMeta', () => {
    service.updateLancamentoDetailMeta(LANCAMENTOS[0]);
    service.updateLegalMeta('privacidade');

    expect(title.getTitle()).toBe(`Política de Privacidade | ${SITE_NAME}`);
    expect(getMetaContent('name', 'robots')).toBe('index, follow');
    expect(getMetaContent('property', 'og:url')).toBe(`${SITE_URL}/privacidade`);
    expect(getCanonicalHref()).toBe(`${SITE_URL}/privacidade`);
    expect(presentJsonLdIds()).toEqual([]);

    service.updateLegalMeta('termos');
    expect(title.getTitle()).toBe(`Termos de Uso | ${SITE_NAME}`);
    expect(getMetaContent('property', 'og:url')).toBe(`${SITE_URL}/termos`);
    expect(getCanonicalHref()).toBe(`${SITE_URL}/termos`);
  });

  it('escapes < as \\u003c in serialized JSON-LD and updates script/canonical elements in place', () => {
    const xssLaunch: Lancamento = {
      ...LANCAMENTOS[0],
      nome: 'Residencial </script><script>alert(1)</script>',
    };

    service.updateLancamentoDetailMeta(xssLaunch);
    service.updateLancamentoDetailMeta(xssLaunch);

    const scriptEl = doc.getElementById('launch-jsonld');
    expect(scriptEl?.textContent).not.toContain('<');
    expect(scriptEl?.textContent).toContain('\\u003c/script>');
    expect(doc.head.querySelectorAll('script#launch-jsonld').length).toBe(1);
    expect(doc.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
  });

  it('sets complete Open Graph and Twitter tags on /privacidade and /termos without leaking prior route tags', () => {
    service.updateLancamentoDetailMeta(LANCAMENTOS[0]);
    service.updateLegalMeta('privacidade');

    const privacyTitle = `Política de Privacidade | ${SITE_NAME}`;
    const privacyDescription =
      'Política de Privacidade e tratamento de dados pessoais do Terraço em conformidade com a LGPD.';

    expect(getMetaContent('property', 'og:type')).toBe('website');
    expect(getMetaContent('property', 'og:locale')).toBe('pt_BR');
    expect(getMetaContent('property', 'og:site_name')).toBe(SITE_NAME);
    expect(getMetaContent('property', 'og:title')).toBe(privacyTitle);
    expect(getMetaContent('property', 'og:description')).toBe(privacyDescription);
    expect(getMetaContent('property', 'og:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    expect(getMetaContent('name', 'twitter:card')).toBe('summary_large_image');
    expect(getMetaContent('name', 'twitter:title')).toBe(privacyTitle);
    expect(getMetaContent('name', 'twitter:description')).toBe(privacyDescription);
    expect(getMetaContent('name', 'twitter:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);

    service.updateLegalMeta('termos');

    const termsTitle = `Termos de Uso | ${SITE_NAME}`;
    const termsDescription = 'Termos de Uso e condições gerais de navegação na plataforma Terraço.';

    expect(getMetaContent('property', 'og:title')).toBe(termsTitle);
    expect(getMetaContent('property', 'og:description')).toBe(termsDescription);
    expect(getMetaContent('property', 'og:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    expect(getMetaContent('name', 'twitter:card')).toBe('summary_large_image');
    expect(getMetaContent('name', 'twitter:title')).toBe(termsTitle);
    expect(getMetaContent('name', 'twitter:description')).toBe(termsDescription);
    expect(getMetaContent('name', 'twitter:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
  });

  it('sets neighborhood og:image and twitter:image from bairro.media and falls back to default when absent', () => {
    const prado = BAIRROS_BH.find((b) => b.slug === 'prado')!;
    service.updateBairroMeta(prado, []);

    expect(getMetaContent('property', 'og:image')).toBe(`${SITE_URL}${prado.media!.url}`);
    expect(getMetaContent('name', 'twitter:image')).toBe(`${SITE_URL}${prado.media!.url}`);
    expect(getMetaContent('property', 'og:image:width')).toBe(String(prado.media!.width));
    expect(getMetaContent('property', 'og:image:height')).toBe(String(prado.media!.height));
    expect(getMetaContent('property', 'og:image:alt')).toBe(prado.media!.alt);

    const bairroWithoutMedia: BairroGuide = {
      ...prado,
      media: undefined,
    };
    service.updateBairroMeta(bairroWithoutMedia, []);

    expect(getMetaContent('property', 'og:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    expect(getMetaContent('name', 'twitter:image')).toBe(DEFAULT_LAUNCH_OG_IMAGE_URL);
    expect(getMetaContent('property', 'og:image:alt')).toBe(
      `Guia do bairro ${prado.nome}, ${prado.cidade} — ${SITE_NAME}`,
    );
  });

  it('sets robots noindex, follow for filtered catalog views while preserving canonical /lancamentos', () => {
    service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: true });

    expect(getMetaContent('name', 'robots')).toBe('noindex, follow');
    expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos`);

    service.updateLancamentosMeta(LANCAMENTOS, { isFiltered: false });

    expect(getMetaContent('name', 'robots')).toBe('index, follow');
    expect(getCanonicalHref()).toBe(`${SITE_URL}/lancamentos`);
  });

  it('keeps title (15-70 chars) and description (50-260 chars) within SEO length bounds across all indexable routes', () => {
    const TITLE_MIN = 15;
    const TITLE_MAX = 70;
    const DESC_MIN = 50;
    const DESC_MAX = 260;

    const assertBounds = (routeLabel: string) => {
      const currentTitle = title.getTitle().trim();
      const currentDesc = (getMetaContent('name', 'description') ?? '').trim();

      expect(currentTitle.length, `${routeLabel} title "${currentTitle}"`).toBeGreaterThanOrEqual(
        TITLE_MIN,
      );
      expect(currentTitle.length, `${routeLabel} title "${currentTitle}"`).toBeLessThanOrEqual(
        TITLE_MAX,
      );
      expect(
        currentDesc.length,
        `${routeLabel} description "${currentDesc}"`,
      ).toBeGreaterThanOrEqual(DESC_MIN);
      expect(currentDesc.length, `${routeLabel} description "${currentDesc}"`).toBeLessThanOrEqual(
        DESC_MAX,
      );
    };

    service.updateHomeMeta();
    assertBounds('/');

    service.updateLancamentosMeta(LANCAMENTOS);
    assertBounds('/lancamentos');

    for (const launch of LANCAMENTOS.filter((item) => item.published !== false)) {
      service.updateLancamentoDetailMeta(launch);
      assertBounds(`/lancamentos/${launch.slug}`);
    }

    service.updateBairrosIndexMeta(BAIRROS_BH);
    assertBounds('/bairros');

    for (const bairro of BAIRROS_BH.filter((item) => item.published !== false)) {
      service.updateBairroMeta(bairro, []);
      assertBounds(`/bairros/${bairro.slug}`);
    }

    service.updateLegalMeta('privacidade');
    assertBounds('/privacidade');

    service.updateLegalMeta('termos');
    assertBounds('/termos');
  });
});
