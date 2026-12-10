import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type JourneyDestination, NextJourneyComponent } from './next-journey.component';

const TWO_DESTINATIONS: readonly JourneyDestination[] = [
  {
    title: 'Catálogo completo',
    description: 'Veja todos os lançamentos.',
    actionLabel: 'Explorar',
    route: '/lancamentos',
  },
  {
    title: 'Guias de bairros',
    description: 'Conheça os bairros de BH.',
    actionLabel: 'Ver bairros',
    route: '/bairros',
  },
];

const THREE_DESTINATIONS: readonly JourneyDestination[] = [
  ...TWO_DESTINATIONS,
  {
    title: 'Prime View',
    description: '2 quartos no Estoril.',
    actionLabel: 'Conhecer',
    route: ['/lancamentos', 'prime-view'],
  },
];

describe('NextJourneyComponent', () => {
  let fixture: ComponentFixture<NextJourneyComponent>;
  let hostEl: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NextJourneyComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(NextJourneyComponent);
    hostEl = fixture.nativeElement as HTMLElement;
  });

  it('applies .terraco-mobile-rail and .terraco-mobile-rail-item when cards variant has 3+ destinations', async () => {
    fixture.componentRef.setInput('variant', 'cards');
    fixture.componentRef.setInput('destinations', THREE_DESTINATIONS);
    await fixture.whenStable();

    const nav = hostEl.querySelector<HTMLElement>('nav');
    expect(nav?.classList.contains('terraco-mobile-rail')).toBe(true);
    expect(nav?.classList.contains('md:grid-cols-2')).toBe(true);
    expect(nav?.classList.contains('lg:grid-cols-3')).toBe(true);

    const cards = Array.from(hostEl.querySelectorAll<HTMLAnchorElement>('nav a'));
    expect(cards.length).toBe(3);
    for (const card of cards) {
      expect(card.classList.contains('terraco-mobile-rail-item')).toBe(true);
    }
  });

  it('uses a standard grid without mobile rail when cards variant has fewer than 3 destinations', async () => {
    fixture.componentRef.setInput('variant', 'cards');
    fixture.componentRef.setInput('destinations', TWO_DESTINATIONS);
    await fixture.whenStable();

    const nav = hostEl.querySelector<HTMLElement>('nav');
    expect(nav?.classList.contains('terraco-mobile-rail')).toBe(false);
    expect(nav?.classList.contains('sm:grid-cols-2')).toBe(true);

    const cards = Array.from(hostEl.querySelectorAll<HTMLAnchorElement>('nav a'));
    expect(cards.length).toBe(2);
    for (const card of cards) {
      expect(card.classList.contains('terraco-mobile-rail-item')).toBe(false);
    }
  });
});
