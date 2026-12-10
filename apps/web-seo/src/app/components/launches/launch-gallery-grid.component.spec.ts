import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { terracoImageLoader } from '../../app.config';
import { type LaunchMediaItem } from '../../core';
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

describe('LaunchGalleryGridComponent', () => {
  let fixture: ComponentFixture<LaunchGalleryGridComponent>;

  it('renders lazy gallery thumbnails with responsive srcset width variants and mobile rail sizes', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchGalleryGridComponent],
      providers: [
        provideZonelessChangeDetection(),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      ],
    });

    fixture = TestBed.createComponent(LaunchGalleryGridComponent);
    fixture.componentRef.setInput('featuredImages', MOCK_MEDIA);
    fixture.componentRef.setInput('totalCount', 12);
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
});
