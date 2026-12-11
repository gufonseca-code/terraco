import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { terracoImageLoader } from '../../app.config';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { toLancamentoSummary } from '../../core/lancamentos.helpers';
import { ViewTransitionStateService } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';

describe('LaunchCardComponent', () => {
  let fixture: ComponentFixture<LaunchCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchCardComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: IMAGE_LOADER, useValue: terracoImageLoader },
      ],
    });
    fixture = TestBed.createComponent(LaunchCardComponent);
  });

  it('exposes the development name in the footer editorial link accessible name', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    fixture.componentRef.setInput('launch', launch);
    await fixture.whenStable();

    const editorialLink = fixture.nativeElement.querySelector(
      'app-editorial-link a',
    ) as HTMLAnchorElement;
    expect(editorialLink).not.toBeNull();
    expect(editorialLink.getAttribute('href')).toBe(`/lancamentos/${launch.slug}`);
    expect(editorialLink.textContent?.trim()).toBe(`Ver detalhes ${launch.nome}`);

    const visibleSpan = editorialLink.querySelector('span:not(.sr-only)') as HTMLSpanElement;
    const srOnlySpan = editorialLink.querySelector('span.sr-only') as HTMLSpanElement;
    const svg = editorialLink.querySelector('svg') as SVGElement;

    expect(visibleSpan.textContent).toBe('Ver detalhes');
    expect(srOnlySpan.textContent).toBe(` ${launch.nome}`);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('class')).toContain('group-hover:translate-x-1');
  });

  it('renders responsive srcset and mobile-rail default sizes, and supports custom sizes overrides', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    fixture.componentRef.setInput('launch', launch);
    await fixture.whenStable();

    const coverImg = fixture.nativeElement.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLImageElement | null;
    expect(coverImg).not.toBeNull();
    expect(coverImg?.getAttribute('sizes')).toContain(
      '(max-width: 405px) 82vw, (max-width: 767px) 332px, (max-width: 1023px) 50vw, 33vw',
    );
    expect(coverImg?.getAttribute('srcset')).toContain('400w');
    expect(coverImg?.getAttribute('srcset')).toContain('640w');

    const customFixture = TestBed.createComponent(LaunchCardComponent);
    customFixture.componentRef.setInput('launch', launch);
    customFixture.componentRef.setInput('sizes', '(max-width: 639px) calc(100vw - 32px), 588px');
    await customFixture.whenStable();

    const customCoverImg = customFixture.nativeElement.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLImageElement | null;
    expect(customCoverImg?.getAttribute('sizes')).toContain(
      '(max-width: 639px) calc(100vw - 32px), 588px',
    );
  });

  it('keeps only the favorite button on the cover photo and places the share button in the card footer', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    fixture.componentRef.setInput('launch', launch);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const topRightOverlay = host.querySelector('.absolute.top-3.right-3');
    expect(topRightOverlay?.querySelector('app-favorite-button button')).not.toBeNull();
    expect(topRightOverlay?.querySelector('app-share-button')).toBeNull();

    const editorialLinkHost = host.querySelector('app-editorial-link');
    const footerRow = editorialLinkHost?.parentElement;
    const shareButton = footerRow?.querySelector(
      'app-share-button button',
    ) as HTMLButtonElement | null;
    expect(shareButton).not.toBeNull();
    expect(shareButton?.getAttribute('aria-label')).toBe(`Compartilhar ${launch.nome}`);
    expect(shareButton?.classList.contains('terraco-m3-icon-btn')).toBe(true);
    expect(fixture.componentInstance.shareUrl()).toContain(`/lancamentos/${launch.slug}`);

    const cardClickSpy = vi.fn();
    host.addEventListener('click', cardClickSpy);
    shareButton?.click();
    expect(cardClickSpy).not.toHaveBeenCalled();
  });

  it('navigates slides with wraparound, updates image and label, and resets on slug change', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    const brumadinho = LANCAMENTOS.find((item) => item.slug === 'brumadinho-165');
    if (!primeView || !brumadinho) {
      throw new Error('Expected prime-view and brumadinho-165 fixtures');
    }

    const summary = toLancamentoSummary(primeView);
    fixture.componentRef.setInput('launch', summary);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const prevBtn = host.querySelector(
      '[data-testid="launch-card-carousel-prev"]',
    ) as HTMLButtonElement | null;
    const nextBtn = host.querySelector(
      '[data-testid="launch-card-carousel-next"]',
    ) as HTMLButtonElement | null;
    const dotsContainer = host.querySelector(
      '[data-testid="launch-card-carousel-dots"]',
    ) as HTMLElement | null;

    expect(prevBtn).not.toBeNull();
    expect(nextBtn).not.toBeNull();
    expect(prevBtn?.getAttribute('aria-label')).toBe('Foto anterior');
    expect(nextBtn?.getAttribute('aria-label')).toBe('Próxima foto');
    expect(dotsContainer?.querySelectorAll('[data-active]').length).toBe(5);
    expect(dotsContainer?.textContent?.trim()).toBe('Foto 1 de 5');

    const getCoverImg = () =>
      host.querySelector('[data-testid="lancamentos-cover-image"]') as HTMLImageElement;

    expect(getCoverImg().getAttribute('alt')).toBe(summary.imagemAlt);

    // Advance to slide 2
    nextBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSlideIndex()).toBe(1);
    expect(dotsContainer?.textContent?.trim()).toBe('Foto 2 de 5');
    expect(getCoverImg().getAttribute('alt')).toBe(summary.galeriaPreview?.[0]?.alt);
    expect(getCoverImg().getAttribute('srcset')).toContain('400w');

    // Wrap backward from slide 1 to slide 5 (last)
    prevBtn?.click();
    prevBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSlideIndex()).toBe(4);
    expect(dotsContainer?.textContent?.trim()).toBe('Foto 5 de 5');
    expect(getCoverImg().getAttribute('alt')).toBe(summary.galeriaPreview?.[3]?.alt);

    // Wrap forward from last slide back to slide 1
    nextBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSlideIndex()).toBe(0);
    expect(dotsContainer?.textContent?.trim()).toBe('Foto 1 de 5');

    // Move to slide 2 then swap launch slug -> activeSlideIndex resets to 0
    nextBtn?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSlideIndex()).toBe(1);

    const brumadinhoSummary = toLancamentoSummary(brumadinho);
    fixture.componentRef.setInput('launch', brumadinhoSummary);
    await fixture.whenStable();
    expect(fixture.componentInstance.activeSlideIndex()).toBe(0);
    expect(host.querySelectorAll('[data-active]').length).toBe(4);
    expect(dotsContainer?.textContent?.trim()).toBe('Foto 1 de 4');
  });

  it('isolates carousel clicks and pointerdown events from card navigation and view transitions', async () => {
    const primeView = LANCAMENTOS.find((item) => item.slug === 'prime-view');
    if (!primeView) {
      throw new Error('Expected prime-view fixture');
    }

    const viewTransitionState = TestBed.inject(ViewTransitionStateService);
    const activateSpy = vi.spyOn(viewTransitionState, 'activate');

    fixture.componentRef.setInput('launch', toLancamentoSummary(primeView));
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const nextBtn = host.querySelector(
      '[data-testid="launch-card-carousel-next"]',
    ) as HTMLButtonElement;
    const prevBtn = host.querySelector(
      '[data-testid="launch-card-carousel-prev"]',
    ) as HTMLButtonElement;

    const cardClickSpy = vi.fn();
    host.addEventListener('click', cardClickSpy);

    nextBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    nextBtn.click();
    prevBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    prevBtn.click();

    expect(cardClickSpy).not.toHaveBeenCalled();
    expect(activateSpy).not.toHaveBeenCalled();
  });

  it('hides all carousel controls and dots when a launch has no galeriaPreview items', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    const singleImageSummary = { ...toLancamentoSummary(launch), galeriaPreview: undefined };
    fixture.componentRef.setInput('launch', singleImageSummary);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="launch-card-carousel-prev"]')).toBeNull();
    expect(host.querySelector('[data-testid="launch-card-carousel-next"]')).toBeNull();
    expect(host.querySelector('[data-testid="launch-card-carousel-dots"]')).toBeNull();
    expect(host.querySelector('[data-testid="lancamentos-cover-image"]')).not.toBeNull();
  });
});
