import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { BairrosPageComponent } from './bairros.page';

async function setupBairrosPage(
  bairros: readonly BairroGuide[] = BAIRROS_BH,
  lancamentos: readonly Lancamento[] = LANCAMENTOS,
) {
  TestBed.configureTestingModule({
    imports: [BairrosPageComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
      {
        provide: SeoService,
        useValue: {
          updateBairrosIndexMeta: vi.fn(),
        },
      },
      {
        provide: BairrosService,
        useValue: {
          bairros: signal([...bairros]),
          loadBairros: vi.fn().mockResolvedValue(undefined),
        },
      },
      {
        provide: LancamentosService,
        useValue: {
          lancamentos: signal([...lancamentos]),
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(BairrosPageComponent);
  await fixture.whenStable();
  return fixture;
}

describe('BairrosPageComponent catalog links', () => {
  it('routes Ver lançamentos links to /lancamentos?bairro=<neighborhood> including nearby fallback for Buritis', async () => {
    const fixture = await setupBairrosPage();

    const host = fixture.nativeElement as HTMLElement;
    const catalogLinks = Array.from(host.querySelectorAll('article a')).filter((a) =>
      a.textContent?.includes('Ver lançamentos'),
    ) as HTMLAnchorElement[];

    expect(catalogLinks.length).toBeGreaterThan(0);

    const targetsByArticle = catalogLinks.map((link) => {
      const heading = link.closest('article')?.querySelector('h2')?.textContent?.trim();
      const label = link.textContent?.replace(/\s+/g, ' ').trim();
      const url = new URL(link.getAttribute('href') ?? '', 'https://meuterraco.com.br');
      return {
        heading,
        label,
        pathname: url.pathname,
        bairro: url.searchParams.get('bairro'),
        q: url.searchParams.get('q'),
      };
    });

    for (const target of targetsByArticle) {
      expect(target.pathname).toBe('/lancamentos');
      expect(target.bairro).toBeTruthy();
      expect(target.q).toBeNull();
    }

    const estoril = targetsByArticle.find((t) => t.heading === 'Estoril');
    expect(estoril?.bairro).toBe('Estoril');
    expect(estoril?.label).toBe('Ver lançamentos em Estoril');

    const prado = targetsByArticle.find((t) => t.heading === 'Prado');
    expect(prado?.bairro).toBe('Prado');
    expect(prado?.label).toBe('Ver lançamentos em Prado');

    const buritis = targetsByArticle.find((t) => t.heading === 'Buritis');
    expect(buritis?.bairro).toBe('Estoril');
    expect(buritis?.label).toBe('Ver lançamentos no Estoril');
  });
});

describe('BairrosPageComponent card link accessible names', () => {
  it('starts each media card aria-label with the exact visible caption', async () => {
    const fixture = await setupBairrosPage();
    const host = fixture.nativeElement as HTMLElement;
    const articles = Array.from(host.querySelectorAll('article'));

    expect(articles.length).toBe(BAIRROS_BH.length);

    for (const article of articles) {
      const bairroNome = article.querySelector('h2')?.textContent?.trim();
      const cardLink = article.querySelector('a[aria-label]') as HTMLAnchorElement | null;
      const captionSpan = cardLink?.querySelector('span');
      const visibleCaption = captionSpan?.textContent?.trim();
      const ariaLabel = cardLink?.getAttribute('aria-label');

      expect(bairroNome).toBeTruthy();
      expect(visibleCaption).toBeTruthy();
      expect(ariaLabel).toBe(`${visibleCaption}: ler guia do bairro ${bairroNome}`);
      expect(ariaLabel?.startsWith(visibleCaption!)).toBe(true);
    }
  });

  it('starts fallback card aria-label with the exact visible curation caption when no media is available', async () => {
    const fallbackBairro: BairroGuide = {
      ...BAIRROS_BH[0],
      slug: 'savassi',
      nome: 'Savassi',
      matchBairros: ['Savassi'],
      nearbyBairros: [],
      media: undefined,
    };

    const fixture = await setupBairrosPage([fallbackBairro], []);
    const host = fixture.nativeElement as HTMLElement;
    const cardLink = host.querySelector('article a[aria-label]') as HTMLAnchorElement | null;
    const visibleCaption = cardLink?.querySelector('span')?.textContent?.trim();
    const ariaLabel = cardLink?.getAttribute('aria-label');

    expect(visibleCaption).toBe('Pré-lançamento em curadoria · Savassi');
    expect(ariaLabel).toBe('Pré-lançamento em curadoria · Savassi: ler guia do bairro Savassi');
    expect(ariaLabel?.startsWith(visibleCaption!)).toBe(true);
  });

  it('omits the caption pill and falls back to neighborhood label when media caption is blank', async () => {
    const blankCaptionBairro: BairroGuide = {
      ...BAIRROS_BH[0],
      slug: 'estoril-sem-legenda',
      nome: 'Estoril',
      media: {
        url: '/images/lancamentos/prime-view/cover.webp',
        alt: 'Fachada do residencial no Estoril',
        width: 1024,
        height: 614,
        caption: '   ',
      },
    };

    const fixture = await setupBairrosPage([blankCaptionBairro], []);
    const host = fixture.nativeElement as HTMLElement;
    const cardLink = host.querySelector('article a[aria-label]') as HTMLAnchorElement | null;

    expect(cardLink?.querySelector('span')).toBeNull();
    expect(cardLink?.getAttribute('aria-label')).toBe('Ler guia do bairro Estoril');
  });
});

describe('BairrosPageComponent WhatsApp handoff parity', () => {
  it('renders editorial summary separately from bairros-whatsapp-preview and matches decoded wa.me text across all profiles', async () => {
    const fixture = await setupBairrosPage();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    for (const profile of component.decisionProfiles) {
      component.selectProfile(profile.id);
      await fixture.whenStable();

      const preview = host.querySelector(
        '[data-testid="bairros-whatsapp-preview"]',
      ) as HTMLElement | null;
      const handoff = preview?.closest('app-whatsapp-handoff') as HTMLElement | null;
      const cta = handoff?.querySelector('a') as HTMLAnchorElement | null;

      expect(preview).not.toBeNull();
      expect(handoff).not.toBeNull();
      expect(cta).not.toBeNull();

      // Summary is rendered unquoted and separately from bairros-whatsapp-preview
      expect(handoff!.textContent).toContain(profile.summary);
      expect(preview!.textContent).not.toContain(profile.summary);

      // Quoted preview matches exact wa.me text query parameter and decisionWhatsappHref
      const decodedText = new URL(cta!.href).searchParams.get('text');
      expect(decodedText).toBe(profile.whatsappMessage);
      expect(cta!.href).toBe(component.decisionWhatsappHref());
      expect(preview!.textContent?.trim()).toBe(`“${decodedText}”`);
    }
  });
});

describe('BairrosPageComponent accented matching and filter predicates', () => {
  it('matches accented matchBairros and nearbyBairros regardless of diacritics on launch items', async () => {
    const santaEfigenia = BAIRROS_BH.find((b) => b.slug === 'santa-efigenia')!;
    const savassiGuide: BairroGuide = {
      ...BAIRROS_BH[0],
      slug: 'savassi',
      nome: 'Savassi',
      regiao: 'Região Centro-Sul / Leste',
      matchBairros: ['Savassi'],
      nearbyBairros: ['Funcionários'],
    };

    const unaccentedLaunches: Lancamento[] = [
      { ...LANCAMENTOS[0], slug: 'launch-se', bairro: 'santa efigenia' },
      { ...LANCAMENTOS[0], slug: 'launch-func', bairro: 'Funcionarios' },
    ];

    const fixture = await setupBairrosPage([santaEfigenia, savassiGuide], unaccentedLaunches);
    const component = fixture.componentInstance;

    const rows = component.bairroRows();
    const seRow = rows.find((row) => row.bairro.slug === 'santa-efigenia');
    expect(seRow?.launchCount).toBe(1);
    expect(seRow?.isNearbyOnly).toBe(false);
    expect(seRow?.searchQuery).toBe('Santa Efigênia');

    const savassiRow = rows.find((row) => row.bairro.slug === 'savassi');
    expect(savassiRow?.launchCount).toBe(1);
    expect(savassiRow?.isNearbyOnly).toBe(true);
    expect(savassiRow?.searchQuery).toBe('Funcionários');

    expect(component.filterCounts()['com-lancamentos']).toBe(1);
    component.setFilter('com-lancamentos');
    expect(component.filteredRows().map((row) => row.bairro.slug)).toEqual(['santa-efigenia']);

    expect(component.filterCounts()['centro-leste']).toBe(2);
    component.setFilter('centro-leste');
    expect(component.filteredRows().map((row) => row.bairro.slug)).toEqual([
      'santa-efigenia',
      'savassi',
    ]);
  });
});

describe('BairrosPageComponent mobile horizontal snap rail', () => {
  it('renders neighborhood cards inside a mobile horizontal snap rail with ~82vw card sizing below md', async () => {
    const fixture = await setupBairrosPage();
    const host = fixture.nativeElement as HTMLElement;
    const articles = Array.from(host.querySelectorAll('article'));

    expect(articles.length).toBe(BAIRROS_BH.length);

    const rail = articles[0]?.parentElement;
    expect(rail).not.toBeNull();
    expect(rail!.className).toContain('terraco-no-scrollbar');
    expect(rail!.className).toContain('overflow-x-auto');
    expect(rail!.className).toContain('snap-x');
    expect(rail!.className).toContain('snap-mandatory');
    expect(rail!.className).toContain('-mx-4');
    expect(rail!.className).toContain('px-4');
    expect(rail!.className).toContain('scroll-px-4');
    expect(rail!.className).toContain('md:divide-y');

    for (const article of articles) {
      expect(article.className).toContain('w-[82vw]');
      expect(article.className).toContain('max-w-[332px]');
      expect(article.className).toContain('shrink-0');
      expect(article.className).toContain('snap-start');
      expect(article.className).toContain('lg:grid-cols-12');
    }
  });
});
