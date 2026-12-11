import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LaunchSectionNavComponent } from './launch-section-nav.component';

class ControllableIntersectionObserver implements IntersectionObserver {
  static instances: ControllableIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  readonly observed = new Set<Element>();
  readonly unobserved: Element[] = [];
  disconnected = false;

  constructor(private readonly callback: IntersectionObserverCallback) {
    ControllableIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.add(target);
  }

  unobserve(target: Element): void {
    this.observed.delete(target);
    this.unobserved.push(target);
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger(target: Element, top = 120): void {
    const entry = {
      target,
      isIntersecting: true,
      boundingClientRect: { top } as DOMRectReadOnly,
    } as IntersectionObserverEntry;
    this.callback([entry], this);
  }
}

class ControllableMutationObserver implements MutationObserver {
  static instances: ControllableMutationObserver[] = [];

  observedTarget: Node | null = null;
  observedOptions: MutationObserverInit | null = null;
  disconnected = false;

  constructor(private readonly callback: MutationCallback) {
    ControllableMutationObserver.instances.push(this);
  }

  observe(target: Node, options?: MutationObserverInit): void {
    this.observedTarget = target;
    this.observedOptions = options ?? null;
  }

  disconnect(): void {
    this.disconnected = true;
  }

  takeRecords(): MutationRecord[] {
    return [];
  }

  trigger(): void {
    this.callback([], this);
  }
}

function flushAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

describe('LaunchSectionNavComponent', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalMutationObserver = globalThis.MutationObserver;
  const createdSections: HTMLElement[] = [];

  function mountSection(id: string, tagName: 'section' | 'div' = 'section'): HTMLElement {
    const el = document.createElement(tagName);
    el.id = id;
    document.body.appendChild(el);
    createdSections.push(el);
    return el;
  }

  afterEach(() => {
    for (const section of createdSections.splice(0)) {
      section.remove();
    }
    ControllableIntersectionObserver.instances = [];
    ControllableMutationObserver.instances = [];
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: originalIntersectionObserver,
    });
    Object.defineProperty(globalThis, 'MutationObserver', {
      writable: true,
      configurable: true,
      value: originalMutationObserver,
    });
    vi.restoreAllMocks();
  });

  it('renders M3 underline tabs inside a scroll-strip nav and tracks lower sections via scroll spy', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });

    const sobre = mountSection('sobre');
    const comoFunciona = mountSection('como-funciona');
    const faq = mountSection('perguntas-frequentes');
    const whatsapp = mountSection('contato-whatsapp');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'prime-view');
    fixture.componentRef.setInput('hasPilares', true);
    fixture.componentRef.setInput('hasEntorno', true);
    fixture.componentRef.setInput('hasPlantas', true);
    fixture.componentRef.setInput('hasPrice', true);
    fixture.componentRef.setInput('hasGallery', true);
    fixture.componentRef.setInput('hasHowItWorks', true);
    fixture.componentRef.setInput('hasFaqs', true);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.classList.contains('bg-canvas')).toBe(true);
    expect(root.classList.contains('border-b')).toBe(true);
    expect(root.classList.contains('border-border-subtle')).toBe(true);
    expect(root.classList.contains('bg-canvas/95')).toBe(false);
    expect(root.classList.contains('backdrop-blur-md')).toBe(false);

    const nav = root.querySelector('nav');
    expect(nav?.classList.contains('terraco-scroll-strip')).toBe(true);

    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('nav a'));
    expect(links.length).toBeGreaterThanOrEqual(8);
    for (const link of links) {
      expect(link.classList.contains('terraco-m3-tab')).toBe(true);
      expect(link.classList.contains('terraco-m3-chip')).toBe(false);
    }

    const observer = ControllableIntersectionObserver.instances[0];
    expect(observer).toBeDefined();
    expect(observer?.observed.has(sobre)).toBe(true);
    expect(observer?.observed.has(comoFunciona)).toBe(true);
    expect(observer?.observed.has(faq)).toBe(true);
    expect(observer?.observed.has(whatsapp)).toBe(true);

    for (const target of [comoFunciona, faq, whatsapp]) {
      observer!.trigger(target);
      await fixture.whenStable();

      expect(fixture.componentInstance.activeSection()).toBe(target.id);
      const activeLink = root.querySelector<HTMLAnchorElement>(`a[data-section-id="${target.id}"]`);
      expect(activeLink?.classList.contains('terraco-m3-tab--active')).toBe(true);
      expect(activeLink?.getAttribute('aria-current')).toBe('true');
    }
  });

  it('defaults hasFaqs to false and omits the Dúvidas anchor unless explicitly enabled', async () => {
    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'prime-view');
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.hasFaqs()).toBe(false);
    expect(root.querySelector('a[href="#perguntas-frequentes"]')).toBeNull();
  });

  it('observes deferred sections mounted after initial render and coalesces burst mutations', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });
    Object.defineProperty(globalThis, 'MutationObserver', {
      writable: true,
      configurable: true,
      value: ControllableMutationObserver,
    });

    const sobre = mountSection('sobre');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'prime-view');
    fixture.componentRef.setInput('hasPilares', true);
    fixture.componentRef.setInput('hasEntorno', true);
    fixture.componentRef.setInput('hasPlantas', true);
    fixture.componentRef.setInput('hasGallery', true);
    fixture.componentRef.setInput('hasFaqs', true);
    await fixture.whenStable();

    const intersectionObserver = ControllableIntersectionObserver.instances[0];
    const mutationObserver = ControllableMutationObserver.instances[0];
    expect(intersectionObserver).toBeDefined();
    expect(mutationObserver).toBeDefined();
    expect(mutationObserver?.observedTarget).toBe(
      (fixture.nativeElement as HTMLElement).parentElement ?? document.body,
    );
    expect(mutationObserver?.observedOptions).toEqual({
      childList: true,
      subtree: true,
    });
    expect(intersectionObserver?.observed.has(sobre)).toBe(true);

    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

    const deferredIds = [
      'pilares',
      'entorno',
      'plantas',
      'galeria',
      'perguntas-frequentes',
      'contato-whatsapp',
    ] as const;

    const deferredElements = deferredIds.map((id) => {
      const el = mountSection(id);
      mutationObserver!.trigger();
      return el;
    });

    // Burst mutations should coalesce into a single scheduled animation frame.
    expect(rafSpy).toHaveBeenCalledTimes(1);

    await flushAnimationFrame();
    await fixture.whenStable();

    for (const el of deferredElements) {
      expect(intersectionObserver?.observed.has(el)).toBe(true);
      intersectionObserver!.trigger(el);
      await fixture.whenStable();
      expect(fixture.componentInstance.activeSection()).toBe(el.id);
    }
  });

  it('unobserves detached nodes and observes replacement nodes when itemSlug and hasPrice change', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });

    mountSection('sobre');
    const initialCondicoes = mountSection('condicoes', 'div');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'launch-with-price');
    fixture.componentRef.setInput('hasPrice', true);
    await fixture.whenStable();

    const observer = ControllableIntersectionObserver.instances[0];
    expect(observer?.observed.has(initialCondicoes)).toBe(true);

    // Simulate PrimeViewLandingComponent swapping <div id="condicoes"> for <section id="condicoes">
    initialCondicoes.remove();
    const replacementCondicoes = mountSection('condicoes', 'section');

    fixture.componentRef.setInput('itemSlug', 'launch-without-price');
    fixture.componentRef.setInput('hasPrice', false);
    await fixture.whenStable();

    expect(observer?.unobserved).toContain(initialCondicoes);
    expect(observer?.observed.has(initialCondicoes)).toBe(false);
    expect(observer?.observed.has(replacementCondicoes)).toBe(true);

    observer!.trigger(replacementCondicoes);
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSection()).toBe('condicoes');
  });

  it('resets ignoreScrollSpyUntil when itemSlug changes so immediate scrolling highlights sections', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });

    mountSection('sobre');
    const condicoes = mountSection('condicoes');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'launch-a');
    await fixture.whenStable();

    const observer = ControllableIntersectionObserver.instances[0];
    const navLink = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[data-section-id="contato-whatsapp"]',
    );
    expect(navLink).not.toBeNull();

    // Clicking a tab sets ignoreScrollSpyUntil = performance.now() + 900.
    navLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSection()).toBe('contato-whatsapp');

    // While on the same launch, immediate scroll-spy callback is suppressed.
    observer!.trigger(condicoes);
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSection()).toBe('contato-whatsapp');

    // Navigating to a different launch resets activeSection to 'sobre' and clears suppression.
    fixture.componentRef.setInput('itemSlug', 'launch-b');
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSection()).toBe('sobre');

    observer!.trigger(condicoes);
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSection()).toBe('condicoes');
  });

  it('disconnects IntersectionObserver and MutationObserver and cancels pending sync on destroy', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });
    Object.defineProperty(globalThis, 'MutationObserver', {
      writable: true,
      configurable: true,
      value: ControllableMutationObserver,
    });

    mountSection('sobre');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'browser' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'prime-view');
    await fixture.whenStable();

    const intersectionObserver = ControllableIntersectionObserver.instances[0];
    const mutationObserver = ControllableMutationObserver.instances[0];
    expect(intersectionObserver?.disconnected).toBe(false);
    expect(mutationObserver?.disconnected).toBe(false);

    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame');

    // Trigger a mutation so a rAF reconciliation is pending at destroy time.
    const lateGallery = mountSection('galeria');
    mutationObserver!.trigger();
    expect(rafSpy).toHaveBeenCalledTimes(1);
    const pendingFrameId = rafSpy.mock.results[0]?.value;

    fixture.destroy();

    expect(intersectionObserver?.disconnected).toBe(true);
    expect(mutationObserver?.disconnected).toBe(true);
    expect(cancelRafSpy).toHaveBeenCalledWith(pendingFrameId);

    await flushAnimationFrame();
    expect(intersectionObserver?.observed.has(lateGallery)).toBe(false);
  });

  it('does not instantiate IntersectionObserver or MutationObserver on the server platform', async () => {
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: ControllableIntersectionObserver,
    });
    Object.defineProperty(globalThis, 'MutationObserver', {
      writable: true,
      configurable: true,
      value: ControllableMutationObserver,
    });

    mountSection('sobre');

    TestBed.configureTestingModule({
      imports: [LaunchSectionNavComponent],
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const fixture = TestBed.createComponent(LaunchSectionNavComponent);
    fixture.componentRef.setInput('itemSlug', 'prime-view');
    fixture.componentRef.setInput('hasPrice', true);
    await fixture.whenStable();

    expect(ControllableIntersectionObserver.instances.length).toBe(0);
    expect(ControllableMutationObserver.instances.length).toBe(0);
    expect(() => fixture.destroy()).not.toThrow();
  });
});
