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

  it('links hero and section catalog CTAs to ?bairro=<nome> when direct launches exist', async () => {
    const fixture = setup('estoril', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll('a')) as HTMLAnchorElement[];
    const heroCta = links.find((a) => a.textContent?.includes('Abrir no catálogo completo'));
    const sectionCta = links.find((a) => a.textContent?.includes('Ver no catálogo'));

    expect(heroCta).toBeDefined();
    expect(sectionCta).toBeDefined();

    const heroUrl = new URL(heroCta!.getAttribute('href') ?? '', 'https://meuterraco.com.br');
    expect(heroUrl.pathname).toBe('/lancamentos');
    expect(heroUrl.searchParams.get('bairro')).toBe('Estoril');
    expect(heroUrl.searchParams.get('q')).toBeNull();

    const sectionUrl = new URL(sectionCta!.getAttribute('href') ?? '', 'https://meuterraco.com.br');
    expect(sectionUrl.pathname).toBe('/lancamentos');
    expect(sectionUrl.searchParams.get('bairro')).toBe('Estoril');
    expect(sectionUrl.searchParams.get('q')).toBeNull();
  });

  it('routes Buritis hero CTA to the first active nearby neighborhood (Estoril) instead of empty results', async () => {
    const fixture = setup('buritis', BAIRROS_BH, LANCAMENTOS);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const heroCta = Array.from(host.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Abrir no catálogo completo'),
    ) as HTMLAnchorElement | undefined;

    expect(heroCta).toBeDefined();
    const heroUrl = new URL(heroCta!.getAttribute('href') ?? '', 'https://meuterraco.com.br');
    expect(heroUrl.pathname).toBe('/lancamentos');
    expect(heroUrl.searchParams.get('bairro')).toBe('Estoril');
    expect(heroUrl.searchParams.get('q')).toBeNull();
  });

  it('routes hero CTA to unfiltered /lancamentos when a neighborhood has zero direct and zero nearby launches', async () => {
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
  });
});
