import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from '../core/bairros.data';
import { BairrosService } from '../core/bairros.service';
import { BairroDetailPageComponent } from './bairro-detail.page';

function getTopLevelLandmarks(root: HTMLElement): {
  mains: Element[];
  headers: Element[];
  footers: Element[];
} {
  const mains = Array.from(root.querySelectorAll('main'));
  const headers = Array.from(root.querySelectorAll('header')).filter(
    (el) => !el.closest('main, section, article, aside, nav'),
  );
  const footers = Array.from(root.querySelectorAll('footer')).filter(
    (el) => !el.closest('main, section, article, aside, nav'),
  );
  return { mains, headers, footers };
}

const TEST_IMAGE_LOADER = {
  provide: IMAGE_LOADER,
  useValue: (config: ImageLoaderConfig) => config.src,
};

describe('BairroDetailPageComponent', () => {
  it('renders a published neighborhood guide without 404 fallback and with valid top-level landmarks', async () => {
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), TEST_IMAGE_LOADER],
    });

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'estoril');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const main = root.querySelector('main#bairro-detail');
    const heading = root.querySelector('h1');
    const heroImg = root.querySelector('figure img');

    expect(main).not.toBeNull();
    expect(heading?.textContent).toContain('Morar em Estoril, Belo Horizonte');
    expect(root.querySelector('app-not-found-page')).toBeNull();
    expect(heroImg?.getAttribute('sizes')).toBe('100vw');

    const { mains, headers, footers } = getTopLevelLandmarks(root);
    expect(mains).toHaveLength(1);
    expect(headers).toHaveLength(1);
    expect(footers).toHaveLength(1);
  });

  it('renders NotFoundPageComponent with a single top-level main, header, and footer for an unknown slug', async () => {
    TestBed.configureTestingModule({
      imports: [BairroDetailPageComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([]), TEST_IMAGE_LOADER],
    });

    const fixture = TestBed.createComponent(BairroDetailPageComponent);
    fixture.componentRef.setInput('slug', 'bairro-inexistente');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-not-found-page')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('404');

    const { mains, headers, footers } = getTopLevelLandmarks(root);
    expect(mains).toHaveLength(1);
    expect(headers).toHaveLength(1);
    expect(footers).toHaveLength(1);
    expect(mains[0].querySelector('main')).toBeNull();
  });

  it('renders NotFoundPageComponent without nested main landmarks when @boundary catches a render error', async () => {
    const estoril = BAIRROS_BH.find((item) => item.slug === 'estoril');
    expect(estoril).toBeDefined();

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      TestBed.configureTestingModule({
        imports: [BairroDetailPageComponent],
        providers: [
          provideZonelessChangeDetection(),
          provideRouter([]),
          TEST_IMAGE_LOADER,
          {
            provide: BairrosService,
            useValue: {
              getBySlug: () => estoril,
              bairros: () => {
                throw new Error('Simulated render failure inside @boundary');
              },
            },
          },
        ],
      });

      const fixture = TestBed.createComponent(BairroDetailPageComponent);
      fixture.componentRef.setInput('slug', 'estoril');
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('app-not-found-page')).not.toBeNull();
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('404');

      const { mains, headers, footers } = getTopLevelLandmarks(root);
      expect(mains).toHaveLength(1);
      expect(headers).toHaveLength(1);
      expect(footers).toHaveLength(1);
      expect(mains[0].querySelector('main')).toBeNull();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
