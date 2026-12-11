import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { FocusNavigationService } from './focus-navigation.service';

function createMockRouter() {
  const events$ = new Subject<unknown>();
  const navigate = vi.fn().mockResolvedValue(true);
  const parseUrl = (url: string): UrlTree => {
    const [beforeHash, hash] = url.split('#');
    const [pathPart] = (beforeHash ?? '').split('?');
    const segments = (pathPart ?? '')
      .split('/')
      .filter(Boolean)
      .map((path) => ({ path }));
    return {
      root: {
        children: {
          primary: { segments },
        },
      },
      fragment: hash ?? null,
    } as unknown as UrlTree;
  };

  return {
    events$,
    navigate,
    router: {
      events: events$.asObservable(),
      navigate,
      parseUrl,
    },
  };
}

function flushMicrotasksAndTimers(ms = 50): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Polls for an expected end state instead of sleeping a fixed delay: under a
 * loaded parallel run, jsdom's requestAnimationFrame + the service's chained
 * setTimeout(0) ticks can land after a fixed 50ms wait even though the
 * behavior is correct. The assertions after the wait still fail loudly when
 * the state never arrives.
 */
async function waitForCondition(
  condition: () => boolean,
  timeoutMs = 2000,
  intervalMs = 10,
): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

describe('FocusNavigationService', () => {
  let service: FocusNavigationService;
  let doc: Document;
  let mockRouter: ReturnType<typeof createMockRouter>;
  let container: HTMLElement;

  beforeEach(() => {
    mockRouter = createMockRouter();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: Router, useValue: mockRouter.router },
      ],
    });

    service = TestBed.inject(FocusNavigationService);
    doc = TestBed.inject(DOCUMENT);

    container = doc.createElement('div');
    doc.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  describe('jumpToTarget', () => {
    it('scrolls to the target section, sets tabindex="-1" if needed, and focuses with preventScroll', () => {
      const section = doc.createElement('section');
      section.id = 'descoberta-guiada';
      section.scrollIntoView = vi.fn();
      const focusSpy = vi.spyOn(section, 'focus');
      container.appendChild(section);

      const jumped = service.jumpToTarget('descoberta-guiada');

      expect(jumped).toBe(true);
      expect(section.scrollIntoView).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });
      expect(section.getAttribute('tabindex')).toBe('-1');
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(doc.activeElement).toBe(section);
    });

    it('respects prefers-reduced-motion: reduce with auto scroll behavior', () => {
      const win = doc.defaultView!;
      const originalMatchMedia = win.matchMedia;
      Object.defineProperty(win, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockReturnValue({ matches: true } as MediaQueryList),
      });

      try {
        const section = doc.createElement('section');
        section.id = 'como-funciona';
        section.scrollIntoView = vi.fn();
        container.appendChild(section);

        service.jumpToTarget('#como-funciona');

        expect(section.scrollIntoView).toHaveBeenCalledWith({
          behavior: 'auto',
          block: 'start',
        });
        expect(doc.activeElement).toBe(section);
      } finally {
        Object.defineProperty(win, 'matchMedia', {
          configurable: true,
          writable: true,
          value: originalMatchMedia,
        });
      }
    });

    it('does not add tabindex="-1" to natively focusable elements', () => {
      const button = doc.createElement('button');
      button.id = 'native-btn';
      button.scrollIntoView = vi.fn();
      container.appendChild(button);

      service.jumpToTarget('native-btn');

      expect(button.hasAttribute('tabindex')).toBe(false);
      expect(doc.activeElement).toBe(button);
    });

    it('navigates to fallbackRoute when the target element is missing', () => {
      const jumped = service.jumpToTarget('lancamentos-selecionados', {
        fallbackRoute: ['/lancamentos'],
      });

      expect(jumped).toBe(false);
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/lancamentos']);
    });

    it('scrolls with sticky offset via window.scrollTo and settles layout shifts', async () => {
      const win = doc.defaultView!;
      const scrollToSpy = vi.spyOn(win, 'scrollTo').mockImplementation(() => undefined);

      const section = doc.createElement('section');
      section.id = 'condicoes';
      vi.spyOn(section, 'getBoundingClientRect').mockReturnValue({
        top: 600,
        left: 0,
        right: 0,
        bottom: 900,
        width: 100,
        height: 300,
        x: 0,
        y: 600,
        toJSON: () => ({}),
      });
      container.appendChild(section);

      service.jumpToTarget('condicoes', { offset: 142, settleDelayMs: 20 });

      expect(scrollToSpy).toHaveBeenCalledWith({
        top: 458,
        behavior: 'smooth',
      });
      expect(doc.activeElement).toBe(section);

      await flushMicrotasksAndTimers(40);

      expect(scrollToSpy).toHaveBeenCalledWith({
        top: 458,
        behavior: 'auto',
      });
    });

    it('never focuses an aria-hidden="true" placeholder and focuses the hydrated section once mounted', async () => {
      const win = doc.defaultView!;
      vi.spyOn(win, 'scrollTo').mockImplementation(() => undefined);

      const placeholder = doc.createElement('div');
      placeholder.id = 'plantas';
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.scrollIntoView = vi.fn();
      container.appendChild(placeholder);

      const jumped = service.jumpToTarget('plantas', {
        offset: 140,
        hydrationTimeoutMs: 500,
      });

      expect(jumped).toBe(true);
      expect(doc.activeElement).not.toBe(placeholder);
      expect(placeholder.hasAttribute('tabindex')).toBe(false);

      // Simulate Angular `@defer (on viewport)` replacing placeholder with hydrated section
      placeholder.remove();
      const hydratedSection = doc.createElement('section');
      hydratedSection.id = 'plantas';
      const focusSpy = vi.spyOn(hydratedSection, 'focus');
      container.appendChild(hydratedSection);

      await flushMicrotasksAndTimers(30);

      expect(hydratedSection.getAttribute('tabindex')).toBe('-1');
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(doc.activeElement).toBe(hydratedSection);
    });

    it('cleans up observer on bounded timeout when deferred hydration stalls', async () => {
      const placeholder = doc.createElement('div');
      placeholder.id = 'plantas';
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.scrollIntoView = vi.fn();
      container.appendChild(placeholder);

      service.jumpToTarget('plantas', { hydrationTimeoutMs: 30 });

      await flushMicrotasksAndTimers(60);

      expect(doc.activeElement).not.toBe(placeholder);

      // Mounting after timeout should not steal focus
      placeholder.remove();
      const lateSection = doc.createElement('section');
      lateSection.id = 'plantas';
      container.appendChild(lateSection);

      await flushMicrotasksAndTimers(20);

      expect(doc.activeElement).not.toBe(lateSection);
    });
  });

  describe('SPA route focus management', () => {
    it('skips initial NavigationEnd on SSR hydration', async () => {
      const main = doc.createElement('main');
      main.setAttribute('tabindex', '-1');
      const h1 = doc.createElement('h1');
      h1.textContent = 'Terraço';
      main.appendChild(h1);
      container.appendChild(main);
      doc.title = 'Terraço — Seu próximo canto';

      mockRouter.events$.next(new NavigationEnd(1, '/', '/'));
      await flushMicrotasksAndTimers(40);

      expect(doc.activeElement).not.toBe(h1);
      expect(service.routeAnnouncement()).toBe('');
    });

    it('moves focus to the visible page h1 and announces the resolved document title on route change', async () => {
      const main = doc.createElement('main');
      main.setAttribute('tabindex', '-1');
      const h1 = doc.createElement('h1');
      h1.textContent = 'Lançamentos';
      main.appendChild(h1);
      container.appendChild(main);

      // Initial navigation (skipped)
      mockRouter.events$.next(new NavigationEnd(1, '/', '/'));
      await flushMicrotasksAndTimers(20);

      // Subsequent route change
      doc.title = 'Lançamentos | Terraço';
      mockRouter.events$.next(new NavigationEnd(2, '/lancamentos', '/lancamentos'));
      await waitForCondition(
        () => doc.activeElement === h1 && service.routeAnnouncement() === 'Lançamentos | Terraço',
      );

      expect(h1.getAttribute('tabindex')).toBe('-1');
      expect(doc.activeElement).toBe(h1);
      expect(service.routeAnnouncement()).toBe('Lançamentos | Terraço');
    });

    it('falls back to <main tabindex="-1"> when no visible h1 exists', async () => {
      const main = doc.createElement('main');
      main.setAttribute('tabindex', '-1');
      const hiddenH1 = doc.createElement('h1');
      hiddenH1.setAttribute('aria-hidden', 'true');
      main.appendChild(hiddenH1);
      container.appendChild(main);

      mockRouter.events$.next(new NavigationEnd(1, '/', '/'));
      await flushMicrotasksAndTimers(20);

      doc.title = 'Página | Terraço';
      mockRouter.events$.next(new NavigationEnd(2, '/termos', '/termos'));
      await waitForCondition(
        () => doc.activeElement === main && service.routeAnnouncement() === 'Página | Terraço',
      );

      expect(doc.activeElement).toBe(main);
      expect(service.routeAnnouncement()).toBe('Página | Terraço');
    });

    it('focuses fragment target on route change when URL contains a fragment', async () => {
      const main = doc.createElement('main');
      main.setAttribute('tabindex', '-1');
      const h1 = doc.createElement('h1');
      const target = doc.createElement('section');
      target.id = 'descoberta-guiada';
      main.appendChild(h1);
      main.appendChild(target);
      container.appendChild(main);

      mockRouter.events$.next(new NavigationEnd(1, '/lancamentos', '/lancamentos'));
      await flushMicrotasksAndTimers(20);

      doc.title = 'Terraço';
      mockRouter.events$.next(new NavigationEnd(2, '/#descoberta-guiada', '/#descoberta-guiada'));
      await waitForCondition(() => doc.activeElement === target);

      expect(doc.activeElement).toBe(target);
      expect(target.getAttribute('tabindex')).toBe('-1');
    });

    it('skips query-parameter-only updates on the same path so active filter controls keep focus', async () => {
      const main = doc.createElement('main');
      const h1 = doc.createElement('h1');
      const filterInput = doc.createElement('input');
      filterInput.type = 'search';
      main.appendChild(h1);
      main.appendChild(filterInput);
      container.appendChild(main);

      mockRouter.events$.next(new NavigationEnd(1, '/lancamentos', '/lancamentos'));
      await flushMicrotasksAndTimers(20);

      filterInput.focus();
      expect(doc.activeElement).toBe(filterInput);

      mockRouter.events$.next(
        new NavigationEnd(2, '/lancamentos?q=estoril', '/lancamentos?q=estoril'),
      );
      await flushMicrotasksAndTimers(50);

      expect(doc.activeElement).toBe(filterInput);
      expect(service.routeAnnouncement()).toBe('');
    });

    it('waits for a registered view transition before moving focus', async () => {
      const main = doc.createElement('main');
      const h1 = doc.createElement('h1');
      h1.textContent = 'Prime View';
      main.appendChild(h1);
      container.appendChild(main);

      mockRouter.events$.next(new NavigationEnd(1, '/', '/'));
      await flushMicrotasksAndTimers(20);

      let resolveTransition!: () => void;
      const finished = new Promise<void>((resolve) => {
        resolveTransition = resolve;
      });
      service.registerViewTransition({ finished });

      doc.title = 'Prime View | Terraço';
      mockRouter.events$.next(
        new NavigationEnd(2, '/lancamentos/prime-view', '/lancamentos/prime-view'),
      );

      await flushMicrotasksAndTimers(30);
      expect(doc.activeElement).not.toBe(h1);

      resolveTransition();
      await waitForCondition(
        () => doc.activeElement === h1 && service.routeAnnouncement() === 'Prime View | Terraço',
      );

      expect(doc.activeElement).toBe(h1);
      expect(service.routeAnnouncement()).toBe('Prime View | Terraço');
    });
  });

  describe('SSR safety', () => {
    it('does not touch DOM or throw when running on the server platform', () => {
      TestBed.resetTestingModule();
      const serverRouter = createMockRouter();

      TestBed.configureTestingModule({
        providers: [
          provideZonelessChangeDetection(),
          { provide: PLATFORM_ID, useValue: 'server' },
          { provide: Router, useValue: serverRouter.router },
        ],
      });

      const serverService = TestBed.inject(FocusNavigationService);
      expect(serverService.jumpToTarget('plantas')).toBe(false);
      expect(serverService.focusElement(null)).toBe(false);
      expect(serverService.routeAnnouncement()).toBe('');
    });
  });
});
