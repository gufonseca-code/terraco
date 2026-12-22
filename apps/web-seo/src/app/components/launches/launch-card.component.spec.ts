import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS, type Lancamento } from '../../core';
import { ViewTransitionStateService } from '../shared/view-transition.directive';
import { LaunchCardComponent } from './launch-card.component';

function getLaunchBySlug(slug: string): Lancamento {
  const found = LANCAMENTOS.find((item) => item.slug === slug);
  if (!found) {
    throw new Error(`Launch not found in LANCAMENTOS: ${slug}`);
  }
  return found;
}

describe('LaunchCardComponent', () => {
  let fixture: ComponentFixture<LaunchCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchCardComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(LaunchCardComponent);
  });

  it('consolidates navigation into a single stretched heading link and exposes share and favorite buttons above it', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const article = root.querySelector('article') as HTMLElement | null;
    expect(article?.classList.contains('relative')).toBe(true);

    const anchors = Array.from(root.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(anchors).toHaveLength(1);
    expect(anchors[0].textContent?.trim()).toBe(primeView.nome);
    expect(anchors[0].closest('h2')).not.toBeNull();
    expect(anchors[0].className).toContain('after:absolute');
    expect(anchors[0].className).toContain('after:inset-0');

    const buttons = Array.from(root.querySelectorAll('button') as NodeListOf<HTMLButtonElement>);
    expect(buttons).toHaveLength(2);
    expect(buttons[0].closest('app-share-button')).not.toBeNull();
    expect(buttons[0].closest('.z-20')).not.toBeNull();
    expect(buttons[1].closest('app-favorite-button')).not.toBeNull();
    expect(buttons[1].closest('.z-20')).not.toBeNull();

    expect(root.textContent).toContain('Conhecer lançamento');
  });

  it('updates the single heading link text and target per launch', async () => {
    const upsideSquare = getLaunchBySlug('upside-square');
    fixture.componentRef.setInput('launch', upsideSquare);
    await fixture.whenStable();

    const anchors = Array.from(
      fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>,
    );
    expect(anchors).toHaveLength(1);
    expect(anchors[0].textContent?.trim()).toBe(upsideSquare.nome);
    expect(anchors[0].getAttribute('href')).toBe(`/lancamentos/${upsideSquare.slug}`);
  });

  it('applies terraco-reveal-delay by default when priority is false', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    await fixture.whenStable();

    const article = fixture.nativeElement.querySelector('article') as HTMLElement | null;
    expect(article).not.toBeNull();
    expect(article?.classList.contains('terraco-reveal-delay')).toBe(true);
  });

  it('omits terraco-reveal-delay when priority is true', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    fixture.componentRef.setInput('priority', true);
    await fixture.whenStable();

    const article = fixture.nativeElement.querySelector('article') as HTMLElement | null;
    expect(article).not.toBeNull();
    expect(article?.classList.contains('terraco-reveal-delay')).toBe(false);
  });

  it('does not activate ViewTransitionStateService when pressing the favorite or share buttons', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    await fixture.whenStable();

    const state = TestBed.inject(ViewTransitionStateService);
    const favButton = fixture.nativeElement.querySelector(
      'app-favorite-button button',
    ) as HTMLButtonElement | null;
    const shareButton = fixture.nativeElement.querySelector(
      'app-share-button button',
    ) as HTMLButtonElement | null;
    expect(favButton).not.toBeNull();
    expect(shareButton).not.toBeNull();

    favButton?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    favButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    shareButton?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    shareButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();

    expect(state.activeSlug()).toBeNull();
  });

  it('activates ViewTransitionStateService on navigation link interaction and respects viewTransitionEnabled', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    await fixture.whenStable();

    const state = TestBed.inject(ViewTransitionStateService);
    const headingLink = fixture.nativeElement.querySelector('h2 a') as HTMLAnchorElement | null;
    expect(headingLink).not.toBeNull();

    headingLink?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();

    expect(state.activeSlug()).toBe('prime-view');
    const coverImg = fixture.nativeElement.querySelector(
      '[data-testid="lancamentos-cover-image"]',
    ) as HTMLElement | null;
    expect(coverImg?.style.getPropertyValue('view-transition-name')).toBe(
      'launch-image-prime-view',
    );

    fixture.componentRef.setInput('viewTransitionEnabled', false);
    await fixture.whenStable();
    expect(coverImg?.style.getPropertyValue('view-transition-name')).toBe('');
  });
});
