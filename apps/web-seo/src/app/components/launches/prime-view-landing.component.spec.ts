import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BAIRROS_BH } from '../../core/bairros.data';
import { BairrosService } from '../../core/bairros.service';
import { LANCAMENTOS, type Lancamento } from '../../core/lancamentos.data';
import { LancamentosService } from '../../core/lancamentos.service';
import { UtmService } from '../../core/utm.service';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];

  observe(): void {
    // No-op in jsdom unit tests.
  }

  unobserve(): void {
    // No-op in jsdom unit tests.
  }

  disconnect(): void {
    // No-op in jsdom unit tests.
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

describe('PrimeViewLandingComponent categorized gallery & media hub', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;
  let component: PrimeViewLandingComponent;

  const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;

  beforeAll(() => {
    if (!('IntersectionObserver' in globalThis)) {
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        writable: true,
        value: MockIntersectionObserver,
      });
    }
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...LANCAMENTOS]),
            isLoadingList: signal(false),
          },
        },
        {
          provide: BairrosService,
          useValue: {
            bairros: signal([...BAIRROS_BH]),
          },
        },
        {
          provide: UtmService,
          useValue: {
            buildWhatsAppUrl: (msg: string) => `https://wa.me/test?text=${encodeURIComponent(msg)}`,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PrimeViewLandingComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', primeView);
  });

  it('hides hero video and 360 tour pills when the launch has no embeds and mounts zero iframes', async () => {
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="hero-media-photos-pill"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="hero-media-video-pill"]')).toBeNull();
    expect(host.querySelector('[data-testid="hero-media-tour360-pill"]')).toBeNull();
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('shows conditional hero video/360 pills when allowlisted embeds exist and opens lightbox scoped to category or media mode', async () => {
    fixture.componentRef.setInput('item', {
      ...primeView,
      videos: [
        {
          url: 'https://www.youtube-nocookie.com/embed/abc123',
          title: 'Tour guiado Prime View',
          duration: '2:15',
        },
      ],
      tour360: {
        url: 'https://my.matterport.com/show/?m=abc123',
        title: 'Tour 360° Prime View',
      },
    });
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const videoPill = host.querySelector(
      '[data-testid="hero-media-video-pill"]',
    ) as HTMLButtonElement | null;
    const tourPill = host.querySelector(
      '[data-testid="hero-media-tour360-pill"]',
    ) as HTMLButtonElement | null;
    expect(videoPill).not.toBeNull();
    expect(tourPill).not.toBeNull();
    expect(host.querySelector('iframe')).toBeNull();

    videoPill?.click();
    await fixture.whenStable();
    expect(component.lightboxOpen()).toBe(true);
    expect(component.lightboxMode()).toBe('video');

    component.openCategoryLightbox('apartamento', 2);
    expect(component.lightboxOpen()).toBe(true);
    expect(component.lightboxMode()).toBe('photos');
    expect(component.lightboxCategory()).toBe('apartamento');
    expect(component.lightboxIndex()).toBe(2);
  });
});
