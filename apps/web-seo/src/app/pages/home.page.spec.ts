import { provideZonelessChangeDetection, signal } from '@angular/core';
import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LANCAMENTOS, QUICK_NEIGHBORHOODS } from '../core/lancamentos.data';
import { LancamentosService } from '../core/lancamentos.service';
import { ViewTransitionStateService } from '../components/shared/view-transition.directive';
import { HomePageComponent } from './home.page';

class StubIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[] = [];

  observe(): void {
    // No-op stub for jsdom
  }
  unobserve(): void {
    // No-op stub for jsdom
  }
  disconnect(): void {
    // No-op stub for jsdom
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

describe('HomePageComponent anchor wrappers', () => {
  let fixture: ComponentFixture<HomePageComponent>;
  let originalIntersectionObserver: typeof IntersectionObserver | undefined;
  let originalMatchMedia: typeof window.matchMedia | undefined;
  let reducedMotionMatches = false;

  beforeEach(async () => {
    reducedMotionMatches = false;
    originalIntersectionObserver = globalThis.IntersectionObserver;
    originalMatchMedia = window.matchMedia;

    globalThis.IntersectionObserver = StubIntersectionObserver;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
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

    TestBed.configureTestingModule({
      imports: [HomePageComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal(LANCAMENTOS).asReadonly(),
            quickNeighborhoods: signal(QUICK_NEIGHBORHOODS).asReadonly(),
            isLoadingList: signal(false).asReadonly(),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(HomePageComponent);
    await fixture.whenStable();
  });

  afterEach(() => {
    if (originalIntersectionObserver) {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    }
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('renders exactly one persistent wrapper per canonical anchor ID before and after defer hydration', async () => {
    const host = fixture.nativeElement as HTMLElement;

    const expectedWrappers: readonly { id: string; scrollMt: string }[] = [
      { id: 'lancamentos-selecionados', scrollMt: 'scroll-mt-20' },
      { id: 'descoberta-guiada', scrollMt: 'scroll-mt-20' },
      { id: 'como-funciona', scrollMt: 'scroll-mt-24' },
    ];

    for (const { id, scrollMt } of expectedWrappers) {
      const matches = host.querySelectorAll(`#${id}`);
      expect(matches).toHaveLength(1);
      const wrapper = matches[0] as HTMLElement;
      expect(wrapper.classList.contains(scrollMt)).toBe(true);
      expect(wrapper.getAttribute('aria-hidden')).toBeNull();
      const placeholderSection = wrapper.querySelector('section');
      expect(placeholderSection).not.toBeNull();
      expect(placeholderSection?.getAttribute('aria-hidden')).toBeNull();
      expect(placeholderSection?.getAttribute('aria-labelledby')).toBeTruthy();
      const placeholderHeading = placeholderSection?.querySelector('h2');
      expect(placeholderHeading?.textContent?.trim().length).toBeGreaterThan(0);
      expect(placeholderHeading?.getAttribute('style')).toBeNull();
    }

    const placeholderSpecs: readonly { sectionSelector: string; headingId: string }[] = [
      {
        sectionSelector: '#descoberta-guiada > section',
        headingId: 'guided-discovery-placeholder-heading',
      },
      {
        sectionSelector: '#como-funciona > section',
        headingId: 'trust-concierge-placeholder-heading',
      },
      {
        sectionSelector: '#next-journey-placeholder',
        headingId: 'next-journey-placeholder-heading',
      },
    ];

    for (const { sectionSelector, headingId } of placeholderSpecs) {
      const section = host.querySelector(sectionSelector) as HTMLElement | null;
      expect(section).not.toBeNull();
      expect(section?.getAttribute('style')).toBeNull();
      expect(section?.querySelectorAll('[style]')).toHaveLength(0);
      expect(section?.className).toMatch(/\bmin-h-\[\d+px\]/);
      expect(section?.className).toMatch(/\blg:min-h-\[\d+px\]/);

      const allElements = [section!, ...Array.from(section!.querySelectorAll('*'))];
      for (const el of allElements) {
        expect(el.classList.contains('tracking[-0.025em]')).toBe(false);
      }

      const heading = section?.querySelector(`h2#${headingId}`) as HTMLElement | null;
      expect(heading).not.toBeNull();
      expect(heading?.classList.contains('tracking-display-lg')).toBe(true);
      expect(heading?.classList.contains('tracking[-0.025em]')).toBe(false);
    }

    const deferBlocks = await fixture.getDeferBlocks();
    expect(deferBlocks).toHaveLength(3);
    for (const block of deferBlocks) {
      await block.render(DeferBlockState.Complete);
    }
    await fixture.whenStable();

    for (const { id } of expectedWrappers) {
      expect(host.querySelectorAll(`#${id}`)).toHaveLength(1);
    }
  });

  it('renders app-featured-launches eagerly with a priority mobile card omitting terraco-reveal-delay', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('#featured-launches-placeholder-heading')).toBeNull();
    const featured = host.querySelector('#lancamentos-selecionados app-featured-launches');
    expect(featured).not.toBeNull();

    const priorityCard = featured?.querySelector('.lg\\:hidden app-launch-card');
    expect(priorityCard).not.toBeNull();
    const priorityArticle = priorityCard?.querySelector('article');
    expect(priorityArticle).not.toBeNull();
    expect(priorityArticle?.classList.contains('terraco-reveal-delay')).toBe(false);

    const priorityCoverImg = priorityCard?.querySelector(
      'img[data-testid="lancamentos-cover-image"]',
    );
    expect(priorityCoverImg).not.toBeNull();
    expect(priorityCoverImg?.getAttribute('fetchpriority')).toBe('high');

    const secondaryArticles = Array.from(
      featured?.querySelectorAll('.terraco-reflow-grid app-launch-card article') ?? [],
    );
    expect(secondaryArticles.length).toBeGreaterThan(0);
    for (const article of secondaryArticles) {
      expect(article.classList.contains('terraco-reveal-delay')).toBe(true);
    }
  });

  it('scrolls to canonical wrappers without redirecting and respects prefers-reduced-motion', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    const featuredWrapper = host.querySelector('#lancamentos-selecionados') as HTMLElement;
    const guidedWrapper = host.querySelector('#descoberta-guiada') as HTMLElement;
    const conciergeWrapper = host.querySelector('#como-funciona') as HTMLElement;

    const featuredScrollSpy = vi.fn();
    const guidedScrollSpy = vi.fn();
    const conciergeScrollSpy = vi.fn();
    featuredWrapper.scrollIntoView = featuredScrollSpy;
    guidedWrapper.scrollIntoView = guidedScrollSpy;
    conciergeWrapper.scrollIntoView = conciergeScrollSpy;

    const heroLink = host.querySelector('a[href="#lancamentos-selecionados"]') as HTMLAnchorElement;
    expect(heroLink).not.toBeNull();
    heroLink.click();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(featuredScrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(featuredWrapper.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(featuredWrapper);

    const deferBlocks = await fixture.getDeferBlocks();
    await deferBlocks[0].render(DeferBlockState.Complete);
    await fixture.whenStable();

    const guidedLink = host.querySelector('a[href="#descoberta-guiada"]') as HTMLAnchorElement;
    expect(guidedLink).not.toBeNull();
    guidedLink.click();
    expect(guidedScrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(guidedWrapper.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(guidedWrapper);

    reducedMotionMatches = true;
    const conciergeLink = host.querySelector('a[href="#como-funciona"]') as HTMLAnchorElement;
    expect(conciergeLink).not.toBeNull();
    conciergeLink.click();
    expect(conciergeScrollSpy).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    expect(conciergeWrapper.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(conciergeWrapper);
  });

  it('links homepage neighborhood shortcut pills to /lancamentos?bairro=<bairro> instead of ?q=', () => {
    const host = fixture.nativeElement as HTMLElement;
    const shortcutNav = host.querySelector('nav[aria-label="Atalhos de busca em BH"]');
    expect(shortcutNav).not.toBeNull();

    for (const bairro of QUICK_NEIGHBORHOODS) {
      const link = shortcutNav?.querySelector(
        `a[aria-label="Buscar lançamentos em ${bairro}"]`,
      ) as HTMLAnchorElement | null;
      expect(link).not.toBeNull();
      const url = new URL(link!.getAttribute('href')!, 'https://meuterraco.com.br');
      expect(url.pathname).toBe('/lancamentos');
      expect(url.searchParams.get('bairro')).toBe(bairro);
      expect(url.searchParams.get('q')).toBeNull();
    }
  });

  it('navigates with bairro query param when selecting a neighborhood suggestion in the hero search bar', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const input = host.querySelector('#hero-search') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    input!.dispatchEvent(new FocusEvent('focus'));
    input!.value = 'Esto';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    const suggestion = host.querySelector(
      '[role="group"][aria-label="Bairros"] [role="option"]',
    ) as HTMLElement | null;
    expect(suggestion).not.toBeNull();
    suggestion!.click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/lancamentos'], {
      queryParams: { bairro: 'Estoril' },
    });
  });

  it('consolidates the desktop hero lead card into a single stretched heading link and favorite button', () => {
    const host = fixture.nativeElement as HTMLElement;
    const heroCard = host.querySelector('app-hero-search article') as HTMLElement | null;
    expect(heroCard).not.toBeNull();
    expect(heroCard?.classList.contains('relative')).toBe(true);

    const anchors = Array.from(heroCard!.querySelectorAll('a'));
    expect(anchors).toHaveLength(1);
    expect(anchors[0].closest('h2')).not.toBeNull();
    expect(anchors[0].className).toContain('after:absolute');
    expect(anchors[0].className).toContain('after:inset-0');

    const buttons = Array.from(heroCard!.querySelectorAll('button'));
    expect(buttons).toHaveLength(1);
    expect(buttons[0].closest('app-favorite-button')).not.toBeNull();
    expect(buttons[0].closest('.z-20')).not.toBeNull();
  });

  it('assigns lead launch view-transition names exclusively to the visible slot and omits page-heading', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const vtState = TestBed.inject(ViewTransitionStateService);
    const leadSlug = LANCAMENTOS[0].slug;

    const heroHeading = host.querySelector('#hero-heading') as HTMLElement | null;
    expect(heroHeading).not.toBeNull();
    expect(heroHeading?.style.getPropertyValue('view-transition-name')).toBe('');

    const heroLeadImg = host.querySelector(
      '[data-testid="hero-lead-cover-image"]',
    ) as HTMLElement | null;
    const heroLeadTitle = host.querySelector('app-hero-search article h2') as HTMLElement | null;
    const mobileLeadCard = host.querySelector(
      'app-featured-launches .lg\\:hidden app-launch-card',
    ) as HTMLElement | null;
    const mobileLeadImg = mobileLeadCard?.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLElement | null;
    const mobileLeadTitle = mobileLeadCard?.querySelector('h3') as HTMLElement | null;

    expect(heroLeadImg).not.toBeNull();
    expect(heroLeadTitle).not.toBeNull();
    expect(mobileLeadImg).not.toBeNull();
    expect(mobileLeadTitle).not.toBeNull();

    // Desktop (>= 1024px): Hero owns launch-image and launch-title; hidden mobile card emits none
    vtState.isDesktopViewport.set(true);
    vtState.activate(leadSlug);
    await fixture.whenStable();

    expect(heroLeadImg?.style.getPropertyValue('view-transition-name')).toBe(
      `launch-image-${leadSlug}`,
    );
    expect(heroLeadTitle?.style.getPropertyValue('view-transition-name')).toBe(
      `launch-title-${leadSlug}`,
    );
    expect(mobileLeadImg?.style.getPropertyValue('view-transition-name')).toBe('');
    expect(mobileLeadTitle?.style.getPropertyValue('view-transition-name')).toBe('');

    // Mobile (< 1024px): FeaturedLaunches mobile card owns names; hidden desktop hero emits none
    vtState.isDesktopViewport.set(false);
    await fixture.whenStable();

    expect(heroLeadImg?.style.getPropertyValue('view-transition-name')).toBe('');
    expect(heroLeadTitle?.style.getPropertyValue('view-transition-name')).toBe('');
    expect(mobileLeadImg?.style.getPropertyValue('view-transition-name')).toBe(
      `launch-image-${leadSlug}`,
    );
    expect(mobileLeadTitle?.style.getPropertyValue('view-transition-name')).toBe(
      `launch-title-${leadSlug}`,
    );
  });
});
