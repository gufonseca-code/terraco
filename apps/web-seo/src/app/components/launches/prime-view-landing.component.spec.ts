import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

const TRANSPARENT_PIXEL_GIF =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

describe('PrimeViewLandingComponent', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;
  let component: PrimeViewLandingComponent;

  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');

  beforeAll(() => {
    if (typeof Element.prototype.scrollTo !== 'function') {
      Element.prototype.scrollTo = () => undefined;
    }
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(PrimeViewLandingComponent);
    component = fixture.componentInstance;

    if (!primeView) {
      throw new Error('Expected prime-view launch fixture in LANCAMENTOS');
    }

    fixture.componentRef.setInput('item', primeView);
  });

  it('gates secondary hero preview images behind a desktop media query with lazy low-priority fallback', async () => {
    await fixture.whenStable();

    const secondaryPreviews = component.heroSecondaryImages();
    expect(secondaryPreviews.length).toBeGreaterThan(0);

    const pictures = Array.from(
      fixture.nativeElement.querySelectorAll('picture'),
    ) as HTMLPictureElement[];
    expect(pictures).toHaveLength(secondaryPreviews.length);

    secondaryPreviews.forEach((preview, index) => {
      const picture = pictures[index];
      const source = picture.querySelector('source');
      const img = picture.querySelector('img');

      expect(source).not.toBeNull();
      expect(source?.getAttribute('media')).toBe('(min-width: 1024px)');
      expect(source?.getAttribute('srcset')).toBe(preview.url);

      expect(img).not.toBeNull();
      expect(img?.getAttribute('src')).toBe(TRANSPARENT_PIXEL_GIF);
      expect(img?.getAttribute('src')).not.toBe(preview.url);
      expect(img?.getAttribute('loading')).toBe('lazy');
      expect(img?.getAttribute('fetchpriority')).toBe('low');
      expect(img?.getAttribute('decoding')).toBe('async');
      expect(img?.getAttribute('alt')).toBe(preview.alt);
    });
  });

  it('opens the lightbox for the selected secondary preview when clicked', async () => {
    await fixture.whenStable();

    const secondaryPreviews = component.heroSecondaryImages();
    const firstPreview = secondaryPreviews[0];
    const previewButton = fixture.nativeElement.querySelector(
      `button[aria-label="Ampliar foto: ${firstPreview.alt}"]`,
    ) as HTMLButtonElement | null;

    expect(previewButton).not.toBeNull();
    previewButton?.click();
    await fixture.whenStable();

    expect(component.lightboxOpen()).toBe(true);
    expect(component.lightboxIndex()).toBe(
      component.galleryImages().findIndex((media) => media.url === firstPreview.url),
    );
  });
});
