import { Component, PLATFORM_ID, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileRailImageGateDirective } from './mobile-rail-image-gate.directive';

@Component({
  selector: 'app-rail-gate-host',
  imports: [MobileRailImageGateDirective],
  template: `
    <div class="terraco-mobile-rail" data-testid="rail">
      @for (item of items(); track item; let idx = $index) {
        <article #gate="mobileRailGate" [appMobileRailGate]="idx" [attr.data-card]="item">
          @if (gate.shouldLoad()) {
            <img [attr.data-img]="item" alt="" />
          } @else {
            <span class="terraco-skeleton" [attr.data-skeleton]="item"></span>
          }
        </article>
      }
    </div>
  `,
})
class RailGateHostComponent {
  readonly items = signal(['card-0', 'card-1', 'card-2']);
}

interface MockObserverInstance {
  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  readonly observed: Element[];
  readonly disconnect: ReturnType<typeof vi.fn>;
}

describe('MobileRailImageGateDirective', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  function installMockObservers(desktopMatches: boolean) {
    const observers: MockObserverInstance[] = [];
    const mediaListeners: ((event: MediaQueryListEvent) => void)[] = [];

    class FakeIntersectionObserver implements IntersectionObserver {
      readonly root: Element | Document | null;
      readonly rootMargin: string;
      readonly scrollMargin = '0px';
      readonly thresholds: readonly number[];
      readonly observed: Element[] = [];
      readonly disconnect = vi.fn();

      constructor(
        public readonly callback: IntersectionObserverCallback,
        public readonly options?: IntersectionObserverInit,
      ) {
        this.root = options?.root ?? null;
        this.rootMargin = options?.rootMargin ?? '0px';
        this.thresholds = Array.isArray(options?.threshold)
          ? options.threshold
          : [options?.threshold ?? 0];
        observers.push(this);
      }

      observe(target: Element): void {
        this.observed.push(target);
      }

      unobserve(): void {
        // noop
      }

      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }

    globalThis.IntersectionObserver =
      FakeIntersectionObserver as unknown as typeof IntersectionObserver;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: desktopMatches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          mediaListeners.push(listener);
        },
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
      })),
    });

    return {
      observers,
      triggerDesktopMatch() {
        for (const listener of mediaListeners) {
          listener({ matches: true } as MediaQueryListEvent);
        }
      },
    };
  }

  it('renders only idx === 0 in SSR and keeps idx > 0 as skeleton placeholders', async () => {
    TestBed.configureTestingModule({
      imports: [RailGateHostComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(RailGateHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-img="card-0"]')).not.toBeNull();
    expect(root.querySelector('[data-img="card-1"]')).toBeNull();
    expect(root.querySelector('[data-img="card-2"]')).toBeNull();
    expect(root.querySelector('[data-skeleton="card-1"]')).not.toBeNull();
    expect(root.querySelector('[data-skeleton="card-2"]')).not.toBeNull();
  });

  it('defers idx > 0 on mobile viewports (< 768px) until horizontal scroll and intersection', async () => {
    const { observers } = installMockObservers(false);

    TestBed.configureTestingModule({
      imports: [RailGateHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(RailGateHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const rail = root.querySelector<HTMLElement>('[data-testid="rail"]')!;
    const card1 = root.querySelector<HTMLElement>('[data-card="card-1"]')!;

    // Initially only card-0 renders its <img>
    expect(root.querySelector('[data-img="card-0"]')).not.toBeNull();
    expect(root.querySelector('[data-img="card-1"]')).toBeNull();
    expect(root.querySelector('[data-img="card-2"]')).toBeNull();

    // A small right-edge peek (< 35%) on initial load does NOT trigger activation
    const card1InitialObserver = observers.find((obs) => obs.observed.includes(card1));
    expect(card1InitialObserver).toBeDefined();
    card1InitialObserver!.callback(
      [
        {
          isIntersecting: true,
          intersectionRatio: 0.12,
          target: card1,
        } as unknown as IntersectionObserverEntry,
      ],
      card1InitialObserver as unknown as IntersectionObserver,
    );
    await fixture.whenStable();
    expect(root.querySelector('[data-img="card-1"]')).toBeNull();

    // Once user scrolls horizontally, preload observer activates intersecting card
    Object.defineProperty(rail, 'scrollLeft', { configurable: true, value: 80 });
    rail.dispatchEvent(new Event('scroll'));

    const preloadObserver = observers.find(
      (obs) => obs.observed.includes(card1) && obs.options?.rootMargin?.includes('160px'),
    );
    expect(preloadObserver).toBeDefined();

    preloadObserver!.callback(
      [
        {
          isIntersecting: true,
          intersectionRatio: 0.2,
          target: card1,
        } as unknown as IntersectionObserverEntry,
      ],
      preloadObserver as unknown as IntersectionObserver,
    );
    await fixture.whenStable();

    expect(root.querySelector('[data-img="card-1"]')).not.toBeNull();
    expect(root.querySelector('[data-img="card-2"]')).toBeNull();
  });

  it('activates all cards immediately on desktop viewports (>= 768px) or when resizing to >= 768px', async () => {
    const { triggerDesktopMatch } = installMockObservers(false);

    TestBed.configureTestingModule({
      imports: [RailGateHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(RailGateHostComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-img="card-1"]')).toBeNull();
    expect(root.querySelector('[data-img="card-2"]')).toBeNull();

    triggerDesktopMatch();
    await fixture.whenStable();

    expect(root.querySelector('[data-img="card-0"]')).not.toBeNull();
    expect(root.querySelector('[data-img="card-1"]')).not.toBeNull();
    expect(root.querySelector('[data-img="card-2"]')).not.toBeNull();
  });
});
