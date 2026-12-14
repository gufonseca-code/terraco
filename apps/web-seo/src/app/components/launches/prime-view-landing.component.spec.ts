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

  it('renders Brumadinho 165 updated price per m² and discrete book reference notice', async () => {
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165')!;
    fixture.componentRef.setInput('item', brumadinho);
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('R$ 10.456/m²');
    expect(text).toContain('Valor de referência do book. Sujeito a alteração');
  });
});
