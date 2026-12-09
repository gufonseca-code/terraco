import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { BairrosPageComponent } from './bairros.page';

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function getVisibleText(anchor: HTMLAnchorElement): string {
  const clone = anchor.cloneNode(true) as HTMLAnchorElement;
  for (const srOnly of clone.querySelectorAll('.sr-only')) {
    srOnly.remove();
  }
  return normalizeWhitespace(clone.textContent ?? '');
}

function getAccessibleName(anchor: HTMLAnchorElement): string {
  const ariaLabel = anchor.getAttribute('aria-label');
  if (ariaLabel !== null) {
    return normalizeWhitespace(ariaLabel);
  }
  const imgAlts = Array.from(anchor.querySelectorAll('img'))
    .map((img) => img.getAttribute('alt') ?? '')
    .filter((alt) => alt.trim().length > 0);
  const textContent = normalizeWhitespace(anchor.textContent ?? '');
  return normalizeWhitespace([textContent, ...imgAlts].join(' '));
}

function createBairro(
  overrides: Partial<BairroGuide> & { slug: string; nome: string },
): BairroGuide {
  return {
    regiao: 'Região Oeste',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    tituloSeo: `Lançamentos no ${overrides.nome} | Terraço`,
    descricaoSeo: `Guia do bairro ${overrides.nome}.`,
    resumo: `Resumo do bairro ${overrides.nome}.`,
    mobilidade: `Mobilidade do bairro ${overrides.nome}.`,
    servicos: `Serviços do bairro ${overrides.nome}.`,
    perfilImoveis: `Perfil de imóveis no ${overrides.nome}.`,
    matchBairros: [overrides.nome],
    faqs: [],
    published: true,
    ...overrides,
  };
}

describe('BairrosPageComponent card link accessibility', () => {
  async function renderWithBairros(
    bairros: BairroGuide[],
    lancamentos: Lancamento[] = [],
  ): Promise<ComponentFixture<BairrosPageComponent>> {
    const bairrosSignal = signal<BairroGuide[]>(bairros);
    const lancamentosSignal = signal<Lancamento[]>(lancamentos);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BairrosPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: BairrosService, useValue: { bairros: bairrosSignal } },
        { provide: LancamentosService, useValue: { lancamentos: lancamentosSignal } },
        { provide: SeoService, useValue: { updateBairrosIndexMeta: vi.fn() } },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();
    return fixture;
  }

  function getCardMediaLinks(fixture: ComponentFixture<BairrosPageComponent>): HTMLAnchorElement[] {
    const articles = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('article'));
    return articles
      .map((article) => article.querySelector<HTMLAnchorElement>(':scope > div:first-child a'))
      .filter((anchor): anchor is HTMLAnchorElement => anchor !== null);
  }

  it('computes media card link accessible name from visible caption plus sr-only destination context', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'estoril',
        nome: 'Estoril',
        media: {
          url: '/images/lancamentos/prime-view/cover.webp',
          alt: 'Fachada do Prime View no Estoril',
          width: 1024,
          height: 614,
          caption: 'Prime View · Estoril',
        },
      }),
    ]);

    const [link] = getCardMediaLinks(fixture);
    expect(link).toBeTruthy();
    expect(link.hasAttribute('aria-label')).toBe(false);

    const img = link.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('alt')).toBe('');

    const visibleText = getVisibleText(link);
    const accessibleName = getAccessibleName(link);

    expect(visibleText).toBe('Prime View · Estoril');
    expect(accessibleName.startsWith(visibleText)).toBe(true);
    expect(accessibleName).toContain('ler guia do bairro Estoril');
  });

  it('omits empty caption pill and keeps sr-only accessible name when media caption is empty or whitespace', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'prado',
        nome: 'Prado',
        media: {
          url: '/images/lancamentos/brumadinho-165/cover.webp',
          alt: 'Fachada no Prado',
          width: 1024,
          height: 614,
          caption: '   ',
        },
      }),
      createBairro({
        slug: 'serrano',
        nome: 'Serrano',
        media: {
          url: '/images/lancamentos/horizon/cover.webp',
          alt: 'Fachada no Serrano',
          width: 1024,
          height: 614,
          caption: '',
        },
      }),
    ]);

    const links = getCardMediaLinks(fixture);
    expect(links).toHaveLength(2);

    for (const [index, expectedName] of ['Prado', 'Serrano'].entries()) {
      const link = links[index];
      expect(link.hasAttribute('aria-label')).toBe(false);
      expect(link.querySelector('img')?.getAttribute('alt')).toBe('');
      expect(getVisibleText(link)).toBe('');
      expect(getAccessibleName(link)).toBe(`Ler guia do bairro ${expectedName}`);
    }
  });

  it('computes @else fallback card link accessible name from visible text plus sr-only destination context', async () => {
    const fixture = await renderWithBairros([
      createBairro({
        slug: 'savassi',
        nome: 'Savassi',
        media: undefined,
      }),
    ]);

    const [link] = getCardMediaLinks(fixture);
    expect(link).toBeTruthy();
    expect(link.hasAttribute('aria-label')).toBe(false);
    expect(link.querySelector('img')).toBeNull();

    const visibleText = getVisibleText(link);
    const accessibleName = getAccessibleName(link);

    expect(visibleText).toBe('Pré-lançamento em curadoria · Savassi');
    expect(accessibleName.startsWith(visibleText)).toBe(true);
    expect(accessibleName).toContain('ler guia do bairro Savassi');
  });
});
