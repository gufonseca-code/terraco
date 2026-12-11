import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { FeaturedLaunchesComponent } from './featured-launches.component';

describe('FeaturedLaunchesComponent', () => {
  beforeAll(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn(() => ({
          matches: false,
          media: '',
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(() => false),
        })),
      });
    }
  });
  it('renders only secondary launches without duplicating the hero lead launch or marking cover images as high priority', async () => {
    TestBed.configureTestingModule({
      imports: [FeaturedLaunchesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly Lancamento[]>(LANCAMENTOS).asReadonly(),
            isLoadingList: signal(false).asReadonly(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const leadSlug = LANCAMENTOS[0]!.slug;
    const expectedSecondary = LANCAMENTOS.slice(1, 6);
    const cards = Array.from(root.querySelectorAll('app-launch-card'));
    expect(cards).toHaveLength(expectedSecondary.length);

    const coverImgs = Array.from(
      root.querySelectorAll<HTMLImageElement>('img[data-testid="lancamentos-cover-image"]'),
    );
    expect(coverImgs).toHaveLength(expectedSecondary.length);
    for (const img of coverImgs) {
      expect(img.getAttribute('data-slug')).not.toBe(leadSlug);
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('fetchpriority')).not.toBe('high');
    }

    fixture.destroy();
  });

  it('keeps the section heading and catalog link visible without rendering empty card containers when only one launch exists', async () => {
    TestBed.configureTestingModule({
      imports: [FeaturedLaunchesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<readonly Lancamento[]>([LANCAMENTOS[0]!]).asReadonly(),
            isLoadingList: signal(false).asReadonly(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(FeaturedLaunchesComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('section#lancamentos-selecionados')).not.toBeNull();
    expect(root.querySelector('h2')?.textContent?.trim()).toBe('Lançamentos selecionados em BH');
    expect(root.querySelector('a[href="/lancamentos"]')).not.toBeNull();
    expect(root.querySelectorAll('app-launch-card')).toHaveLength(0);

    fixture.destroy();
  });
});
