import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS, type Lancamento } from '../../core';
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

  it('exposes a launch-specific accessible name on the CTA anchor starting with visible text', async () => {
    const primeView = getLaunchBySlug('prime-view');
    fixture.componentRef.setInput('launch', primeView);
    await fixture.whenStable();

    const anchors = Array.from(
      fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>,
    );
    const ctaLink = anchors.find((anchor) =>
      (anchor.textContent ?? '').includes('Conhecer lançamento'),
    );

    expect(ctaLink).toBeDefined();
    expect(ctaLink?.getAttribute('aria-label')).toBe(`Conhecer lançamento ${primeView.nome}`);
    expect(ctaLink?.getAttribute('aria-label')?.startsWith('Conhecer lançamento')).toBe(true);
  });

  it('updates the CTA accessible name to remain unique per launch', async () => {
    const upsideSquare = getLaunchBySlug('upside-square');
    fixture.componentRef.setInput('launch', upsideSquare);
    await fixture.whenStable();

    const anchors = Array.from(
      fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>,
    );
    const ctaLink = anchors.find((anchor) =>
      (anchor.textContent ?? '').includes('Conhecer lançamento'),
    );

    expect(ctaLink?.getAttribute('aria-label')).toBe(`Conhecer lançamento ${upsideSquare.nome}`);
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
});
