import { Component, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ScrollRevealDirective } from './scroll-reveal.directive';

@Component({
  imports: [ScrollRevealDirective],
  template: `
    <div id="default-reveal" appScrollReveal>
      <a id="default-link" href="#default">Default</a>
    </div>
    <div id="delayed-reveal" appScrollReveal [revealDelayMs]="150">
      <a id="delayed-link" href="#delayed">Delayed</a>
    </div>
    <div id="large-delay-reveal" appScrollReveal [revealDelayMs]="900">Large Delay</div>
  `,
})
class TestHostComponent {}

describe('ScrollRevealDirective', () => {
  const originalMatchMedia = window.matchMedia;
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalCSS = globalThis.CSS;

  let observerCallbacks: Map<Element, IntersectionObserverCallback>;
  let observeSpy: ReturnType<typeof vi.fn<(target: Element) => void>>;
  let disconnectSpy: ReturnType<typeof vi.fn<() => void>>;

  const mockMatchMedia = (reducedMotion: boolean): void => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: reducedMotion && query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  };

  const mockCssSupports = (supported: boolean): void => {
    Object.defineProperty(globalThis, 'CSS', {
      configurable: true,
      writable: true,
      value: {
        supports: vi.fn().mockReturnValue(supported),
      },
    });
  };

  const mockIntersectionObserver = (): void => {
    observerCallbacks = new Map();
    observeSpy = vi.fn();
    disconnectSpy = vi.fn();

    class MockIntersectionObserver {
      private readonly callback: IntersectionObserverCallback;

      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }

      observe = (target: Element) => {
        observeSpy(target);
        observerCallbacks.set(target, this.callback);
      };
      unobserve = vi.fn();
      disconnect = disconnectSpy;
      takeRecords = vi.fn().mockReturnValue([]);
      root = null;
      rootMargin = '';
      thresholds = [];
    }

    Object.defineProperty(globalThis, 'IntersectionObserver', {
      configurable: true,
      writable: true,
      value: MockIntersectionObserver,
    });
  };

  beforeEach(() => {
    mockMatchMedia(false);
    mockIntersectionObserver();
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      configurable: true,
      writable: true,
      value: originalIntersectionObserver,
    });
    Object.defineProperty(globalThis, 'CSS', {
      configurable: true,
      writable: true,
      value: originalCSS,
    });
    vi.restoreAllMocks();
  });

  it('maps positive revealDelayMs into bounded animation-range entry custom properties under view() timeline', async () => {
    mockCssSupports(true);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const defaultEl = fixture.nativeElement.querySelector('#default-reveal') as HTMLElement;
    const delayedEl = fixture.nativeElement.querySelector('#delayed-reveal') as HTMLElement;
    const largeDelayEl = fixture.nativeElement.querySelector('#large-delay-reveal') as HTMLElement;

    expect(defaultEl.style.getPropertyValue('--terraco-reveal-start')).toBe('');
    expect(defaultEl.style.getPropertyValue('--terraco-reveal-end')).toBe('');
    expect(defaultEl.style.animationDelay).toBe('');

    expect(delayedEl.style.getPropertyValue('--terraco-reveal-start')).toBe('10%');
    expect(delayedEl.style.getPropertyValue('--terraco-reveal-end')).toBe('38%');
    expect(delayedEl.style.animationDelay).toBe('');

    expect(largeDelayEl.style.getPropertyValue('--terraco-reveal-start')).toBe('24%');
    expect(largeDelayEl.style.getPropertyValue('--terraco-reveal-end')).toBe('52%');
    expect(largeDelayEl.style.animationDelay).toBe('');
    expect(observeSpy).not.toHaveBeenCalled();
  });

  it('applies transitionDelay under IntersectionObserver fallback when view() timeline is unsupported', async () => {
    mockCssSupports(false);

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: window.innerHeight + 200,
      bottom: window.innerHeight + 300,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
      x: 0,
      y: window.innerHeight + 200,
      toJSON: () => ({}),
    });

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const delayedEl = fixture.nativeElement.querySelector('#delayed-reveal') as HTMLElement;
    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(true);
    expect(observeSpy).toHaveBeenCalled();

    observerCallbacks.get(delayedEl)?.(
      [{ isIntersecting: true, target: delayedEl } as unknown as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    expect(delayedEl.style.transitionDelay).toBe('150ms');
    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(false);
    expect(delayedEl.classList.contains('terraco-scroll-visible')).toBe(true);
  });

  it('skips scroll reveal styles when prefers-reduced-motion is active', async () => {
    mockMatchMedia(true);
    mockCssSupports(true);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const delayedEl = fixture.nativeElement.querySelector('#delayed-reveal') as HTMLElement;
    expect(delayedEl.style.getPropertyValue('--terraco-reveal-start')).toBe('');
    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(false);
    expect(observeSpy).not.toHaveBeenCalled();
  });

  it('keeps SSR content immediately visible without setting browser styles or observers', async () => {
    mockCssSupports(false);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const delayedEl = fixture.nativeElement.querySelector('#delayed-reveal') as HTMLElement;
    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(false);
    expect(delayedEl.style.getPropertyValue('--terraco-reveal-start')).toBe('');
    expect(observeSpy).not.toHaveBeenCalled();

    const delayedLink = fixture.nativeElement.querySelector('#delayed-link') as HTMLAnchorElement;
    delayedLink.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(delayedEl.classList.contains('terraco-scroll-visible')).toBe(false);
  });

  it('permanently reveals and disconnects observer on focusin in IntersectionObserver mode', async () => {
    mockCssSupports(false);

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: window.innerHeight + 200,
      bottom: window.innerHeight + 300,
      left: 0,
      right: 100,
      width: 100,
      height: 100,
      x: 0,
      y: window.innerHeight + 200,
      toJSON: () => ({}),
    });

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const delayedEl = fixture.nativeElement.querySelector('#delayed-reveal') as HTMLElement;
    const delayedLink = fixture.nativeElement.querySelector('#delayed-link') as HTMLAnchorElement;
    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(true);

    delayedLink.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    expect(delayedEl.classList.contains('terraco-scroll-pending')).toBe(false);
    expect(delayedEl.classList.contains('terraco-scroll-visible')).toBe(true);
    expect(disconnectSpy).toHaveBeenCalled();

    // Remains visible after focus leaves
    delayedLink.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(delayedEl.classList.contains('terraco-scroll-visible')).toBe(true);
  });

  it('permanently marks element visible on focusin in CSS view() timeline mode', async () => {
    mockCssSupports(true);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const defaultEl = fixture.nativeElement.querySelector('#default-reveal') as HTMLElement;
    const defaultLink = fixture.nativeElement.querySelector('#default-link') as HTMLAnchorElement;
    expect(defaultEl.classList.contains('terraco-scroll-visible')).toBe(false);

    defaultLink.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(defaultEl.classList.contains('terraco-scroll-visible')).toBe(true);

    // Remains visible after focus leaves
    defaultLink.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(defaultEl.classList.contains('terraco-scroll-visible')).toBe(true);
  });
});
