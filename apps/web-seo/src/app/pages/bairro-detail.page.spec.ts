import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { BAIRROS_BH, type BairroGuide } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { BairroDetailPageComponent } from './bairro-detail.page';

describe('BairroDetailPageComponent catalog CTA routing', () => {
  function setup(slug: string, bairros: readonly BairroGuide[], launches: readonly Lancamento[]) {
    const testBairros = bairros.map((bairro) => ({ ...bairro, media: undefined }));
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: SeoService,
          useValue: {
            updateBairroMeta: vi.fn(),
            clearBairroJsonLd: vi.fn(),
            updateNotFoundMeta: vi.fn(),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal(testBairros),
            isLoadingDetail: signal(false),
            getBySlug: (targetSlug: string) => testBairros.find((b) => b.slug === targetSlug),
            loadBySlug: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...launches]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', slug);
    return fixture;
  }

  it('links hero CTA to unfiltered /lancamentos and section CTA to ?bairro=<nome> when direct launches exist', async () => {
    const fixture = setup('estoril', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll('a')) as HTMLAnchorElement[];
    const heroCta = links.find((a) => a.textContent?.includes('Abrir no catálogo completo'));
    const sectionCta = links.find((a) => a.textContent?.includes('Ver no catálogo'));

    expect(heroCta).toBeDefined();
    expect(sectionCta).toBeDefined();

    expect(heroCta!.getAttribute('href')).toBe('/lancamentos');

    const sectionUrl = new URL(sectionCta!.getAttribute('href') ?? '', 'https://meuterraco.com.br');
    expect(sectionUrl.pathname).toBe('/lancamentos');
    expect(sectionUrl.searchParams.get('bairro')).toBe('Estoril');
    expect(sectionUrl.searchParams.get('q')).toBeNull();
  });

  it('links Buritis hero CTA to unfiltered /lancamentos and renders explicit nearby catalog CTA inside #bairro-lancamentos', async () => {
    const fixture = setup('buritis', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heroCta = Array.from(host.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Abrir no catálogo completo'),
    ) as HTMLAnchorElement | undefined;

    expect(heroCta).toBeDefined();
    expect(heroCta!.getAttribute('href')).toBe('/lancamentos');

    const launchesSection = host.querySelector('#bairro-lancamentos') as HTMLElement | null;
    expect(launchesSection).not.toBeNull();

    const nearbyCta = Array.from(launchesSection!.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Ver lançamentos no Estoril'),
    ) as HTMLAnchorElement | undefined;
    expect(nearbyCta).toBeDefined();

    const nearbyUrl = new URL(nearbyCta!.getAttribute('href') ?? '', 'https://meuterraco.com.br');
    expect(nearbyUrl.pathname).toBe('/lancamentos');
    expect(nearbyUrl.searchParams.get('bairro')).toBe('Estoril');
    expect(nearbyUrl.searchParams.get('q')).toBeNull();
  });

  it('routes hero CTA to unfiltered /lancamentos and omits nearby catalog CTA when a neighborhood has zero direct and zero nearby launches', async () => {
    const isolatedBairro: BairroGuide = {
      ...BAIRROS_BH[4],
      slug: 'savassi',
      nome: 'Savassi',
      matchBairros: ['Savassi'],
      nearbyBairros: ['Funcionários'],
    };
    const fixture = setup('savassi', [isolatedBairro], LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heroCta = Array.from(host.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Abrir no catálogo completo'),
    ) as HTMLAnchorElement | undefined;

    expect(heroCta).toBeDefined();
    expect(heroCta!.getAttribute('href')).toBe('/lancamentos');

    const launchesSection = host.querySelector('#bairro-lancamentos') as HTMLElement | null;
    const nearbyCta = Array.from(launchesSection?.querySelectorAll('a') ?? []).find((a) =>
      a.textContent?.includes('Ver lançamentos no'),
    );
    expect(nearbyCta).toBeUndefined();
  });

  it('renders matchingLaunches inside a mobile horizontal snap rail with ~82vw launch cards below md', async () => {
    const fixture = setup('estoril', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const cards = Array.from(host.querySelectorAll('#bairro-lancamentos app-launch-card'));
    expect(cards.length).toBeGreaterThan(0);

    const rail = cards[0]?.parentElement;
    expect(rail).not.toBeNull();
    expect(rail!.className).toContain('terraco-no-scrollbar');
    expect(rail!.className).toContain('overflow-x-auto');
    expect(rail!.className).toContain('snap-x');
    expect(rail!.className).toContain('snap-mandatory');
    expect(rail!.className).toContain('md:grid');
    expect(rail!.className).toContain('md:grid-cols-2');
    expect(rail!.className).toContain('lg:grid-cols-3');

    for (const card of cards) {
      expect(card.className).toContain('w-[82vw]');
      expect(card.className).toContain('max-w-[332px]');
      expect(card.className).toContain('shrink-0');
      expect(card.className).toContain('snap-start');
      expect(card.className).toContain('md:w-auto');
      expect(card.className).toContain('md:max-w-none');
    }
  });

  it('renders nearbyLaunches inside a mobile horizontal snap rail with ~82vw launch cards below md', async () => {
    const fixture = setup('buritis', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const cards = Array.from(host.querySelectorAll('#bairro-lancamentos app-launch-card'));
    expect(cards.length).toBeGreaterThan(0);

    const rail = cards[0]?.parentElement;
    expect(rail).not.toBeNull();
    expect(rail!.className).toContain('terraco-no-scrollbar');
    expect(rail!.className).toContain('overflow-x-auto');
    expect(rail!.className).toContain('snap-x');
    expect(rail!.className).toContain('snap-mandatory');
    expect(rail!.className).toContain('md:grid');
    expect(rail!.className).toContain('md:grid-cols-2');
    expect(rail!.className).toContain('lg:grid-cols-3');

    for (const card of cards) {
      expect(card.className).toContain('w-[82vw]');
      expect(card.className).toContain('max-w-[332px]');
      expect(card.className).toContain('shrink-0');
      expect(card.className).toContain('snap-start');
      expect(card.className).toContain('md:w-auto');
      expect(card.className).toContain('md:max-w-none');
    }
  });
});
