import { IMAGE_LOADER, type ImageLoaderConfig } from '@angular/common';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FavoritesService, LANCAMENTOS, LancamentosService } from '../../core';
import { FavoritesTrayComponent } from './favorites-tray.component';

const testImageLoader = (config: ImageLoaderConfig): string => {
  if (
    config.width &&
    /^\/images\/lancamentos\/(prime-view|horizon|upside-square|brumadinho-165)\/cover\.webp$/.test(
      config.src,
    )
  ) {
    if (config.width <= 200) {
      return config.src.replace(/\/cover\.webp$/, '/cover-200w.webp');
    }
    if (config.width <= 400) {
      return config.src.replace(/\/cover\.webp$/, '/cover-400w.webp');
    }
    if (
      config.width <= 640 &&
      /^\/images\/lancamentos\/(prime-view|brumadinho-165)\/cover\.webp$/.test(config.src)
    ) {
      return config.src.replace(/\/cover\.webp$/, '/cover-640w.webp');
    }
  }
  return config.src;
};

describe('FavoritesTrayComponent', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let favoritesService: FavoritesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: testImageLoader },
        { provide: LancamentosService, useValue: { lancamentos: signal(LANCAMENTOS) } },
      ],
    });
    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
    favoritesService = TestBed.inject(FavoritesService);

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement | null;
    if (dialog && typeof dialog.showModal !== 'function') {
      dialog.showModal = () => {
        dialog.setAttribute('open', '');
      };
      dialog.close = () => {
        dialog.removeAttribute('open');
      };
    }
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders comparison thumbnails with NgOptimizedImage responsive srcset, sizes, and lazy loading', async () => {
    favoritesService.toggle('prime-view');
    favoritesService.toggle('horizon');
    await fixture.whenStable();

    component.open();
    await fixture.whenStable();

    const images = Array.from(
      fixture.nativeElement.querySelectorAll('table thead img'),
    ) as HTMLImageElement[];
    expect(images).toHaveLength(2);

    for (const img of images) {
      expect(img.getAttribute('srcset')).toContain('-400w.webp 400w');
      expect(img.getAttribute('sizes')).toContain('(max-width: 1023px) 220px, 320px');
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('fetchpriority')).not.toBe('high');
    }
  });
});
