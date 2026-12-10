import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { type LaunchMediaItem } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchGalleryGridComponent } from './launch-gallery-grid.component';

const MOCK_MEDIA: readonly LaunchMediaItem[] = [
  {
    url: '/images/lancamentos/prime-view/piscina.webp',
    alt: 'Piscina do Prime View',
    width: 800,
    height: 550,
  },
  {
    url: '/images/lancamentos/brumadinho-165/rooftop-convivencia.webp',
    alt: 'Rooftop do Brumadinho 165',
    width: 1600,
    height: 1067,
  },
];

const MIXED_ORIENTATION_MEDIA: readonly LaunchMediaItem[] = [
  {
    url: '/images/lancamentos/prime-view/vista-aerea.webp',
    alt: 'Vista aérea portrait',
    width: 800,
    height: 1280,
  },
  {
    url: '/images/lancamentos/prime-view/piscina.webp',
    alt: 'Piscina landscape',
    width: 800,
    height: 550,
  },
  {
    url: '/images/lancamentos/prime-view/espaco-gourmet.webp',
    alt: 'Espaço gourmet portrait suave',
    width: 800,
    height: 1050,
  },
  {
    url: '/images/lancamentos/prime-view/sem-dimensoes.webp',
    alt: 'Foto sem dimensões explícitas',
  },
];

describe('LaunchGalleryGridComponent', () => {
  let fixture: ComponentFixture<LaunchGalleryGridComponent>;

  function createComponent(media: readonly LaunchMediaItem[], totalCount = 12): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LaunchGalleryGridComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      ],
    });

    fixture = TestBed.createComponent(LaunchGalleryGridComponent);
    fixture.componentRef.setInput('featuredImages', media);
    fixture.componentRef.setInput('totalCount', totalCount);
  }

  it('renders lazy gallery thumbnails with responsive srcset width variants and mobile rail sizes', async () => {
    createComponent(MOCK_MEDIA, 12);
    await fixture.whenStable();

    const imgs = Array.from(fixture.nativeElement.querySelectorAll('img')) as HTMLImageElement[];
    expect(imgs).toHaveLength(2);

    expect(imgs[0]?.getAttribute('loading')).toBe('lazy');
    expect(imgs[0]?.getAttribute('fetchpriority')).not.toBe('high');
    expect(imgs[0]?.getAttribute('sizes')).toContain(
      '(max-width: 390px) 82vw, (max-width: 767px) 320px, 33vw',
    );
    expect(imgs[0]?.getAttribute('srcset')).toContain(
      '/images/lancamentos/prime-view/piscina-400w.webp 400w',
    );
    expect(imgs[0]?.getAttribute('srcset')).toContain(
      '/images/lancamentos/prime-view/piscina-640w.webp 640w',
    );

    expect(imgs[1]?.getAttribute('srcset')).toContain(
      '/images/lancamentos/brumadinho-165/rooftop-convivencia-1200w.webp 1200w',
    );
  });

  it('classifies portrait vs landscape tiles, applies md:aspect-[4/5] to portraits, and clamps mobile aspect ratios to [3/4, 4/3]', async () => {
    createComponent(MIXED_ORIENTATION_MEDIA, 26);
    await fixture.whenStable();

    const tiles = Array.from(
      fixture.nativeElement.querySelectorAll('button[data-orientation]'),
    ) as HTMLButtonElement[];
    expect(tiles).toHaveLength(4);

    // 800x1280 portrait -> clamped to 3/4 (0.7500) on mobile, 4/5 on desktop
    expect(tiles[0]?.getAttribute('data-orientation')).toBe('portrait');
    expect(tiles[0]?.classList.contains('md:aspect-[4/5]')).toBe(true);
    expect(tiles[0]?.classList.contains('h-[240px]')).toBe(true);
    expect(tiles[0]?.classList.contains('sm:h-[280px]')).toBe(true);
    expect(tiles[0]?.classList.contains('max-w-[82vw]')).toBe(true);
    expect(tiles[0]?.classList.contains('md:max-w-none')).toBe(true);
    expect(tiles[0]?.classList.contains('md:h-auto')).toBe(true);
    expect(tiles[0]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('0.7500');

    // 800x550 landscape -> clamped to 4/3 (1.3333) on mobile, 4/3 on desktop
    expect(tiles[1]?.getAttribute('data-orientation')).toBe('landscape');
    expect(tiles[1]?.classList.contains('md:aspect-[4/3]')).toBe(true);
    expect(tiles[1]?.classList.contains('h-[240px]')).toBe(true);
    expect(tiles[1]?.classList.contains('sm:h-[280px]')).toBe(true);
    expect(tiles[1]?.classList.contains('max-w-[82vw]')).toBe(true);
    expect(tiles[1]?.classList.contains('md:max-w-none')).toBe(true);
    expect(tiles[1]?.classList.contains('md:h-auto')).toBe(true);
    expect(tiles[1]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('1.3333');

    // 800x1050 portrait (0.7619) -> stays within [0.75, 1.3333]
    expect(tiles[2]?.getAttribute('data-orientation')).toBe('portrait');
    expect(tiles[2]?.classList.contains('md:aspect-[4/5]')).toBe(true);
    expect(tiles[2]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('0.7619');

    // Missing dimensions -> defaults to landscape 4/3
    expect(tiles[3]?.getAttribute('data-orientation')).toBe('landscape');
    expect(tiles[3]?.classList.contains('md:aspect-[4/3]')).toBe(true);
    expect(tiles[3]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('1.3333');

    const emitSpy = vi.fn();
    fixture.componentInstance.openLightbox.subscribe(emitSpy);
    tiles[2]?.click();
    expect(emitSpy).toHaveBeenCalledWith(2);
  });

  it('keeps vertical crop loss at or below 30% for all portrait gallery photos across all launches', () => {
    createComponent(MOCK_MEDIA, 2);
    const component = fixture.componentInstance;

    const allPortraitPhotos = LANCAMENTOS.flatMap((launch) => launch.galeria ?? []).filter(
      (media) => component.isPortrait(media),
    );
    expect(allPortraitPhotos.length).toBeGreaterThan(0);

    for (const media of allPortraitPhotos) {
      const naturalRatio = media.width! / media.height!;
      const desktopRatio = 4 / 5;
      const mobileRatio = Number.parseFloat(component.mobileAspectRatio(media));

      const desktopVerticalLoss = Math.max(0, 1 - naturalRatio / desktopRatio);
      const mobileVerticalLoss = Math.max(0, 1 - naturalRatio / mobileRatio);

      expect(desktopVerticalLoss).toBeLessThanOrEqual(0.3);
      expect(mobileVerticalLoss).toBeLessThanOrEqual(0.3);
    }
  });
});
