import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AnchorNavigationService } from './anchor-navigation.service';

describe('AnchorNavigationService', () => {
  let service: AnchorNavigationService;
  let doc: Document;
  let originalMatchMedia: typeof window.matchMedia | undefined;
  let originalWindowScrollTo: typeof window.scrollTo;
  let reducedMotionMatches = false;

  beforeEach(() => {
    reducedMotionMatches = false;
    originalMatchMedia = window.matchMedia;
    originalWindowScrollTo = window.scrollTo;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotionMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });

    service = TestBed.inject(AnchorNavigationService);
    doc = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    doc.body.innerHTML = '';
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: originalWindowScrollTo,
    });
  });

  it('scrolls smoothly, sets tabindex="-1" when missing, and focuses the target', () => {
    const section = doc.createElement('section');
    section.id = 'descoberta-guiada';
    const scrollSpy = vi.fn();
    section.scrollIntoView = scrollSpy;
    doc.body.appendChild(section);

    const result = service.scrollToAnchor('descoberta-guiada');

    expect(result).toBe(section);
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(section.getAttribute('tabindex')).toBe('-1');
    expect(doc.activeElement).toBe(section);
  });

  it('respects prefers-reduced-motion and preserves an existing tabindex attribute', () => {
    reducedMotionMatches = true;
    const section = doc.createElement('section');
    section.id = 'lancamentos-selecionados';
    section.setAttribute('tabindex', '0');
    const scrollSpy = vi.fn();
    section.scrollIntoView = scrollSpy;
    doc.body.appendChild(section);

    service.scrollToAnchor('lancamentos-selecionados');

    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(section.getAttribute('tabindex')).toBe('0');
    expect(doc.activeElement).toBe(section);
  });

  it('supports offsetPx via window.scrollTo and skips focus when focus is false', () => {
    const section = doc.createElement('section');
    section.id = 'plantas';
    vi.spyOn(section, 'getBoundingClientRect').mockReturnValue({
      top: 900,
      bottom: 1500,
      height: 600,
      left: 0,
      right: 1200,
      width: 1200,
      x: 0,
      y: 900,
      toJSON: () => ({}),
    });
    doc.body.appendChild(section);

    service.scrollToAnchor('plantas', { offsetPx: 144, focus: false });

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 900 - 144,
      behavior: 'smooth',
    });
    expect(section.hasAttribute('tabindex')).toBe(false);
    expect(doc.activeElement).not.toBe(section);
  });

  it('returns null without throwing on the server platform', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: PLATFORM_ID, useValue: 'server' }],
    });

    const serverService = TestBed.inject(AnchorNavigationService);
    expect(serverService.prefersReducedMotion()).toBe(false);
    expect(serverService.scrollToAnchor('descoberta-guiada')).toBeNull();
  });
});
