import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { LANCAMENTOS, LancamentosService } from '../../core';
import { PrimeViewLandingComponent } from './prime-view-landing.component';

class MockIntersectionObserver implements IntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;
  readonly rootMargin: string;
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[];
  readonly observed = new Set<Element>();
  disconnected = false;

  constructor(
    private readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.rootMargin = options?.rootMargin ?? '';
    const threshold = options?.threshold ?? 0;
    this.thresholds = Array.isArray(threshold) ? threshold : [threshold];
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.add(target);
  }

  unobserve(target: Element): void {
    this.observed.delete(target);
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger(entries: Partial<IntersectionObserverEntry>[]): void {
    this.callback(entries as IntersectionObserverEntry[], this);
  }
}

describe('PrimeViewLandingComponent', () => {
  let fixture: ComponentFixture<PrimeViewLandingComponent>;
  let component: PrimeViewLandingComponent;
  let originalIntersectionObserver: typeof globalThis.IntersectionObserver | undefined;
  let originalWindowScrollTo: typeof window.scrollTo;

  beforeEach(() => {
    MockIntersectionObserver.instances = [];
    originalIntersectionObserver = globalThis.IntersectionObserver;
    originalWindowScrollTo = window.scrollTo;

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        media: '',
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      })),
    });

    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      value: MockIntersectionObserver,
    });

    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: vi.fn(),
    });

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

  afterEach(() => {
    fixture.destroy();
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      value: originalIntersectionObserver,
    });
    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: originalWindowScrollTo,
    });
  });

  function findScrollSpyObservers(): MockIntersectionObserver[] {
    return MockIntersectionObserver.instances.filter(
      (instance) => instance.rootMargin === '-18% 0px -62% 0px',
    );
  }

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
