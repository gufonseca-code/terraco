import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchEmbedMediaItem, LaunchMediaItem } from '../../core';
import { ImageLightboxComponent } from './image-lightbox.component';

const MOCK_IMAGES: readonly LaunchMediaItem[] = [
  {
    url: '/images/lancamentos/prime-view/gallery-1.webp',
    alt: 'Fachada do Prime View',
    width: 1200,
    height: 800,
    category: 'fachada',
  },
  {
    url: '/images/lancamentos/prime-view/gallery-2.webp',
    alt: 'Sala integrada',
    width: 1200,
    height: 800,
    category: 'apartamento',
  },
  {
    url: '/images/lancamentos/prime-view/gallery-3.webp',
    alt: 'Suíte master',
    width: 1200,
    height: 800,
    category: 'apartamento',
  },
  {
    url: '/images/lancamentos/prime-view/gallery-4.webp',
    alt: 'Piscina',
    width: 1200,
    height: 800,
    category: 'lazer',
  },
];

function stubDialogMethods(dialog: HTMLDialogElement): void {
  dialog.showModal = vi.fn(() => {
    dialog.setAttribute('open', '');
  });
  dialog.close = vi.fn(() => {
    dialog.removeAttribute('open');
  });
}

describe('ImageLightboxComponent', () => {
  let fixture: ComponentFixture<ImageLightboxComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ImageLightboxComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(ImageLightboxComponent);
    fixture.componentRef.setInput('images', MOCK_IMAGES);
    fixture.componentRef.setInput('isOpen', false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('filters photos by category chips when enableCategories is true and navigates via ArrowLeft/ArrowRight/Escape', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    fixture.componentRef.setInput('enableCategories', true);
    fixture.componentRef.setInput('initialCategory', 'apartamento');
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="lightbox-photo-counter"]')?.textContent?.trim()).toBe(
      '1 / 2',
    );

    const chips = Array.from(
      host.querySelectorAll('[data-testid="lightbox-category-chips"] button'),
    ) as HTMLButtonElement[];
    expect(chips.map((btn) => btn.getAttribute('data-category'))).toEqual([
      'all',
      'apartamento',
      'lazer',
      'fachada',
    ]);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(host.querySelector('[data-testid="lightbox-photo-counter"]')?.textContent?.trim()).toBe(
      '2 / 2',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(host.querySelector('[data-testid="lightbox-photo-counter"]')?.textContent?.trim()).toBe(
      '1 / 2',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps category chips hidden when enableCategories is false (floor plan usage)', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    fixture.componentRef.setInput('enableCategories', false);
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="lightbox-category-chips"]')).toBeNull();
    expect(host.querySelector('[data-testid="lightbox-photo-counter"]')?.textContent?.trim()).toBe(
      '1 / 4',
    );
  });

  it('renders click-to-load video and 360 tour embeds with allowlist enforcement and restrictive iframe attributes', async () => {
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    stubDialogMethods(dialog);

    const videos: readonly LaunchEmbedMediaItem[] = [
      {
        title: 'Tour guiado',
        url: 'https://www.youtube-nocookie.com/embed/abc123',
        duration: '1:45',
      },
      {
        title: 'Blocked video',
        url: 'https://malicious.example.com/embed/xyz',
      },
    ];
    const tour360: LaunchEmbedMediaItem = {
      title: 'Tour 360° Matterport',
      url: 'https://my.matterport.com/show/?m=abc123',
    };

    fixture.componentRef.setInput('videos', videos);
    fixture.componentRef.setInput('tour360', tour360);
    fixture.componentRef.setInput('initialMode', 'video');
    fixture.componentRef.setInput('isOpen', true);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.validVideos()).toHaveLength(1);
    expect(host.querySelector('iframe')).toBeNull();

    const activateBtn = host.querySelector(
      '[data-testid="lightbox-embed-activate-btn"]',
    ) as HTMLButtonElement | null;
    expect(activateBtn).not.toBeNull();
    activateBtn?.click();
    await fixture.whenStable();

    const iframe = host.querySelector(
      '[data-testid="lightbox-embed-iframe"]',
    ) as HTMLIFrameElement | null;
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin allow-presentation allow-popups',
    );
    expect(iframe?.getAttribute('loading')).toBe('lazy');
    expect(iframe?.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe?.getAttribute('allow')).toBe('fullscreen');

    // Switching to Tour 360° resets iframeActivated back to click-to-load facade
    const tourTab = host.querySelector(
      '[data-testid="lightbox-mode-tour360"]',
    ) as HTMLButtonElement | null;
    tourTab?.click();
    await fixture.whenStable();
    expect(host.querySelector('iframe')).toBeNull();
  });
});
