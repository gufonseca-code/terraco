import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LaunchHeroHeaderComponent } from './launch-hero-header.component';

const MINIMAL_UNPRICED_LAUNCH: Lancamento = {
  slug: 'pre-lancamento-teste',
  nome: 'Pré-lançamento Teste',
  tagline: 'Em breve no Estoril',
  bairro: 'Estoril',
  cidade: 'Belo Horizonte',
  uf: 'MG',
  endereco: 'Rua Teste, 50',
  badge: 'Pré-lançamento',
  tags: [],
  quartos: '2 e 3 quartos',
  metragem: '70 a 110 m²',
  tipologias: 'Tipo, Garden e Cobertura',
  vagas: '2 vagas',
  resumo: 'Resumo do pré-lançamento.',
  corCapa: 'moss',
  imagem: '/images/cover.webp',
  imagemWidth: 1024,
  imagemHeight: 614,
  imagemAlt: 'Fachada do pré-lançamento',
  diferenciais: [],
  whatsappMensagem: 'Oi!',
  published: true,
};

describe('LaunchHeroHeaderComponent', () => {
  function setup(launch: Lancamento): ComponentFixture<LaunchHeroHeaderComponent> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchHeroHeaderComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      ],
    });

    const fixture = TestBed.createComponent(LaunchHeroHeaderComponent);
    fixture.componentRef.setInput('item', launch);
    return fixture;
  }

  for (const launch of LANCAMENTOS) {
    it(`renders 6 to 7 verified metrics with zero placeholders for ${launch.slug}`, async () => {
      const fixture = setup(launch);
      await fixture.whenStable();

      const metrics = fixture.componentInstance.heroMetrics();
      const labels = metrics.map((m) => m.label);
      const values = metrics.map((m) => m.value);

      expect(metrics.length).toBeGreaterThanOrEqual(6);
      expect(metrics.length).toBeLessThanOrEqual(7);
      expect(labels).not.toContain('Condomínio');
      expect(labels).not.toContain('ITBI');
      expect(labels).not.toContain('Cartório');
      expect(values).not.toContain('Conforme tabela da construtora');

      const dlText = (fixture.nativeElement as HTMLElement).querySelector('dl')?.textContent ?? '';
      expect(dlText).not.toContain('Conforme tabela da construtora');
    });
  }

  it('includes Tipologias fallback when precoAPartirDe is omitted and fewer than 4 real metrics exist', async () => {
    const fixture = setup(MINIMAL_UNPRICED_LAUNCH);
    await fixture.whenStable();

    const metrics = fixture.componentInstance.heroMetrics();
    expect(metrics).toEqual([
      { label: 'Dormitórios', value: '2 e 3 quartos' },
      { label: 'Metragem', value: '70 a 110 m²', tabular: true },
      { label: 'Vagas', value: '2 vagas', tabular: true },
      { label: 'Tipologias', value: 'Tipo, Garden e Cobertura' },
    ]);
  });

  it('omits Tipologias fallback when precoAPartirDe is present', async () => {
    const fixture = setup({
      ...MINIMAL_UNPRICED_LAUNCH,
      precoAPartirDe: 650_000,
    });
    await fixture.whenStable();

    const labels = fixture.componentInstance.heroMetrics().map((m) => m.label);
    expect(labels).not.toContain('Tipologias');
  });

  it('keeps only the favorite button on the hero photo overlay and places the tonal share button below the primary CTA', async () => {
    const launch = LANCAMENTOS[0]!;
    const fixture = setup(launch);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const topRightOverlay = host.querySelector('.absolute.top-3.right-3');
    expect(topRightOverlay?.querySelector('app-favorite-button button')).not.toBeNull();
    expect(topRightOverlay?.querySelector('app-share-button')).toBeNull();

    const shareButton = host.querySelector('app-share-button button') as HTMLButtonElement | null;
    expect(shareButton).not.toBeNull();
    expect(shareButton?.getAttribute('aria-label')).toBe(`Compartilhar ${launch.nome}`);
    expect(shareButton?.classList.contains('terraco-m3-tonal-btn')).toBe(true);
    expect(shareButton?.classList.contains('w-full')).toBe(true);
    expect(fixture.componentInstance.shareUrl()).toContain(`/lancamentos/${launch.slug}`);
  });

  it('links hero CTA to #plantas when hasPlantas is true and #condicoes when false', async () => {
    const fixture = setup(MINIMAL_UNPRICED_LAUNCH);
    const navigated: string[] = [];
    fixture.componentInstance.navigateToSection.subscribe(({ event, sectionId }) => {
      event.preventDefault();
      navigated.push(sectionId);
    });

    await fixture.whenStable();

    const cta = fixture.nativeElement.querySelector('a.terraco-btn') as HTMLAnchorElement | null;
    expect(cta).not.toBeNull();
    expect(cta?.getAttribute('href')).toBe('#condicoes');
    expect(cta?.textContent?.trim()).toBe('Ver condições e tabela');

    cta?.click();
    await fixture.whenStable();
    expect(navigated).toEqual(['condicoes']);

    fixture.componentRef.setInput('hasPlantas', true);
    await fixture.whenStable();

    expect(cta?.getAttribute('href')).toBe('#plantas');
    expect(cta?.textContent?.trim()).toBe('Ver plantas e condições');

    cta?.click();
    await fixture.whenStable();
    expect(navigated).toEqual(['condicoes', 'plantas']);
  });

  it('emits manifest-driven hero srcset without duplicate URLs and omits srcset for unmapped images', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const fixture = setup(primeView);
    await fixture.whenStable();

    const heroImg = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="launch-hero-image"]',
    ) as HTMLImageElement | null;
    expect(heroImg).not.toBeNull();
    expect(heroImg?.getAttribute('srcset')).toBe(
      '/images/lancamentos/prime-view/cover-400w.webp 400w, /images/lancamentos/prime-view/cover-640w.webp 640w, /images/lancamentos/prime-view/cover.webp 800w',
    );

    const unmappedFixture = setup(MINIMAL_UNPRICED_LAUNCH);
    await unmappedFixture.whenStable();

    const unmappedHeroImg = (unmappedFixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="launch-hero-image"]',
    ) as HTMLImageElement | null;
    expect(unmappedHeroImg).not.toBeNull();
    expect(unmappedHeroImg?.getAttribute('src')).toBe('/images/cover.webp');
    expect(unmappedHeroImg?.getAttribute('srcset')).toBeNull();
  });

  it('renders secondary hero previews as lazy low-priority WebP images without GIF placeholders', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    const fixture = setup(primeView);
    fixture.componentRef.setInput('heroSecondaryImages', [
      {
        url: '/images/lancamentos/prime-view/vista-aerea.webp',
        alt: 'Vista aérea do Prime View',
        width: 800,
        height: 1280,
      },
      {
        url: '/images/lancamentos/brumadinho-165/layout-01.webp',
        alt: 'Layout compacto',
        width: 340,
        height: 400,
      },
    ]);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('picture')).toHaveLength(0);
    expect(host.querySelectorAll('img[src^="data:image/gif"]')).toHaveLength(0);

    const vistaImg = host.querySelector(
      'button[aria-label="Ampliar foto: Vista aérea do Prime View"] img',
    ) as HTMLImageElement | null;
    expect(vistaImg).not.toBeNull();
    expect(vistaImg?.getAttribute('src')).toBe(
      '/images/lancamentos/prime-view/vista-aerea-400w.webp',
    );
    expect(vistaImg?.getAttribute('srcset')).toBe(
      '/images/lancamentos/prime-view/vista-aerea-400w.webp 400w, /images/lancamentos/prime-view/vista-aerea-640w.webp 640w',
    );
    expect(vistaImg?.getAttribute('sizes')).toBe('(min-width: 1280px) 176px, 15vw');
    expect(vistaImg?.getAttribute('loading')).toBe('lazy');
    expect(vistaImg?.getAttribute('fetchpriority')).toBe('low');
    expect(vistaImg?.getAttribute('decoding')).toBe('async');

    const zeroVariantImg = host.querySelector(
      'button[aria-label="Ampliar foto: Layout compacto"] img',
    ) as HTMLImageElement | null;
    expect(zeroVariantImg).not.toBeNull();
    expect(zeroVariantImg?.getAttribute('src')).toBe(
      '/images/lancamentos/brumadinho-165/layout-01.webp',
    );
    expect(zeroVariantImg?.getAttribute('srcset')).toBeNull();
    expect(zeroVariantImg?.getAttribute('sizes')).toBeNull();
  });
});
