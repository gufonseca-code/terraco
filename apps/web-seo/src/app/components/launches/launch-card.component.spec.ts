import { IMAGE_LOADER } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LAUNCH_CARD_DEFAULT_SIZES, terracoImageLoader } from '../../app.config';
import { LANCAMENTOS } from '../../core/lancamentos.data';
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
    expect(coverImg?.getAttribute('sizes')).toContain(LAUNCH_CARD_DEFAULT_SIZES);
    const srcset = coverImg?.getAttribute('srcset') ?? '';
    expect(srcset).toContain('400w');
    expect(srcset).toContain('480w');
    expect(srcset).toContain('640w');
    expect(srcset).not.toContain(`${launch.imagem} `);

    const customFixture = TestBed.createComponent(LaunchCardComponent);
    customFixture.componentRef.setInput('launch', launch);
    customFixture.componentRef.setInput('sizes', '(max-width: 639px) 320px, 588px');
    await customFixture.whenStable();

    const customCoverImg = customFixture.nativeElement.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLImageElement | null;
    expect(customCoverImg?.getAttribute('sizes')).toContain('(max-width: 639px) 320px, 588px');
  });

  it('never advertises unscaled cover.webp in srcset for 640px-native covers like horizon', async () => {
    const horizon = LANCAMENTOS.find((item) => item.slug === 'horizon');
    expect(horizon).toBeDefined();
    if (!horizon) return;

    fixture.componentRef.setInput('launch', horizon);
    await fixture.whenStable();

    const coverImg = fixture.nativeElement.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLImageElement | null;
    const srcset = coverImg?.getAttribute('srcset') ?? '';
    expect(srcset).toContain('/images/lancamentos/horizon/cover-400w.webp 400w');
    expect(srcset).toContain('/images/lancamentos/horizon/cover-480w.webp 480w');
    expect(srcset).not.toContain('/images/lancamentos/horizon/cover.webp');
  });

  it('renders a skeleton placeholder without <img> when renderImage is false while preserving link and metadata', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    fixture.componentRef.setInput('launch', launch);
    fixture.componentRef.setInput('renderImage', false);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="lancamentos-cover-image"]')).toBeNull();
    expect(root.querySelector('.terraco-skeleton')).not.toBeNull();
    expect(root.querySelector(`a[href="/lancamentos/${launch.slug}"]`)).not.toBeNull();
    expect(root.textContent).toContain(launch.nome);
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
});
