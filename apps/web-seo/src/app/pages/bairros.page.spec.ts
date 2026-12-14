import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { BAIRROS_BH } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { LANCAMENTOS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { BairrosPageComponent } from './bairros.page';

describe('BairrosPageComponent catalog links', () => {
  it('routes Ver lançamentos links to /lancamentos?bairro=<neighborhood> including nearby fallback for Buritis', async () => {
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
            bairros: signal([...BAIRROS_BH]),
            loadBairros: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(BairrosPageComponent);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const catalogLinks = Array.from(host.querySelectorAll('article a')).filter((a) =>
      a.textContent?.includes('Ver lançamentos'),
    ) as HTMLAnchorElement[];

    expect(catalogLinks.length).toBeGreaterThan(0);

    const targetsByArticle = catalogLinks.map((link) => {
      const heading = link.closest('article')?.querySelector('h2')?.textContent?.trim();
      const url = new URL(link.getAttribute('href') ?? '', 'https://meuterraco.com.br');
      return {
        heading,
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

    const buritis = targetsByArticle.find((t) => t.heading === 'Buritis');
    expect(buritis?.bairro).toBe('Estoril');
  });
});
