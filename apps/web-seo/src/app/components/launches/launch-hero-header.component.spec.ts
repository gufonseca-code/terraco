import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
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
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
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

  it('exposes a single focusable gallery button with aria-hidden photo count badge and accessible name', async () => {
    const launch = LANCAMENTOS[0]!;
    const fixture = setup(launch);
    fixture.componentRef.setInput('galleryCount', 12);

    const emitted: number[] = [];
    fixture.componentInstance.openGallery.subscribe((index) => emitted.push(index));

    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heroImg = host.querySelector('[data-testid="launch-hero-image"]');
    const mediaContainer = heroImg?.parentElement as HTMLElement | null;
    expect(mediaContainer).not.toBeNull();

    const galleryButtons = Array.from(
      mediaContainer!.querySelectorAll<HTMLButtonElement>('button'),
    ).filter((btn) => !btn.closest('app-favorite-button'));
    expect(galleryButtons).toHaveLength(1);

    const trigger = galleryButtons[0]!;
    expect(trigger.getAttribute('aria-label')).toBe(
      `Abrir galeria de imagens de ${launch.nome} (12 fotos)`,
    );

    const badge = trigger.querySelector<HTMLElement>('span[aria-hidden="true"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('12 fotos');

    trigger.click();
    await fixture.whenStable();
    expect(emitted).toEqual([0]);

    fixture.componentRef.setInput('galleryCount', 1);
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-label')).toBe(
      `Abrir galeria de imagens de ${launch.nome} (1 foto)`,
    );
    expect(badge?.textContent).toContain('1 foto');
  });
});
