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
