import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { type LaunchEmbedMediaItem, type LaunchMediaItem } from '../../core';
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
      providers: [provideZonelessChangeDetection()],
    });

    fixture = TestBed.createComponent(LaunchGalleryGridComponent);
    fixture.componentRef.setInput('featuredImages', media);
    fixture.componentRef.setInput('totalCount', totalCount);
  }

  it('classifies portrait vs landscape tiles, applies md:aspect-[4/5] to portraits, and clamps mobile aspect ratios', async () => {
    createComponent(MIXED_ORIENTATION_MEDIA, 26);
    await fixture.whenStable();

    const tiles = Array.from(
      fixture.nativeElement.querySelectorAll('button[data-orientation]'),
    ) as HTMLButtonElement[];
    expect(tiles).toHaveLength(4);

    expect(tiles[0]?.getAttribute('data-orientation')).toBe('portrait');
    expect(tiles[0]?.classList.contains('md:aspect-[4/5]')).toBe(true);
    expect(tiles[0]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('0.7500');

    expect(tiles[1]?.getAttribute('data-orientation')).toBe('landscape');
    expect(tiles[1]?.classList.contains('md:aspect-[4/3]')).toBe(true);
    expect(tiles[1]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('1.3333');

    expect(tiles[2]?.getAttribute('data-orientation')).toBe('portrait');
    expect(tiles[2]?.style.getPropertyValue('--gallery-mobile-ratio')).toBe('0.7619');

    expect(tiles[3]?.getAttribute('data-orientation')).toBe('landscape');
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

  it('renders category filter chips with tabular counts, filters displayed photos, and emits scoped lightbox payloads', async () => {
    const categorizedMedia: readonly LaunchMediaItem[] = [
      {
        url: '/images/lancamentos/prime-view/fachada-principal.webp',
        alt: 'Fachada',
        width: 800,
        height: 600,
        category: 'fachada',
      },
      {
        url: '/images/lancamentos/prime-view/piscina.webp',
        alt: 'Piscina',
        width: 800,
        height: 550,
        category: 'lazer',
      },
      {
        url: '/images/lancamentos/prime-view/sala.webp',
        alt: 'Sala integrada',
        width: 800,
        height: 600,
        category: 'apartamento',
      },
      {
        url: '/images/lancamentos/prime-view/suite.webp',
        alt: 'Suíte',
        width: 800,
        height: 600,
        category: 'apartamento',
      },
    ];

    createComponent(categorizedMedia, categorizedMedia.length);
    fixture.componentRef.setInput('allImages', categorizedMedia);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const chips = Array.from(
      host.querySelectorAll('[data-testid="gallery-category-chips"] button'),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.getAttribute('data-category'))).toEqual([
      'all',
      'apartamento',
      'lazer',
      'fachada',
    ]);
    expect(chips[0]?.textContent).toContain('Todas');
    expect(chips[0]?.textContent).toContain('4');
    expect(chips[1]?.textContent).toContain('Apartamento');
    expect(chips[1]?.textContent).toContain('2');

    chips[1]?.click();
    await fixture.whenStable();
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('true');

    const tiles = Array.from(
      host.querySelectorAll('button[data-orientation]'),
    ) as HTMLButtonElement[];
    expect(tiles).toHaveLength(2);

    const categorySpy = vi.fn();
    fixture.componentInstance.openCategoryLightbox.subscribe(categorySpy);
    tiles[1]?.click();
    expect(categorySpy).toHaveBeenCalledWith({ category: 'apartamento', index: 1 });
  });

  it('hides media mode tabs when no embeds exist and mounts iframes only after explicit click with restrictive attributes', async () => {
    createComponent(MOCK_MEDIA, 2);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="gallery-mode-video"]')).toBeNull();
    expect(host.querySelector('[data-testid="gallery-mode-tour360"]')).toBeNull();
    expect(host.querySelector('iframe')).toBeNull();

    const videos: readonly LaunchEmbedMediaItem[] = [
      {
        title: 'Tour guiado Prime View',
        url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
        posterUrl: '/images/lancamentos/prime-view/piscina.webp',
        duration: '2:15',
      },
      {
        title: 'Vídeo não autorizado',
        url: 'https://evil.example.com/embed/bad',
      },
    ];
    const tour360: LaunchEmbedMediaItem = {
      title: 'Tour 360° do decorado',
      url: 'https://my.matterport.com/show/?m=abc123',
      posterUrl: '/images/lancamentos/prime-view/piscina.webp',
    };

    fixture.componentRef.setInput('videos', videos);
    fixture.componentRef.setInput('tour360', tour360);
    await fixture.whenStable();

    // Disallowed video filtered out
    expect(fixture.componentInstance.validVideos()).toHaveLength(1);
    expect(host.querySelector('iframe')).toBeNull();

    // Switch to Video tab -> still 0 iframes until click
    const videoTab = host.querySelector(
      '[data-testid="gallery-mode-video"]',
    ) as HTMLButtonElement | null;
    expect(videoTab).not.toBeNull();
    videoTab?.click();
    await fixture.whenStable();
    expect(host.querySelector('iframe')).toBeNull();

    // Click poster facade activate button -> mounts sandboxed iframe
    const activateBtn = host.querySelector(
      '[data-testid="gallery-embed-activate-btn"]',
    ) as HTMLButtonElement | null;
    expect(activateBtn).not.toBeNull();
    activateBtn?.click();
    await fixture.whenStable();

    const iframe = host.querySelector(
      '[data-testid="gallery-embed-iframe"]',
    ) as HTMLIFrameElement | null;
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin allow-presentation allow-popups',
    );
    expect(iframe?.getAttribute('loading')).toBe('lazy');
    expect(iframe?.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe?.getAttribute('allow')).toBe('fullscreen');
  });
});
