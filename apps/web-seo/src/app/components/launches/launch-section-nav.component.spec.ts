import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LaunchSectionNavComponent } from './launch-section-nav.component';

class ControllableIntersectionObserver implements IntersectionObserver {
  static instances: ControllableIntersectionObserver[] = [];

  readonly root: Element | Document | null = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  readonly observed = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback) {
    ControllableIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.add(target);
  }

  unobserve(target: Element): void {
    this.observed.delete(target);
  }

  disconnect(): void {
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

describe('LaunchSectionNavComponent', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const createdSections: HTMLElement[] = [];

  function mountSection(id: string): HTMLElement {
    const el = document.createElement('section');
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
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: originalIntersectionObserver,
    });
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
});
