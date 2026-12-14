import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS, LancamentosService } from '../../core';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

describe('PrimeViewLandingComponent', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;
  let component: PrimeViewLandingComponent;

  beforeEach(() => {
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: () => ({
          matches: false,
          media: '',
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        }),
      });
    }
    if (typeof globalThis.IntersectionObserver === 'undefined') {
      class StubIntersectionObserver {
        observe(): void {
          return undefined;
        }
        unobserve(): void {
          return undefined;
        }
        disconnect(): void {
          return undefined;
        }
      }
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        writable: true,
        value: StubIntersectionObserver,
      });
    }

    if (typeof Element.prototype.scrollTo !== 'function') {
      Element.prototype.scrollTo = () => undefined;
    }

    TestBed.configureTestingModule({
      imports: [PrimeViewLandingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS).asReadonly(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PrimeViewLandingComponent);
    component = fixture.componentInstance;
  });

  it('prepends cover.webp at index 0 without duplication and excludes cover from heroSecondaryImages across all 4 launches', async () => {
    for (const slug of ['prime-view', 'upside-square', 'horizon', 'brumadinho-165']) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const gallery = component.galleryImages();
      expect(gallery[0]?.url).toBe(launch.imagem);

      const coverCount = gallery.filter((media) => media.url === launch.imagem).length;
      expect(coverCount).toBe(1);

      const secondary = component.heroSecondaryImages();
      expect(secondary.some((media) => media.url === launch.imagem)).toBe(false);
    }
  });

  it('renders a single consolidated hero gallery button with the expected aria-label', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view')!;
    fixture.componentRef.setInput('item', primeView);
    await fixture.whenStable();

    const heroButtons = fixture.nativeElement.querySelectorAll(
      'button[aria-label="Abrir galeria de imagens de Prime View"]',
    );
    expect(heroButtons.length).toBe(1);
  });

  it('renders compact hero notice, prior-reference price label, and payment conditions banner for expired Upside Square table', async () => {
    const upsideSquare = LANCAMENTOS.find((item) => item.slug === 'upside-square')!;
    fixture.componentRef.setInput('item', upsideSquare);
    await fixture.whenStable();

    const priceMetric = component.heroMetrics().find((m) => m.label.startsWith('A partir de'));
    expect(priceMetric?.label).toBe('A partir de (ref. anterior)');
    expect(priceMetric?.highlight).toBe(false);
    expect(priceMetric?.muted).toBe(true);

    const heroNotice = fixture.nativeElement.querySelector(
      '[data-testid="hero-expired-table-notice"]',
    ) as HTMLElement | null;
    expect(heroNotice).not.toBeNull();
    expect(heroNotice?.getAttribute('role')).toBe('status');
    expect(heroNotice?.textContent).toContain('Tabela nº 03/2026');
    expect(heroNotice?.textContent).toContain('30/11/2026');

    const heroWhatsapp = fixture.nativeElement.querySelector(
      '[data-testid="hero-expired-table-whatsapp"]',
    ) as HTMLAnchorElement | null;
    expect(heroWhatsapp?.href).toContain('wa.me/');
    expect(new URL(heroWhatsapp!.href).searchParams.get('text')).toContain('30/11/2026');

    const conditionsBanner = fixture.nativeElement.querySelector(
      '[data-testid="payment-conditions-expired-table-banner"]',
    ) as HTMLElement | null;
    expect(conditionsBanner).not.toBeNull();
    expect(conditionsBanner?.getAttribute('role')).toBe('status');
    expect(conditionsBanner?.textContent).toContain('Tabela nº 03/2026');
    expect(conditionsBanner?.textContent).toContain('30/11/2026');
  });

  it('renders no expiration notices and preserves A partir de label for launches with valid future tables', async () => {
    for (const slug of ['prime-view', 'horizon']) {
      const launch = LANCAMENTOS.find((item) => item.slug === slug)!;
      fixture.componentRef.setInput('item', launch);
      await fixture.whenStable();

      const priceMetric = component.heroMetrics().find((m) => m.label.startsWith('A partir de'));
      expect(priceMetric?.label).toBe('A partir de');
      expect(priceMetric?.highlight).toBe(true);

      expect(
        fixture.nativeElement.querySelector('[data-testid="hero-expired-table-notice"]'),
      ).toBeNull();
      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="payment-conditions-expired-table-banner"]',
        ),
      ).toBeNull();
    }
  });
});
