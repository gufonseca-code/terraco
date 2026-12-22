import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  type Event as RouterEvent,
} from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { ViewTransitionDirective, ViewTransitionStateService } from './view-transition.directive';

function createDeferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

@Component({
  imports: [ViewTransitionDirective],
  template: `
    <div
      data-testid="launch-img"
      appViewTransition="launch-image"
      [vtSlug]="slug()"
      [vtEnabled]="enabled()"
    ></div>
    <h2 data-testid="bairro-title" appViewTransition="bairro-title" [vtSlug]="bairroSlug()">
      Estoril
    </h2>
  `,
})
class TestHostComponent {
  readonly slug = signal('prime-view');
  readonly enabled = signal(true);
  readonly bairroSlug = signal('estoril');
}

describe('ViewTransitionStateService & ViewTransitionDirective', () => {
  let routerEvents$: Subject<RouterEvent>;
  let routerMock: { url: string; events: Subject<RouterEvent> };
  let originalMatchMedia: typeof window.matchMedia | undefined;
  let mediaListeners: ((event: MediaQueryListEvent) => void)[];
  let mediaMatches: boolean;

  beforeEach(() => {
    routerEvents$ = new Subject<RouterEvent>();
    routerMock = { url: '/', events: routerEvents$ };
    mediaListeners = [];
    mediaMatches = true;
    originalMatchMedia = window.matchMedia;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(min-width: 1024px)' ? mediaMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
          mediaListeners.push(cb);
        }),
        removeEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
          mediaListeners = mediaListeners.filter((listener) => listener !== cb);
        }),
        dispatchEvent: vi.fn(),
      })),
    });

    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideZonelessChangeDetection(), { provide: Router, useValue: routerMock }],
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('tracks desktop viewport state from (min-width: 1024px) and reacts to change events', () => {
    const service = TestBed.inject(ViewTransitionStateService);
    expect(service.isDesktopViewport()).toBe(true);

    for (const listener of mediaListeners) {
      listener({ matches: false } as MediaQueryListEvent);
    }
    expect(service.isDesktopViewport()).toBe(false);

    for (const listener of mediaListeners) {
      listener({ matches: true } as MediaQueryListEvent);
    }
    expect(service.isDesktopViewport()).toBe(true);
  });

  it('clears activeSlug after NavigationEnd, NavigationCancel, and NavigationError when no transition is active', () => {
    const service = TestBed.inject(ViewTransitionStateService);

    routerEvents$.next(new NavigationStart(1, '/lancamentos/prime-view'));
    expect(service.activeSlug()).toBe('prime-view');

    routerEvents$.next(new NavigationEnd(1, '/lancamentos/prime-view', '/lancamentos/prime-view'));
    expect(service.activeSlug()).toBeNull();

    routerEvents$.next(new NavigationStart(2, '/lancamentos/horizon'));
    expect(service.activeSlug()).toBe('horizon');

    routerEvents$.next(new NavigationCancel(2, '/lancamentos/horizon', 'cancelled'));
    expect(service.activeSlug()).toBeNull();

    routerEvents$.next(new NavigationStart(3, '/bairros/estoril'));
    expect(service.activeSlug()).toBe('estoril');

    routerEvents$.next(new NavigationError(3, '/bairros/estoril', new Error('failed')));
    expect(service.activeSlug()).toBeNull();
  });

  it('waits for tracked ViewTransition.finished before clearing activeSlug and ignores stale settles', async () => {
    const service = TestBed.inject(ViewTransitionStateService);
    const firstFinished = createDeferred();
    const firstTransition = {
      finished: firstFinished.promise,
      ready: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
      skipTransition: vi.fn(),
    } as unknown as ViewTransition;

    routerEvents$.next(new NavigationStart(1, '/lancamentos/prime-view'));
    service.trackTransition(firstTransition);
    routerEvents$.next(new NavigationEnd(1, '/lancamentos/prime-view', '/lancamentos/prime-view'));

    // Still active until the view transition settles
    expect(service.activeSlug()).toBe('prime-view');

    // A newer activation before the first transition settles must not be clobbered
    service.activate('horizon');
    firstFinished.resolve();
    await firstFinished.promise;
    await Promise.resolve();

    expect(service.activeSlug()).toBe('horizon');

    // Now finish a navigation cleanly and confirm reset to null
    const secondFinished = createDeferred();
    const secondTransition = {
      finished: secondFinished.promise,
      ready: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
      skipTransition: vi.fn(),
    } as unknown as ViewTransition;

    routerMock.url = '/lancamentos/horizon';
    routerEvents$.next(new NavigationStart(2, '/'));
    expect(service.activeSlug()).toBe('horizon');

    service.trackTransition(secondTransition);
    routerEvents$.next(new NavigationEnd(2, '/', '/'));
    expect(service.activeSlug()).toBe('horizon');

    secondFinished.resolve();
    await secondFinished.promise;
    await Promise.resolve();

    expect(service.activeSlug()).toBeNull();
  });

  it('suppresses view-transition-name and activation when vtEnabled is false, and preserves bairro-title', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const service = TestBed.inject(ViewTransitionStateService);
    await fixture.whenStable();

    const imgEl = fixture.nativeElement.querySelector('[data-testid="launch-img"]') as HTMLElement;
    const bairroEl = fixture.nativeElement.querySelector(
      '[data-testid="bairro-title"]',
    ) as HTMLElement;

    // Enabled by default: pointerdown activates slug and emits transition name
    imgEl.dispatchEvent(new Event('pointerdown'));
    await fixture.whenStable();
    expect(service.activeSlug()).toBe('prime-view');
    expect(imgEl.style.getPropertyValue('view-transition-name')).toBe('launch-image-prime-view');

    // Disabling via vtEnabled removes view-transition-name
    fixture.componentInstance.enabled.set(false);
    await fixture.whenStable();
    expect(imgEl.style.getPropertyValue('view-transition-name')).toBe('');

    // Disabled element does not re-activate slug on pointerdown
    service.activeSlug.set(null);
    imgEl.dispatchEvent(new Event('pointerdown'));
    await fixture.whenStable();
    expect(service.activeSlug()).toBeNull();

    // bairro-title continues to activate and emit bairro-title-<slug>
    bairroEl.dispatchEvent(new Event('pointerdown'));
    await fixture.whenStable();
    expect(service.activeSlug()).toBe('estoril');
    expect(bairroEl.style.getPropertyValue('view-transition-name')).toBe('bairro-title-estoril');
  });
});
